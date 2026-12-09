"""The scripted tutor: replies read from a card's own stored hints."""

from __future__ import annotations

from typing import Any

from django.contrib.auth import get_user_model
from django.test import TestCase
from wagtail.models import Page

from apps.api.services import scripted_tutor
from apps.api.services.scripted_tutor import SCRIPTED_END, scripted_hints, scripted_reply
from apps.api.services.tutor import UnknownCard
from apps.blog.models import CoursePage, ExercisePage, LessonPage, SkillLevel, StepBasedExercisePage

User = get_user_model()


class ScriptedHintsTests(TestCase):
    def setUp(self) -> None:
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        skill = SkillLevel.objects.create(name="Beginner", slug="beginner-scripted", order=1)
        owner = User.objects.create_user(
            username="author", email="author@example.com", password="testpass123"
        )
        self.course: CoursePage = root.add_child(
            instance=CoursePage(
                title="Course",
                slug="scripted-course",
                course_code="scripted",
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

    def lesson(self, content: list[dict[str, Any]]) -> LessonPage:
        page: LessonPage = self.course.add_child(
            instance=LessonPage(
                title="Loops",
                slug="loops",
                lesson_number=1,
                estimated_duration="5 minutes",
                intro="<p>Intro</p>",
                live=True,
                content=content,
            )
        )
        return page

    def test_exercise_hints_progressive_then_hint_blocks(self) -> None:
        page: ExercisePage = self.course.add_child(
            instance=ExercisePage(
                title="Print",
                slug="print",
                description="<p>d</p>",
                template_code="x",
                solutions={"1": "a"},
                solution_code="print('hi')",
                progressive_hints=[
                    {"title": "Start", "content": "Use print"},
                    {"content": "Quote the text"},
                ],
                hints=[{"type": "hint", "value": {"hint_text": "<p>Look at line 2</p>"}}],
                live=True,
            )
        )
        self.assertEqual(
            scripted_hints(page, ""), ["Start: Use print", "Quote the text", "Look at line 2"]
        )
        with self.assertRaises(UnknownCard):
            scripted_hints(page, "step-0")

    def test_step_hints_in_step_number_order(self) -> None:
        def step(number: int, **extra: Any) -> dict[str, Any]:
            return {
                "type": "exercise_step",
                "value": {
                    "step_number": number,
                    "title": f"S{number}",
                    "description": "<p>d</p>",
                    "exercise_type": "fill_blank",
                    "template": "x",
                    "solutions": '{"1": "1"}',
                    "points": 10,
                    **extra,
                },
            }

        page: StepBasedExercisePage = self.course.add_child(
            instance=StepBasedExercisePage(
                title="Steps",
                slug="steps",
                live=True,
                exercise_steps=[
                    step(2, hint="Wrong step"),
                    step(1, hint="Think loops", progressive_hints='[{"content":"Use range"}]'),
                ],
            )
        )
        self.assertEqual(scripted_hints(page, "step-0"), ["Think loops", "Use range"])
        self.assertEqual(scripted_hints(page, "step-1"), ["Wrong step"])
        with self.assertRaises(UnknownCard):
            scripted_hints(page, "step-2")
        with self.assertRaises(UnknownCard):
            scripted_hints(page, "")

    def test_step_progressive_hints_as_list_and_bad_json(self) -> None:
        def step(number: int, hints: Any) -> dict[str, Any]:
            return {
                "type": "exercise_step",
                "value": {
                    "step_number": number,
                    "title": "S",
                    "description": "<p>d</p>",
                    "exercise_type": "fill_blank",
                    "template": "x",
                    "solutions": '{"1": "1"}',
                    "points": 10,
                    "progressive_hints": hints,
                },
            }

        page: StepBasedExercisePage = self.course.add_child(
            instance=StepBasedExercisePage(
                title="Steps",
                slug="steps2",
                live=True,
                exercise_steps=[step(1, [{"title": "T", "content": "C"}]), step(2, "not json")],
            )
        )
        self.assertEqual(scripted_hints(page, "step-0"), ["T: C"])
        self.assertEqual(scripted_hints(page, "step-1"), [])

    def test_lesson_blocks(self) -> None:
        fill = {
            "template": "{{BLANK_1}} {{BLANK_2}}",
            "solutions": '{"1": "a", "2": "b"}',
        }
        page = self.lesson(
            [
                {"type": "text", "value": "<p>Read</p>", "id": "t1"},
                {
                    "type": "interactive_exercise",
                    "value": {
                        "title": "T",
                        "instructions": "<p>i</p>",
                        "starter_code": "",
                        "solution": "s",
                        "hints": ["One", "Two"],
                    },
                    "id": "x1",
                },
                {
                    "type": "fill_blank_code",
                    "value": {**fill, "ai_hints": '{"2": "Second", "1": "First"}'},
                    "id": "f1",
                },
                {"type": "fill_blank_code", "value": fill, "id": "f2"},
                {
                    "type": "tap_build_code",
                    "value": {"template": "{{SLOT_1}}", "solutions": '{"1": ["a"]}'},
                    "id": "p1",
                },
                {
                    "type": "multiple_choice_code",
                    "value": {
                        "template": "{{CHOICE_1}}",
                        "choices": '{"1": ["a", "b"]}',
                        "solutions": '{"1": "a"}',
                    },
                    "id": "m1",
                },
                {
                    "type": "quiz",
                    "value": {
                        "question": "Q?",
                        "options": ["a", "b"],
                        "correct_answer": 0,
                        "explanation": "",
                    },
                    "id": "q1",
                },
            ]
        )
        self.assertEqual(scripted_hints(page, "x1"), ["One", "Two"])
        # Puzzle cards walk their own hints in the browser: the server has none for them,
        # not even a fill-in card's ai_hints.
        self.assertEqual(scripted_hints(page, "f1"), [])
        self.assertEqual(scripted_hints(page, "f2"), [])
        self.assertEqual(scripted_hints(page, "p1"), [])
        self.assertEqual(scripted_hints(page, "m1"), [])
        self.assertEqual(scripted_hints(page, "q1"), [])
        # The text and the exercise after it are one reading card, keyed by the text.
        self.assertEqual(scripted_hints(page, "t1"), ["One", "Two"])
        self.assertEqual(scripted_hints(page, ""), [])
        with self.assertRaises(UnknownCard):
            scripted_hints(page, "nope")

    def test_reading_card_led_by_a_heading_gives_its_exercise_hints(self) -> None:
        def exercise(hints: list[str]) -> dict[str, Any]:
            return {
                "title": "T",
                "instructions": "<p>i</p>",
                "starter_code": "",
                "solution": "s",
                "hints": hints,
            }

        page = self.lesson(
            [
                {"type": "heading", "value": "Loops", "id": "h1"},
                {"type": "text", "value": "<p>Read</p>", "id": "t1"},
                # An exercise whose hints are all blank is passed over.
                {"type": "interactive_exercise", "value": exercise(["  "]), "id": "x0"},
                {"type": "interactive_exercise", "value": exercise(["One", "Two"]), "id": "x1"},
                {"type": "heading", "value": "Next", "id": "h2"},
                {"type": "interactive_exercise", "value": exercise(["Other"]), "id": "x2"},
                {"type": "text", "value": "<p>Alone</p>", "id": "t3"},
                {
                    "type": "quiz",
                    "value": {"question": "Q?", "options": ["a"], "correct_answer": 0},
                    "id": "q1",
                },
                {"type": "interactive_exercise", "value": exercise(["After quiz"]), "id": "x3"},
            ]
        )
        # The card is the run from the heading to the next heading; its key stays the heading's.
        self.assertEqual(scripted_hints(page, "h1"), ["One", "Two"])
        self.assertEqual(scripted_hints(page, "h2"), ["Other"])
        # A quiz ends the run: the exercise after it is a card of its own.
        self.assertEqual(scripted_hints(page, "t3"), [])
        self.assertEqual(scripted_hints(page, "x3"), ["After quiz"])

    def test_reply_walks_the_hints_then_closes(self) -> None:
        page = self.lesson(
            [
                {
                    "type": "interactive_exercise",
                    "value": {
                        "title": "T",
                        "instructions": "<p>i</p>",
                        "starter_code": "",
                        "solution": "s",
                        "hints": ["One", "Two"],
                    },
                    "id": "x1",
                },
                {"type": "text", "value": "<p>Read</p>", "id": "t1"},
            ]
        )
        # (text, is a hint, hints left after this one)
        self.assertEqual(scripted_reply(page, "x1", 0), ("One", True, 1))
        self.assertEqual(scripted_reply(page, "x1", 1), ("Two", True, 0))
        self.assertEqual(scripted_reply(page, "x1", 2), (SCRIPTED_END, False, 0))
        self.assertEqual(scripted_reply(page, "x1", 5), (SCRIPTED_END, False, 0))
        self.assertEqual(scripted_reply(page, "t1", 0), (SCRIPTED_END, False, 0))

    def test_copy_constants(self) -> None:
        # One closing line for everyone: the upgrade note says how the AI comes back.
        self.assertEqual(SCRIPTED_END, "That's all the hints I have for this one.")
        self.assertFalse(hasattr(scripted_tutor, "PUZZLE_POINTER"))
        self.assertFalse(hasattr(scripted_tutor, "SCRIPTED_PAID_END"))
        self.assertFalse(hasattr(scripted_tutor, "SCRIPTED_FREE_END"))
        self.assertEqual(
            scripted_tutor.UPGRADE_NOTE,
            "Your free AI help has ended. Subscribe to get the AI tutor back.",
        )
