"""Tests for the views that serve the React app."""

import json
import re
import tempfile
from pathlib import Path
from typing import Any
from unittest.mock import patch

from django.conf import settings
from django.contrib.staticfiles import finders
from django.test import SimpleTestCase, TestCase, override_settings

from apps.frontend.head_tags import PageHead, with_head

# What a Vite build's index.html looks like, as far as these tests care.
# The head has the tags frontend/index.html has, laid out as Vite leaves them.
BUILT_INDEX_HTML = """<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Learning Studio</title>
    <meta name="description" content="The general description." />
    <meta property="og:site_name" content="Learning Studio" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="Learning Studio" />
    <meta property="og:description" content="The general description." />
    <script type="module" crossorigin src="/static/react/assets/main-test.js"></script>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
"""


class BuiltAppTestCase(TestCase):
    """A test case with a stand-in React build on disk.

    The real build is not in git and the backend CI job has no Node, so the
    tests bring their own index.html rather than depend on `npm run build`.
    """

    @classmethod
    def setUpClass(cls) -> None:
        build_dir = cls.enterClassContext(tempfile.TemporaryDirectory())
        Path(build_dir, "index.html").write_text(BUILT_INDEX_HTML, encoding="utf-8")
        cls.enterClassContext(override_settings(REACT_BUILD_DIR=build_dir))
        super().setUpClass()


class ReactFallbackTests(BuiltAppTestCase):
    """An address only React knows is served the app, not a 404."""

    def test_browser_request_for_a_react_route_gets_the_app(self) -> None:
        response = self.client.get("/dashboard", headers={"Accept": "text/html"})
        self.assertEqual(response.status_code, 200)
        self.assertIn("Accept", response["Vary"])
        self.assertIn("react/assets/", response.content.decode())

    @override_settings(DEBUG=True)
    def test_react_route_gets_the_app_in_development_too(self) -> None:
        response = self.client.get("/courses/", headers={"Accept": "text/html"})
        self.assertEqual(response.status_code, 200)
        self.assertIn("react/assets/", response.content.decode())

    def test_privacy_and_terms_get_the_app(self) -> None:
        for path in ("/privacy", "/terms/"):
            with self.subTest(path=path):
                response = self.client.get(path, headers={"Accept": "text/html"})
                self.assertEqual(response.status_code, 200)
                self.assertIn("react/assets/", response.content.decode())

    def test_subscription_pages_get_the_app(self) -> None:
        # Stripe sends people back to these addresses, so they are opened directly.
        for path in ("/subscribe/", "/subscribe/done/"):
            with self.subTest(path=path):
                response = self.client.get(path, headers={"Accept": "text/html"})
                self.assertEqual(response.status_code, 200)
                self.assertIn("react/assets/", response.content.decode())

    def test_unknown_api_path_stays_a_404(self) -> None:
        response = self.client.get("/api/v1/no-such-thing/", headers={"Accept": "text/html"})
        self.assertEqual(response.status_code, 404)

    def test_request_that_does_not_want_html_stays_a_404(self) -> None:
        response = self.client.get("/dashboard/", headers={"Accept": "application/json"})
        self.assertEqual(response.status_code, 404)

    def test_address_outside_the_react_routes_stays_a_404(self) -> None:
        for path in ("/wp-login.php", "/no-such-page/"):
            with self.subTest(path=path):
                response = self.client.get(path, headers={"Accept": "text/html"})
                self.assertEqual(response.status_code, 404)

    def test_wagtail_redirect_wins_over_the_react_app(self) -> None:
        from wagtail.contrib.redirects.models import Redirect

        Redirect.objects.create(
            old_path="/courses/old-course", redirect_link="/courses/new-course/"
        )
        response = self.client.get("/courses/old-course/", headers={"Accept": "text/html"})
        self.assertEqual(response.status_code, 301)
        self.assertEqual(response["Location"], "/courses/new-course/")


class AuthPageTests(BuiltAppTestCase):
    """/login/ and /register/ serve the current app, not the 2025 webpack bundle."""

    def test_auth_pages_serve_the_vite_build(self) -> None:
        for path in ("/login/", "/register/"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                html = response.content.decode()
                self.assertIn("react/assets/", html)
                self.assertNotIn("react-app.bundle.js", html)

    @override_settings(DEBUG=True)
    def test_auth_pages_serve_the_build_in_development_too(self) -> None:
        response = self.client.get("/login/?next=/courses")
        self.assertEqual(response.status_code, 200)
        self.assertIn("react/assets/", response.content.decode())


class ForumHomeTests(BuiltAppTestCase):
    """/forum/ is the React forum, although a Wagtail page holds that address."""

    @classmethod
    def setUpTestData(cls) -> None:
        from io import StringIO

        from django.core.management import call_command

        # With no Forum page, Wagtail answers 404 and the fallback middleware
        # serves the app anyway: these tests need the page to mean anything.
        call_command("create_wagtail_site", stdout=StringIO())
        call_command("seed_default_forum", stdout=StringIO())

    def test_forum_home_serves_the_react_app(self) -> None:
        response = self.client.get("/forum/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("react/assets/", response.content.decode())
        self.assertTemplateNotUsed(response, "wagtail_forum/forum_index.html")

    @override_settings(DEBUG=True)
    def test_forum_home_serves_the_app_in_development_too(self) -> None:
        response = self.client.get("/forum/")
        self.assertIn("react/assets/", response.content.decode())

    def test_other_methods_still_reach_wagtail(self) -> None:
        response = self.client.post("/forum/")
        self.assertNotIn("react/assets/", response.content.decode())

    def test_forum_address_without_the_slash_reaches_the_app(self) -> None:
        response = self.client.get("/forum", headers={"Accept": "text/html"}, follow=True)
        self.assertEqual(response.status_code, 200)
        self.assertIn("react/assets/", response.content.decode())


class WagtailAddressesReactOwnsTests(BuiltAppTestCase):
    """The front page, the blog and the playground are the React app.

    Wagtail (or an old Django template) has a page at each of these addresses,
    so Django never answered 404 there and the fallback middleware never ran:
    visitors got the 2025 Bootstrap pages instead of the app.
    """

    @classmethod
    def setUpTestData(cls) -> None:
        from io import StringIO

        from django.core.management import call_command

        # The home and blog pages: without them Wagtail answers 404 and the
        # blog tests would pass through the fallback middleware anyway.
        call_command("create_wagtail_site", stdout=StringIO())

    def test_these_addresses_serve_the_react_app(self) -> None:
        for path in ("/", "/blog/", "/blog/some-post/", "/playground/"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertIn("react/assets/", response.content.decode())
                self.assertTemplateNotUsed(response, "blog/home_page.html")
                self.assertTemplateNotUsed(response, "blog/blog_index_page.html")
                self.assertTemplateNotUsed(response, "learning/code_playground_modern.html")

    @override_settings(DEBUG=True)
    def test_they_serve_the_app_in_development_too(self) -> None:
        for path in ("/", "/blog/", "/playground/"):
            with self.subTest(path=path):
                self.assertIn("react/assets/", self.client.get(path).content.decode())

    def test_a_query_string_does_not_change_the_answer(self) -> None:
        response = self.client.get("/?utm_source=x")
        self.assertIn("react/assets/", response.content.decode())

    def test_other_methods_still_reach_wagtail(self) -> None:
        for path in ("/", "/blog/"):
            with self.subTest(path=path):
                response = self.client.post(path)
                self.assertNotIn("react/assets/", response.content.decode())

    def test_addresses_without_the_slash_reach_the_app(self) -> None:
        for path in ("/blog", "/playground"):
            with self.subTest(path=path):
                response = self.client.get(path, headers={"Accept": "text/html"}, follow=True)
                self.assertEqual(response.status_code, 200)
                self.assertIn("react/assets/", response.content.decode())

    def test_wagtail_admin_is_not_the_app(self) -> None:
        response = self.client.get("/admin/login/")
        self.assertNotIn("react/assets/", response.content.decode())


def make_post_and_course(cls: Any) -> None:
    """A live post, a draft and a course, kept on the test class."""
    from datetime import date

    from django.contrib.auth import get_user_model
    from wagtail.models import Site

    from apps.blog.models import BlogIndexPage, BlogPage, CoursePage, LearningIndexPage, SkillLevel

    home = Site.objects.get(is_default_site=True).root_page
    blog = home.add_child(instance=BlogIndexPage(title="Blog", slug="blog"))
    cls.post = blog.add_child(
        instance=BlogPage(
            title="Loops, slowly",
            slug="loops-slowly",
            date=date(2026, 12, 1),
            intro="What a loop does, one step at a time.",
        )
    )
    cls.draft = blog.add_child(
        instance=BlogPage(
            title="Not ready", slug="not-ready", date=date(2026, 12, 1), intro="x", live=False
        )
    )
    teacher = get_user_model().objects.create_user(
        username="head-teacher", email="head-teacher@example.com", password="testpass123"
    )
    skill = SkillLevel.objects.create(name="Beginner", slug="beginner-head-tags", order=1)
    learn = home.add_child(instance=LearningIndexPage(title="Learn", slug="learn"))
    cls.course = learn.add_child(
        instance=CoursePage(
            title="First steps",
            slug="first-steps",
            course_code="H1",
            short_description="Write your first program.",
            detailed_description="d",
            difficulty_level="beginner",
            estimated_duration=1,
            is_free=True,
            instructor=teacher,
            skill_level=skill,
        )
    )


class PageHeadTagTests(BuiltAppTestCase):
    """A blog post and a course are sent with their own title and description.

    Link-preview fetchers and some crawlers do not run the app, so what
    Django sends in <head> is all they ever read.
    """

    @classmethod
    def setUpTestData(cls) -> None:
        make_post_and_course(cls)

    def page(self, address: str, **headers: str) -> str:
        response = self.client.get(address, headers=headers)
        self.assertEqual(response.status_code, 200)
        html: str = response.content.decode()
        return html

    def assert_general_head(self, html: str) -> None:
        self.assertIn("<title>Learning Studio</title>", html)
        self.assertIn('content="The general description."', html)

    def test_a_blog_post_carries_its_own_head(self) -> None:
        for address in ("/blog/loops-slowly/", "/blog/loops-slowly"):
            with self.subTest(address=address):
                html = self.page(address)
                self.assertIn("<title>Loops, slowly | Learning Studio</title>", html)
                self.assertEqual(html.count("<title>"), 1)
                self.assertIn(
                    '<meta name="description" content="What a loop does, one step at a time." />',
                    html,
                )
                self.assertIn('<meta property="og:title" content="Loops, slowly" />', html)
                self.assertIn('<meta property="og:type" content="article" />', html)
                self.assertIn(
                    '<meta property="og:url" content="http://testserver/blog/loops-slowly" />', html
                )
                # The general tags are gone, not left beside the new ones.
                self.assertNotIn("The general description.", html)
                self.assertEqual(html.count('property="og:title"'), 1)
                self.assertEqual(html.count('property="og:type"'), 1)
                # The rest of the page is untouched.
                self.assertIn('<meta property="og:site_name" content="Learning Studio" />', html)
                self.assertIn("react/assets/main-test.js", html)

    def test_the_search_fields_win_when_an_editor_filled_them_in(self) -> None:
        self.post.seo_title = "Loops for beginners"
        self.post.search_description = "A gentle look at loops."
        self.post.save()
        html = self.page("/blog/loops-slowly/")
        self.assertIn("<title>Loops for beginners | Learning Studio</title>", html)
        self.assertIn('<meta name="description" content="A gentle look at loops." />', html)

    def test_no_cache_keeps_the_app_page(self) -> None:
        # A post, a plain view and a route that only the fallback middleware serves.
        for address in ("/blog/loops-slowly/", "/login/", "/", "/dashboard"):
            with self.subTest(address=address):
                response = self.client.get(address, headers={"Accept": "text/html"})
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response["Cache-Control"], "no-store")

    def test_text_from_the_cms_is_escaped(self) -> None:
        self.post.title = '</title><script>alert(1)</script> "quoted" \\1 \\g<0> & more'
        self.post.intro = '"><img src=x onerror=alert(1)>'
        self.post.save()
        html = self.page("/blog/loops-slowly/")
        self.assertNotIn("<script>alert(1)", html)
        self.assertNotIn("<img", html)
        self.assertEqual(html.count("<title>"), 1)
        self.assertEqual(html.count("</title>"), 1)
        self.assertIn(
            "<title>&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt; &quot;quoted&quot;"
            " \\1 \\g&lt;0&gt; &amp; more | Learning Studio</title>",
            html,
        )
        self.assertIn('content="&quot;&gt;&lt;img src=x onerror=alert(1)&gt;" />', html)

    def test_other_blog_addresses_keep_the_general_head(self) -> None:
        for address in ("/blog/", "/blog/not-ready/", "/blog/no-such-post/", "/blog/a/b/"):
            with self.subTest(address=address):
                html = self.page(address)
                self.assert_general_head(html)
                self.assertIn('<div id="root"></div>', html)

    def test_a_blog_post_carries_its_own_words(self) -> None:
        self.post.body = [
            ("heading", "Counting to three"),
            (
                "paragraph",
                "<p>A loop <b>repeats</b> a step.</p><ul><li>Once</li><li>Twice</li></ul>",
            ),
            (
                "code",
                {"language": "python", "code": "\n    for n in range(3):\n        print(n)\n"},
            ),
            ("quote", {"text": "Slow is smooth.", "attribute_name": "A teacher"}),
            ("callout", {"type": "tip", "title": "Try it", "text": "<p>Change the 3.</p>"}),
        ]
        self.post.save()
        html = self.page("/blog/loops-slowly/")
        self.assertIn(
            '<div id="root"><article class="page-copy">'
            "<h1>Loops, slowly</h1>"
            "<p>What a loop does, one step at a time.</p>"
            "<h2>Counting to three</h2>"
            "<p>A loop repeats a step.</p><p>Once</p><p>Twice</p>"
            "<pre>    for n in range(3):\n        print(n)</pre>"
            "<blockquote>Slow is smooth.</blockquote><p>A teacher</p>"
            "<p>Try it</p><p>Change the 3.</p>"
            "</article></div>",
            html,
        )

    def test_a_course_carries_its_own_words(self) -> None:
        self.course.detailed_description = "<p>Six short lessons.</p><p>No setup.</p>"
        self.course.save()
        html = self.page("/courses/first-steps", Accept="text/html")
        self.assertIn(
            '<div id="root"><article class="page-copy"><h1>First steps</h1>'
            "<p>Write your first program.</p><p>Six short lessons.</p><p>No setup.</p>"
            "</article></div>",
            html,
        )

    def test_words_from_the_cms_are_written_as_text(self) -> None:
        self.post.title = "</article></div><script>alert(1)</script> \\1 \\g<0>"
        self.post.intro = "</head><b>bold</b>"
        self.post.body = [
            ("heading", "<img src=x onerror=alert(2)>"),
            (
                "paragraph",
                "<p>&lt;script&gt;alert(3)&lt;/script&gt; <a href='javascript:x'>go</a></p>",
            ),
            ("code", {"language": "html", "code": "</pre><script>alert(4)</script>"}),
        ]
        self.post.save()
        html = self.page("/blog/loops-slowly/")
        for bad in ("<script>alert", "<img", "<b>", "<a ", "javascript:"):
            self.assertNotIn(bad, html)
        self.assertEqual(html.count("</head>"), 1)
        self.assertEqual(html.count("</article>"), 1)
        self.assertEqual(html.count("<pre>"), 1)
        self.assertIn(
            "<h1>&lt;/article&gt;&lt;/div&gt;&lt;script&gt;alert(1)&lt;/script&gt;"
            " \\1 \\g&lt;0&gt;</h1>",
            html,
        )
        self.assertIn("<p>&lt;script&gt;alert(3)&lt;/script&gt; go</p>", html)
        self.assertIn("<pre>&lt;/pre&gt;&lt;script&gt;alert(4)&lt;/script&gt;</pre>", html)

    def test_a_post_behind_a_login_keeps_the_general_head(self) -> None:
        from wagtail.models import PageViewRestriction

        PageViewRestriction.objects.create(
            page=self.post, restriction_type=PageViewRestriction.LOGIN
        )
        self.assert_general_head(self.page("/blog/loops-slowly/"))

    def test_a_course_carries_its_own_head(self) -> None:
        html = self.page("/courses/first-steps", Accept="text/html")
        self.assertIn("<title>First steps | Learning Studio</title>", html)
        self.assertIn('<meta name="description" content="Write your first program." />', html)
        self.assertIn('<meta property="og:type" content="website" />', html)
        self.assertIn(
            '<meta property="og:url" content="http://testserver/courses/first-steps" />', html
        )

    def test_a_course_answers_clients_that_name_no_type(self) -> None:
        # Link-preview fetchers send "*/*" or no Accept header at all.
        for headers in ({"Accept": "*/*"}, {}):
            with self.subTest(headers=headers):
                html = self.page("/courses/first-steps/", **headers)
                self.assertIn("<title>First steps | Learning Studio</title>", html)

    def test_a_course_still_answers_404_to_a_client_that_wants_json(self) -> None:
        response = self.client.get("/courses/first-steps/", headers={"Accept": "application/json"})
        self.assertEqual(response.status_code, 404)

    def test_other_react_addresses_still_need_a_client_that_asks_for_html(self) -> None:
        for address in ("/courses/", "/courses/no-such-course/", "/dashboard/"):
            with self.subTest(address=address):
                response = self.client.get(address, headers={"Accept": "*/*"})
                self.assertEqual(response.status_code, 404)
        self.assert_general_head(self.page("/courses/no-such-course/", Accept="text/html"))

    def test_a_lesson_address_keeps_the_general_head(self) -> None:
        self.assert_general_head(
            self.page("/courses/first-steps/lessons/hello", Accept="text/html")
        )

    def test_a_courses_welcome_is_the_react_app_with_the_general_head(self) -> None:
        for address in ("/courses/first-steps/welcome", "/courses/first-steps/welcome/"):
            with self.subTest(address=address):
                self.assert_general_head(self.page(address, Accept="text/html"))

    def test_a_post_with_a_picture_names_it_by_its_full_address(self) -> None:
        from wagtail.images import get_image_model
        from wagtail.images.tests.utils import get_test_image_file

        with tempfile.TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            image = get_image_model().objects.create(
                title="Loop", file=get_test_image_file(filename="loop.png")
            )
            self.post.featured_image = image
            self.post.save()
            html = self.page("/blog/loops-slowly/")
            self.assertRegex(
                html,
                r'<meta property="og:image" content="http://testserver/[^"]*fill-1200x630[^"]*" />',
            )

            # The file has gone missing: the page keeps its title, without a picture.
            image.renditions.all().delete()
            Path(image.file.path).unlink()
            with self.assertLogs("apps.frontend.head_tags", level="WARNING"):
                html = self.page("/blog/loops-slowly/")
            self.assertIn("<title>Loops, slowly | Learning Studio</title>", html)
            self.assertNotIn("og:image", html)

    def test_a_failed_lookup_costs_the_page_nothing(self) -> None:
        from unittest import mock

        with mock.patch("apps.frontend.head_tags._blog_head", side_effect=RuntimeError("boom")):
            with self.assertLogs("apps.frontend.head_tags", level="ERROR"):
                self.assert_general_head(self.page("/blog/loops-slowly/"))


class SitemapTests(BuiltAppTestCase):
    """Crawlers cannot follow links the app has not drawn yet; this is their list."""

    # The same post, draft and course as the head-tag tests.
    @classmethod
    def setUpTestData(cls) -> None:
        make_post_and_course(cls)

    def sitemap(self) -> str:
        response = self.client.get("/sitemap.xml")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/xml")
        text: str = response.content.decode()
        return text

    def test_it_lists_the_public_pages_by_their_app_addresses(self) -> None:
        from datetime import datetime, timezone

        # A page made in a test was never published through the editor.
        self.post.last_published_at = datetime(2026, 12, 2, 9, 30, tzinfo=timezone.utc)
        self.post.save()
        xml = self.sitemap()
        for address in ("/", "/courses", "/blog", "/courses/first-steps", "/blog/loops-slowly"):
            with self.subTest(address=address):
                self.assertIn(f"<loc>http://testserver{address}</loc>", xml)
        self.assertEqual(xml.count("<url>"), 5)
        self.assertIn("/blog/loops-slowly</loc><lastmod>2026-12-02</lastmod>", xml)
        self.assertEqual(xml.count("<lastmod>"), 1)

    def test_a_draft_and_a_page_behind_a_login_are_left_out(self) -> None:
        from wagtail.models import PageViewRestriction

        PageViewRestriction.objects.create(
            page=self.course, restriction_type=PageViewRestriction.LOGIN
        )
        xml = self.sitemap()
        self.assertNotIn("not-ready", xml)
        self.assertNotIn("first-steps", xml)

    def test_robots_names_the_sitemap_and_closes_nothing(self) -> None:
        response = self.client.get("/robots.txt")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "text/plain")
        self.assertEqual(
            response.content.decode(),
            "User-agent: *\nDisallow:\n\nSitemap: http://testserver/sitemap.xml\n",
        )

    def test_they_answer_only_get_and_head(self) -> None:
        for address in ("/sitemap.xml", "/robots.txt"):
            with self.subTest(address=address):
                self.assertEqual(self.client.post(address).status_code, 405)


class GeneralPictureTests(BuiltAppTestCase):
    """A page with no picture of its own is shared with the general one."""

    TAG = '<meta property="og:image" content="http://testserver/static/react/share.png" />'

    @classmethod
    def setUpTestData(cls) -> None:
        make_post_and_course(cls)

    def setUp(self) -> None:
        picture = Path(settings.REACT_BUILD_DIR, "share.png")
        picture.write_bytes(b"png")
        self.addCleanup(picture.unlink, missing_ok=True)

    def page(self, address: str) -> str:
        response = self.client.get(address, headers={"Accept": "text/html"})
        self.assertEqual(response.status_code, 200)
        html: str = response.content.decode()
        return html

    def test_pages_without_a_picture_name_the_general_one(self) -> None:
        for address in ("/", "/blog/", "/login/", "/forum/", "/courses", "/dashboard"):
            with self.subTest(address=address):
                html = self.page(address)
                self.assertEqual(html.count(self.TAG), 1)
                self.assertEqual(html.count("og:image"), 1)

    def test_a_post_and_a_course_without_a_picture_name_it_too(self) -> None:
        for address in ("/blog/loops-slowly/", "/courses/first-steps"):
            with self.subTest(address=address):
                html = self.page(address)
                self.assertEqual(html.count(self.TAG), 1)
                self.assertLess(html.index(self.TAG), html.index("</head>"))

    def test_a_page_that_names_a_picture_keeps_its_own(self) -> None:
        from django.test import RequestFactory

        from .head_tags import with_general_picture

        page = '<html><head><meta property="og:image" content="https://x.test/own.jpg" /></head></html>'
        self.assertEqual(with_general_picture(page, RequestFactory().get("/")), page)

    def test_a_build_without_the_picture_names_none(self) -> None:
        Path(settings.REACT_BUILD_DIR, "share.png").unlink()
        self.assertNotIn("og:image", self.page("/"))


class WithHeadTests(SimpleTestCase):
    """The rewrite itself, on pages shaped unlike the real build."""

    def head(self) -> "PageHead":
        return PageHead(
            title="T", description="D", kind="article", url="https://x.test/blog/t", image_url=None
        )

    def test_a_page_without_a_head_is_left_alone(self) -> None:
        self.assertEqual(with_head("<h1>Not built</h1>", self.head()), "<h1>Not built</h1>")

    def test_a_page_without_a_title_gets_one(self) -> None:
        html = with_head("<html><head></head><body></body></html>", self.head())
        self.assertEqual(html.count("<title>T | Learning Studio</title>"), 1)
        self.assertIn('<meta name="description" content="D" />', html)

    def test_a_picture_is_named_when_there_is_one(self) -> None:
        head = PageHead(
            title="T",
            description="D",
            kind="article",
            url="https://x.test/blog/t",
            image_url='https://x.test/media/a"b.jpg',
        )
        html = with_head("<html><head><title>x</title></head></html>", head)
        self.assertIn(
            '<meta property="og:image" content="https://x.test/media/a&quot;b.jpg" />', html
        )
        self.assertNotIn("og:image", with_head("<html><head></head></html>", self.head()))


class WithTextTests(SimpleTestCase):
    """The root element's rewrite, on pages shaped unlike the real build."""

    def test_a_root_that_is_not_empty_is_left_alone(self) -> None:
        from .page_text import with_text

        page = '<div id="root"><p>already here</p></div>'
        self.assertEqual(with_text(page, (("h1", "T"),)), page)

    def test_a_page_with_no_words_is_left_alone(self) -> None:
        from .page_text import with_text

        page = '<div id="root"></div>'
        self.assertEqual(with_text(page, ()), page)
        self.assertEqual(with_text(page, (("h1", ""), ("script", "x"))), page)

    def test_only_this_modules_own_tags_are_written(self) -> None:
        from .page_text import as_html

        self.assertEqual(
            as_html((("script", "alert(1)"), ("p", "kept"))),
            '<article class="page-copy"><p>kept</p></article>',
        )

    def test_rich_text_becomes_one_line_per_paragraph(self) -> None:
        from .page_text import rich_text_lines

        self.assertEqual(
            rich_text_lines("<p>One&nbsp;&amp; two</p><h3>Three</h3>four<br/>five"),
            ["One & two", "Three", "four", "five"],
        )
        self.assertEqual(rich_text_lines(None), [])
        self.assertEqual(rich_text_lines(""), [])


class NoBuildTests(TestCase):
    """A checkout where `npm run build` has not been run."""

    @classmethod
    def setUpClass(cls) -> None:
        empty_dir = cls.enterClassContext(tempfile.TemporaryDirectory())
        cls.enterClassContext(override_settings(REACT_BUILD_DIR=empty_dir))
        super().setUpClass()

    def test_auth_pages_say_how_to_build_the_app(self) -> None:
        response = self.client.get("/login/")
        self.assertEqual(response.status_code, 503)
        self.assertIn("npm run build", response.content.decode())

    def test_a_build_that_goes_away_before_it_is_read_is_a_503(self) -> None:
        # What a deploy can do: the file is there when looked for, gone when opened.
        with patch("os.path.exists", return_value=True):
            response = self.client.get("/login/")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response["Cache-Control"], "no-store")

    def test_react_route_stays_a_404(self) -> None:
        response = self.client.get("/dashboard/", headers={"Accept": "text/html"})
        self.assertEqual(response.status_code, 404)

    def test_wagtail_and_the_old_playground_answer_without_a_build(self) -> None:
        from io import StringIO

        from django.core.management import call_command

        call_command("create_wagtail_site", stdout=StringIO())
        home = self.client.get("/")
        self.assertEqual(home.status_code, 200)
        self.assertTemplateUsed(home, "blog/home_page.html")
        blog = self.client.get("/blog/")
        self.assertEqual(blog.status_code, 200)
        self.assertTemplateUsed(blog, "blog/blog_index_page.html")
        playground = self.client.get("/playground/")
        self.assertEqual(playground.status_code, 200)
        self.assertTemplateUsed(playground, "learning/code_playground_modern.html")


class StaticReferenceTests(SimpleTestCase):
    """
    Files that templates/base/base.html and static/manifest.json name must exist.

    Production serves static files through a manifest (see STORAGES in the
    production settings), and there {% static %} raises for a file that was
    never collected, so one missing icon fails every page built on base.html.
    """

    def test_static_files_named_in_the_base_template_exist(self) -> None:
        template = (settings.BASE_DIR / "templates" / "base" / "base.html").read_text(
            encoding="utf-8"
        )
        names = re.findall(r"""\{%\s*static\s+['"]([^'"]+)['"]\s*%\}""", template)
        self.assertTrue(names)
        for name in names:
            with self.subTest(name=name):
                self.assertIsNotNone(finders.find(name), f"{name} is not in any static folder")

    def test_icons_named_in_the_web_manifest_exist(self) -> None:
        manifest = json.loads(
            (settings.BASE_DIR / "static" / "manifest.json").read_text(encoding="utf-8")
        )
        icons = manifest["icons"] + [
            icon for shortcut in manifest["shortcuts"] for icon in shortcut.get("icons", [])
        ]
        self.assertTrue(icons)
        for icon in icons:
            with self.subTest(src=icon["src"]):
                self.assertTrue(icon["src"].startswith(settings.STATIC_URL))
                self.assertIsNotNone(finders.find(icon["src"].removeprefix(settings.STATIC_URL)))

    def test_django_and_react_pages_share_one_icon(self) -> None:
        django_icon = settings.BASE_DIR / "static" / "images" / "favicon.svg"
        react_icon = settings.BASE_DIR / "frontend" / "public" / "favicon.svg"
        self.assertEqual(django_icon.read_bytes(), react_icon.read_bytes())


class PracticeSessionPageTests(BuiltAppTestCase):
    """The player of practice sessions, which the phone app opens in a web view."""

    PAGE = '<!doctype html><script type="module" src="/static/react/assets/practice-1.js"></script>'

    def setUp(self) -> None:
        self.page = Path(settings.REACT_BUILD_DIR, "practice.html")
        self.page.write_text(self.PAGE, encoding="utf-8")
        self.addCleanup(self.page.unlink, missing_ok=True)

    def test_the_built_page_is_sent(self) -> None:
        response = self.client.get("/practice-session/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content.decode(), self.PAGE)

    def test_its_policy_is_its_own_and_the_only_one(self) -> None:
        response = self.client.get("/practice-session/")
        self.assertEqual(
            response["Content-Security-Policy"],
            "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: blob:; media-src 'self'; font-src 'self'; "
            "connect-src 'self'; frame-src 'self'; form-action 'none'; base-uri 'none'; "
            "frame-ancestors 'none'",
        )
        self.assertNotIn("Content-Security-Policy-Report-Only", response)

    @override_settings(MEDIA_URL="https://media.example.com/uploads/")
    def test_recordings_and_pictures_may_come_from_the_media_host(self) -> None:
        policy = self.client.get("/practice-session/")["Content-Security-Policy"]
        self.assertIn("img-src 'self' data: blob: https://media.example.com;", policy)
        self.assertIn("media-src 'self' https://media.example.com;", policy)
        self.assertEqual(policy.count("media.example.com"), 2)

    def test_a_phone_asks_again_for_it_each_time(self) -> None:
        # A web view keeps old pages, and an old one names scripts a deploy has taken away.
        self.assertEqual(self.client.get("/practice-session/")["Cache-Control"], "no-cache")

    def test_it_sets_no_cookie(self) -> None:
        self.assertEqual(len(self.client.get("/practice-session/").cookies), 0)

    def test_it_is_only_read(self) -> None:
        self.assertEqual(self.client.head("/practice-session/").status_code, 200)
        self.assertEqual(self.client.post("/practice-session/").status_code, 405)

    def test_without_a_build_it_says_so(self) -> None:
        self.page.unlink()
        response = self.client.get("/practice-session/")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response["Cache-Control"], "no-cache")
