"""
What `create_wagtail_site` writes into a new database.

The starter text must not state anything nobody has measured, and must name
every language the product teaches rather than Python alone.
"""

from io import StringIO

from django.core.management import call_command
from django.template.loader import render_to_string
from django.test import RequestFactory, TestCase

from apps.blog.models import BlogCategory, BlogIndexPage, HomePage

LANGUAGES = ("Python", "JavaScript", "TypeScript", "SQL", "HTML")


class SeededSiteTextTests(TestCase):
    home: HomePage

    @classmethod
    def setUpTestData(cls) -> None:
        call_command("create_wagtail_site", stdout=StringIO())
        cls.home = HomePage.objects.get()

    def _seeded_text(self) -> str:
        features = " ".join(
            f"{block.value['title']} {block.value['description']}" for block in self.home.features
        )
        categories = " ".join(f"{c.name} {c.description}" for c in BlogCategory.objects.all())
        return " ".join(
            [
                self.home.hero_title,
                self.home.hero_subtitle,
                self.home.hero_description,
                self.home.features_title,
                features,
                BlogIndexPage.objects.get().intro,
                categories,
            ]
        )

    def test_no_numbers_are_seeded(self) -> None:
        self.assertEqual(len(self.home.stats), 0)

    def test_the_text_makes_no_unmeasured_claims(self) -> None:
        text = self._seeded_text().lower()
        for phrase in ("thousands", "experienced", "24/7", "free", "ai-powered", "success"):
            self.assertNotIn(phrase, text)

    def test_the_hero_and_blog_intro_name_every_language(self) -> None:
        intro = BlogIndexPage.objects.get().intro
        for language in LANGUAGES:
            self.assertIn(language, self.home.hero_description)
            self.assertIn(language, intro)

    def test_there_is_a_category_for_each_language(self) -> None:
        names = set(BlogCategory.objects.values_list("name", flat=True))
        self.assertLessEqual(set(LANGUAGES), names)

    def test_running_it_twice_adds_nothing(self) -> None:
        before = BlogCategory.objects.count()
        call_command("create_wagtail_site", stdout=StringIO())
        self.assertEqual(HomePage.objects.count(), 1)
        self.assertEqual(BlogCategory.objects.count(), before)

    def test_the_old_template_shows_no_default_numbers_or_paragraph(self) -> None:
        request = RequestFactory().get("/")
        html = render_to_string(
            "blog/home_page.html", self.home.get_context(request), request=request
        )
        # Only the page's own sections: the shared header and footer carry old
        # wording of their own, which todo 037 covers.
        hero, _, rest = html.partition("<!-- Stats Section")
        stats, _, _ = rest.partition("<!-- Features Section -->")
        self.assertNotIn("Join thousands", hero)
        self.assertIn("Never written a line of code?", hero)
        self.assertNotIn("<section", stats)
