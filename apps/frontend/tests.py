"""Tests for the views that serve the React app."""

import json
import re
import tempfile
from pathlib import Path

from django.conf import settings
from django.contrib.staticfiles import finders
from django.test import SimpleTestCase, TestCase, override_settings

# What a Vite build's index.html looks like, as far as these tests care.
BUILT_INDEX_HTML = (
    "<!doctype html><html><head>"
    '<script type="module" src="/static/react/assets/main-test.js"></script>'
    '</head><body><div id="root"></div></body></html>'
)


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

    def test_django_playground_page_renders(self) -> None:
        # Its navigation bar linked to routes that no longer exist.
        self.assertEqual(self.client.get("/playground/").status_code, 200)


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

    def test_react_route_stays_a_404(self) -> None:
        response = self.client.get("/dashboard/", headers={"Accept": "text/html"})
        self.assertEqual(response.status_code, 404)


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
