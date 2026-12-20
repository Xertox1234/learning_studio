"""Concept lessons: the upload, the frame, the lesson block, scoring and the tutors."""

from __future__ import annotations

import json
from typing import Any

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import RequestFactory, TestCase, override_settings
from wagtail.admin.panels import get_edit_handler
from wagtail.models import Page

from apps.api.content_serializers.streamfield import serialize_streamfield
from apps.api.services.lesson_points import scoring_keys
from apps.api.services.scripted_tutor import scripted_hints
from apps.api.services.tutor import card_context
from apps.blog.concept_lessons import (
    MAX_LESSON_BYTES,
    ConceptLessonForm,
    LessonFileError,
    parse_lesson_html,
)
from apps.blog.models import ConceptLesson, CoursePage, LessonPage, SkillLevel
from apps.blog.views import CONCEPT_FRAME_CSP
from learning_community.settings.content_security_policy import production_policy

User = get_user_model()
CSP = "Content-Security-Policy"
CSP_REPORT_ONLY = "Content-Security-Policy-Report-Only"

STEPS = [
    {
        "title": "A name refers to an object",
        "narration": "Python builds a list.\n  Then nums refers to it.",
    },
    {"tab": "Same list", "narration": ""},
    {"title": "", "narration": "Only narration here."},
]


def lesson_html(
    steps: list[dict[str, Any]] | None = None, marker: str = "const STUDIO_CONFIG = "
) -> bytes:
    config = json.dumps({"title": "Names", "steps": STEPS if steps is None else steps})
    return (
        "<!DOCTYPE html><html><head><title>Names</title></head><body>"
        f"<script>\n{marker}{config};\nboot();</script></body></html>"
    ).encode()


def make_lesson(slug: str = "python-names") -> ConceptLesson:
    parsed = parse_lesson_html(lesson_html())
    return ConceptLesson.objects.create(
        title="How Python names share lists",
        slug=slug,
        html=parsed.html,
        transcript=parsed.transcript,
    )


class ParseLessonTests(TestCase):
    def test_transcript_has_one_paragraph_per_step(self) -> None:
        parsed = parse_lesson_html(lesson_html())
        self.assertEqual(
            parsed.transcript.split("\n\n"),
            [
                "A name refers to an object. Python builds a list. Then nums refers to it.",
                "Same list",
                "Only narration here.",
            ],
        )

    def test_the_last_config_wins(self) -> None:
        first = json.dumps({"steps": [{"title": "Old"}]})
        raw = lesson_html([{"title": "New"}]).replace(
            b"<script>", f"<script>\nconst STUDIO_CONFIG = {first};\n</script><script>".encode(), 1
        )
        self.assertEqual(parse_lesson_html(raw).transcript, "New")

    def test_refuses_files_that_are_not_lessons(self) -> None:
        cases = {
            "no config": b"<html><script>alert(1)</script></html>",
            "bad json": b"<script>\nconst STUDIO_CONFIG = {nope};</script>",
            "no steps": lesson_html([]),
            "steps not objects": lesson_html(["x"]),  # type: ignore[list-item]
            "not utf-8": b"\xff\xfe<script>",
            "too big": b"x" * (MAX_LESSON_BYTES + 1),
        }
        for name, raw in cases.items():
            with self.subTest(name), self.assertRaises(LessonFileError):
                parse_lesson_html(raw)


class ConceptLessonFormTests(TestCase):
    def form(
        self, data: dict[str, str], upload: bytes | None, instance: ConceptLesson | None = None
    ) -> Any:
        form_class = get_edit_handler(ConceptLesson).get_form_class()
        files = (
            {"lesson_file": SimpleUploadedFile("lesson.html", upload, "text/html")}
            if upload
            else {}
        )
        return form_class(data=data, files=files, instance=instance, for_user=None)

    def test_the_form_class_is_the_upload_form(self) -> None:
        self.assertTrue(
            issubclass(get_edit_handler(ConceptLesson).get_form_class(), ConceptLessonForm)
        )

    def test_upload_fills_html_and_transcript(self) -> None:
        form = self.form({"title": "Names", "slug": "names"}, lesson_html())
        self.assertTrue(form.is_valid(), form.errors)
        lesson = form.save()
        self.assertIn("const STUDIO_CONFIG", lesson.html)
        self.assertEqual(lesson.transcript_lines()[1], "Same list")

    def test_a_new_lesson_needs_a_file(self) -> None:
        form = self.form({"title": "Names", "slug": "names"}, None)
        self.assertFalse(form.is_valid())
        self.assertIn("lesson_file", form.errors)

    def test_a_bad_file_is_refused(self) -> None:
        form = self.form({"title": "Names", "slug": "names"}, b"<html>hello</html>")
        self.assertFalse(form.is_valid())
        self.assertIn("STUDIO_CONFIG", str(form.errors["lesson_file"]))

    def test_editing_without_a_file_keeps_the_lesson(self) -> None:
        lesson = make_lesson()
        form = self.form({"title": "Renamed", "slug": lesson.slug}, None, instance=lesson)
        self.assertTrue(form.is_valid(), form.errors)
        form.save()
        lesson.refresh_from_db()
        self.assertEqual(lesson.title, "Renamed")
        self.assertIn("const STUDIO_CONFIG", lesson.html)


class ConceptFrameTests(TestCase):
    def setUp(self) -> None:
        self.lesson = make_lesson()
        self.url = f"/concept-frame/{self.lesson.slug}/"

    def check_headers(self) -> None:
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content.decode(), self.lesson.html)
        self.assertEqual(response["Content-Type"], "text/html; charset=utf-8")
        self.assertEqual(response[CSP], CONCEPT_FRAME_CSP)
        self.assertEqual([n for n in response.headers if n.lower() == CSP.lower()], [CSP])
        self.assertNotIn(CSP_REPORT_ONLY, response)
        directives = {
            part.split(" ", 1)[0]: part.split(" ", 1)[1] if " " in part else ""
            for part in response[CSP].split("; ")
        }
        self.assertEqual(directives["sandbox"].split(), ["allow-scripts"])
        self.assertEqual(directives["connect-src"], "'none'")
        self.assertEqual(directives["default-src"], "'none'")
        self.assertEqual(directives["frame-ancestors"], "'self'")
        self.assertNotIn("https:", response[CSP])
        self.assertEqual(response["X-Frame-Options"], "SAMEORIGIN")

    def test_headers(self) -> None:
        self.check_headers()

    @override_settings(CONTENT_SECURITY_POLICY=production_policy([]))
    def test_headers_under_the_site_policy(self) -> None:
        self.check_headers()

    @override_settings(CONTENT_SECURITY_POLICY_REPORT_ONLY=production_policy([]))
    def test_no_report_only_header_under_a_report_only_site_policy(self) -> None:
        self.check_headers()

    def test_unknown_lesson_is_404(self) -> None:
        self.assertEqual(self.client.get("/concept-frame/no-such-lesson/").status_code, 404)

    def test_only_safe_methods(self) -> None:
        self.assertEqual(self.client.post(self.url).status_code, 405)

    def test_no_cookie_is_set(self) -> None:
        self.assertEqual(len(self.client.get(self.url).cookies), 0)


class ConceptCardInLessonTests(TestCase):
    def setUp(self) -> None:
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        skill = SkillLevel.objects.create(name="Beginner", slug="beginner-concept", order=1)
        owner = User.objects.create_user(username="author", email="author@example.com")
        course: CoursePage = root.add_child(
            instance=CoursePage(
                title="Course",
                slug="concept-course",
                course_code="concept",
                short_description="s",
                detailed_description="d",
                difficulty_level="beginner",
                estimated_duration=1,
                is_free=True,
                instructor=owner,
                skill_level=skill,
                live=True,
            )
        )
        self.concept = make_lesson()
        self.page: LessonPage = course.add_child(
            instance=LessonPage(
                title="Lists",
                slug="lists",
                lesson_number=1,
                estimated_duration="5 minutes",
                intro="<p>Intro</p>",
                live=True,
                content=[
                    {"type": "heading", "value": "Names"},
                    {
                        "type": "concept_card",
                        "value": {"lesson": self.concept.pk, "title": "", "intro": "Watch."},
                    },
                    {"type": "text", "value": "<p>After.</p>"},
                    {
                        "type": "quiz",
                        "value": {"question": "q", "options": ["a", "b"], "correct_answer": 0},
                    },
                ],
            )
        )
        self.blocks = list(self.page.content)

    def test_serialized_value(self) -> None:
        entry = serialize_streamfield(self.page.content, RequestFactory().get("/"))[1]
        self.assertEqual(entry["type"], "concept_card")
        self.assertEqual(entry["value"]["title"], "How Python names share lists")
        self.assertEqual(entry["value"]["intro"], "Watch.")
        self.assertRegex(entry["value"]["src"], r"^/concept-frame/python-names/\?v=\d+$")
        self.assertEqual(entry["value"]["transcript"], self.concept.transcript_lines())

    def test_reading_the_lesson_leaves_the_html_unloaded(self) -> None:
        # The HTML can be megabytes; only the frame view needs it.
        page = LessonPage.objects.get(pk=self.page.pk)
        lesson = list(page.content)[1].value["lesson"]
        self.assertIn("html", lesson.get_deferred_fields())
        self.assertEqual(lesson.slug, "python-names")

    def test_a_deleted_lesson_serializes_empty(self) -> None:
        self.concept.delete()
        page = LessonPage.objects.get(pk=self.page.pk)
        entry = serialize_streamfield(page.content, RequestFactory().get("/"))[1]
        self.assertEqual(entry["value"]["src"], "")
        self.assertEqual(entry["value"]["transcript"], [])

    def test_a_concept_card_scores_nothing(self) -> None:
        self.assertEqual(scoring_keys(self.page), [self.blocks[3].id])

    def test_the_concept_card_is_a_card_of_its_own(self) -> None:
        context = card_context(self.page, self.blocks[1].id)
        self.assertIn("[concept_card]", context)
        self.assertIn("step 1: A name refers to an object.", context)
        self.assertNotIn("After.", context)
        self.assertNotIn("[concept_card]", card_context(self.page, self.blocks[0].id))

    def test_scripted_hints_are_the_transcript(self) -> None:
        self.assertEqual(
            scripted_hints(self.page, self.blocks[1].id), self.concept.transcript_lines()
        )
