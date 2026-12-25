"""Every route that sends an author's rich text cleans it and expands its links."""

from __future__ import annotations

from typing import Any

from django.core.cache import cache
from django.test import TestCase
from wagtail.models import Page, Site

from apps.api.content_serializers.common import sanitize_rich_text
from apps.blog.models import (
    BlogIndexPage,
    BlogPage,
    CoursePage,
    ExercisePage,
    HomePage,
    LearningIndexPage,
    StepBasedExercisePage,
)


class RichTextRouteTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.home = Site.objects.get(is_default_site=True).root_page
        self.text = (
            f'<p><b>Kept</b> <a linktype="page" id="{self.home.pk}">home</a>'
            "<script>alert(1)</script></p>"
        )

    def add(self, parent: Page, page: Page) -> None:
        parent.add_child(instance=page)

    def get(self, path: str) -> Any:
        response = self.client.get(f"/api/v1/{path}")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def assert_clean(self, html: str, *, links: bool = True) -> None:
        self.assertIn("<b>Kept</b>", html)
        self.assertNotIn("<script", html)
        self.assertNotIn("linktype", html)
        if links:
            self.assertIn('href="/"', html)

    def test_homepage(self) -> None:
        self.add(self.home, HomePage(title="H", slug="home-rich", hero_description=self.text))
        self.assert_clean(self.get("wagtail/homepage/")["hero_description"])

    def test_learning_page(self) -> None:
        self.add(self.home, LearningIndexPage(title="L", slug="learn-rich", intro=self.text))
        self.assert_clean(self.get("learning/")["intro"])

    def test_course(self) -> None:
        self.add(
            self.home,
            CoursePage(
                title="C",
                slug="rich",
                course_code="RICH",
                short_description="s",
                detailed_description=self.text,
                prerequisites=self.text,
            ),
        )
        course = self.get("learning/courses/rich/")
        self.assert_clean(course["detailed_description"])
        self.assert_clean(course["prerequisites"])

    def test_exercise(self) -> None:
        self.add(
            self.home,
            ExercisePage(
                title="E",
                slug="rich",
                exercise_type="project",
                description=self.text,
                exercise_content=[
                    ("instruction", self.text),
                    ("code_example", {"code": "a < b", "explanation": self.text}),
                    ("hint_block", {"hint_type": "tip", "content": self.text}),
                ],
                hints=[("hint", {"hint_text": self.text, "reveal_after_attempts": 1})],
            ),
        )
        exercise = self.get("wagtail/exercises/rich/")
        instruction, example, hint = exercise["exercise_content"]
        for html in (
            exercise["description"],
            instruction["value"],
            example["explanation"],
            hint["content"],
            exercise["hints"][0]["hint_text"],
        ):
            self.assert_clean(html)
        self.assertEqual(example["code"], "a < b")
        # A list row is a preview: looking up the page behind each link would
        # cost a query a row.
        self.assert_clean(
            self.get("wagtail/exercises/")["exercises"][0]["description"], links=False
        )

    def test_step_exercise(self) -> None:
        self.add(
            self.home,
            StepBasedExercisePage(
                title="S",
                slug="rich",
                exercise_steps=[
                    (
                        "exercise_step",
                        {
                            "step_number": 1,
                            "title": "One",
                            "description": self.text,
                            "exercise_type": "code",
                            "template": "a < b",
                        },
                    )
                ],
                general_hints=[("hint", {"hint_text": self.text, "show_after_step": 1})],
            ),
        )
        exercise = self.get("wagtail/step-exercises/rich/")
        self.assert_clean(exercise["steps"][0]["description"])
        self.assertEqual(exercise["steps"][0]["template"], "a < b")
        self.assert_clean(exercise["general_hints"][0]["hint_text"])
        # The page shows a hint only once this step is done.
        self.assertEqual(exercise["general_hints"][0]["show_after_step"], 1)

    def test_blog_list_preview_is_cleaned_after_it_is_cut(self) -> None:
        index = self.home.add_child(instance=BlogIndexPage(title="B", slug="blog-rich"))
        # The cut at 200 characters falls inside the last tag.
        filler = "x" * 120
        body = f'<p><b>Kept</b><script>alert(1)</script>{filler}<img alt="{filler}"></p>'
        self.add(
            index,
            BlogPage(title="P", slug="p", intro="i", date="2026-12-01", body=[("paragraph", body)]),
        )
        preview = self.get("blog/")["posts"][0]["body_preview"][0]["value"]
        self.assert_clean(preview, links=False)
        self.assertNotIn("<img", preview)

    def test_the_wrapper_of_an_embed_is_not_shown_as_text(self) -> None:
        video = '<iframe src="https://player.vimeo.com/video/1"></iframe>'
        html = sanitize_rich_text(
            f'<div style="padding-bottom: 56%" class="responsive-object">{video}</div>'
        )
        self.assertEqual(html, f"<div>{video}</div>")
