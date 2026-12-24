"""
The Wagtail exercise routes answer requests at all, for a visitor and for a
learner, and their replies carry no answers.

Until these were repaired every one of them answered 500, which hid what
they would have sent.
"""

import json
from types import SimpleNamespace
from typing import Any

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import RequestFactory, TestCase
from rest_framework.test import APIClient
from wagtail.models import Page

from apps.api.content_serializers.streamfield import serialize_streamfield
from apps.api.tests.test_exercise_answers_hidden import has_key
from apps.blog.models import CoursePage, ExercisePage, LessonPage, SkillLevel, StepBasedExercisePage

User = get_user_model()


class WagtailRouteTests(TestCase):

    def setUp(self) -> None:
        cache.clear()
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        root.add_child(
            instance=ExercisePage(
                title="Sum a list",
                slug="sum-a-list",
                description="Add the numbers up.",
                exercise_type="coding",
                solution_code="return sum(numbers)",
                live=True,
            )
        )
        skill = SkillLevel.objects.create(name="Beginner", slug="beginner-routes", order=1)
        owner = User.objects.create_user(
            username="author", email="author@example.com", password="testpass123"
        )

        def course(slug: str) -> CoursePage:
            page: CoursePage = root.add_child(
                instance=CoursePage(
                    title=slug,
                    slug=slug,
                    course_code=slug[:8],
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
            return page

        a_course = course("a-course")
        course("other-course")
        for lesson_slug, title in (("a-lesson", "Practice in A"), ("b-lesson", "Practice in B")):
            lesson = a_course.add_child(
                instance=LessonPage(
                    title=lesson_slug,
                    slug=lesson_slug,
                    lesson_number=1,
                    estimated_duration="5 minutes",
                    intro="Intro",
                    live=True,
                )
            )
            exercise = lesson.add_child(
                instance=ExercisePage(
                    title=title,
                    slug=f"practice-{lesson_slug}",
                    description="d",
                    exercise_type="coding",
                    starter_code="pass",
                    live=True,
                )
            )
            # The models refuse a shared slug, so these two are given one
            # behind their backs, as rows written another way might have.
            ExercisePage.objects.filter(pk=exercise.pk).update(slug="practice")
        self.root = root
        self.a_course = a_course
        self.client = APIClient()

    def add_step_page(
        self, slug: str, progressive_hints: str = "", alternative_solutions: str = ""
    ) -> None:
        self.root.add_child(
            instance=StepBasedExercisePage(
                title=slug,
                slug=slug,
                live=True,
                exercise_steps=[
                    (
                        "exercise_step",
                        {
                            "step_number": 1,
                            "title": "Append",
                            "description": "<p>Fill it in.</p>",
                            "exercise_type": "fill_blank",
                            "template": "items.{{BLANK_1}}(1)",
                            "solutions": '{"1": "append"}',
                            "alternative_solutions": alternative_solutions,
                            "points": 10,
                            "success_message": "Done",
                            "hint": "One word.",
                            "progressive_hints": progressive_hints,
                        },
                    )
                ],
            )
        )

    def step(self, slug: str) -> dict[str, Any]:
        reply = self.client.get(f"/api/v1/wagtail/step-exercises/{slug}/").json()
        first_step: dict[str, Any] = reply["steps"][0]
        return first_step

    def test_step_reply_carries_the_steps_alternative_solutions(self) -> None:
        # Spaces are trimmed, as the learner's answer is; an empty answer is dropped.
        self.add_step_page(
            "with-alternatives", alternative_solutions='{"1": [" append ", "extend", "  "]}'
        )
        self.assertEqual(
            self.step("with-alternatives")["alternative_solutions"], {"1": ["append", "extend"]}
        )

    def test_step_alternatives_that_are_missing_or_malformed_are_empty(self) -> None:
        for position, stored in enumerate(
            ("", "not json", '["append"]', '{"1": 5}', '{"1": [5, "x"]}')
        ):
            with self.subTest(stored=stored):
                self.add_step_page(f"bad-alternatives-{position}", alternative_solutions=stored)
                expected = {"1": ["x"]} if stored == '{"1": [5, "x"]}' else {}
                self.assertEqual(
                    self.step(f"bad-alternatives-{position}")["alternative_solutions"], expected
                )

    def test_step_reply_carries_the_steps_progressive_hints(self) -> None:
        hints = [
            {
                "level": 1,
                "type": "conceptual",
                "title": "Think",
                "content": "Add to the end.",
                "triggerTime": 30,
                "triggerAttempts": 2,
            }
        ]
        self.add_step_page("with-hints", json.dumps(hints))
        step = self.client.get("/api/v1/wagtail/step-exercises/with-hints/").json()["steps"][0]
        self.assertEqual(step["progressive_hints"], hints)
        self.assertEqual(step["hint"], "One word.")

    def test_step_hints_that_are_not_a_list_of_objects_are_left_out(self) -> None:
        stored_values = (
            "",
            "not json",
            '{"level": 1}',
            '[1, "two"]',
            "null",
            '[{"title": "todo"}]',
        )
        for position, stored in enumerate(stored_values):
            with self.subTest(stored=stored):
                self.add_step_page(f"bad-hints-{position}", stored)
                response = self.client.get(f"/api/v1/wagtail/step-exercises/bad-hints-{position}/")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["steps"][0]["progressive_hints"], [])

    def test_step_hints_come_out_in_the_shape_the_panel_needs(self) -> None:
        self.add_step_page(
            "rough-hints",
            json.dumps(
                [
                    {
                        "level": "1",
                        "type": "near_solution",
                        "content": "First.",
                        "triggerAttempts": 0,
                    },
                    "stray",
                    {
                        "level": 7,
                        "title": "Last",
                        "content": "Second.",
                        "triggerTime": 90,
                        "triggerAttempts": 3,
                    },
                ]
            ),
        )
        step = self.client.get("/api/v1/wagtail/step-exercises/rough-hints/").json()["steps"][0]
        self.assertEqual(
            step["progressive_hints"],
            [
                {
                    "level": 1,
                    "type": "near-solution",
                    "title": "Hint",
                    "content": "First.",
                    "triggerTime": 60,
                    "triggerAttempts": 1,
                },
                {
                    "level": 2,
                    "type": "conceptual",
                    "title": "Last",
                    "content": "Second.",
                    "triggerTime": 90,
                    "triggerAttempts": 3,
                },
            ],
        )

    def test_step_hints_stored_as_a_list_are_read(self) -> None:
        from apps.api.views.wagtail import _step_hints

        self.assertEqual(len(_step_hints([{"content": "c"}])), 1)
        self.assertEqual(_step_hints(None), [])
        self.assertEqual(
            _step_hints('[{"content": "c", "triggerTime": NaN}]')[0]["triggerTime"], 60
        )

    def test_nested_exercise_address(self) -> None:
        nested = "/api/v1/learning/courses/{}/lessons/{}/exercises/{}/"
        response = self.client.get(nested.format("a-course", "a-lesson", "practice"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["title"], "Practice in A")
        self.assertFalse(has_key(response.json(), "solution_code"))
        # The same slug under another lesson is another exercise.
        response = self.client.get(nested.format("a-course", "b-lesson", "practice"))
        self.assertEqual(response.json()["title"], "Practice in B")
        # A course that does not hold the exercise does not find it.
        self.assertEqual(
            self.client.get(nested.format("no-course", "a-lesson", "practice")).status_code, 404
        )
        self.assertEqual(
            self.client.get(nested.format("other-course", "a-lesson", "practice")).status_code, 404
        )
        # Nor does a lesson that does not exist in the course.
        self.assertEqual(
            self.client.get(nested.format("a-course", "no-lesson", "practice")).status_code, 404
        )

    def test_flat_address_with_a_shared_slug_is_refused_not_guessed(self) -> None:
        with self.assertLogs("apps.api.views.wagtail", level="ERROR"):
            response = self.client.get("/api/v1/wagtail/exercises/practice/")
        self.assertEqual(response.status_code, 404)

    def test_step_address_with_a_shared_slug_is_refused_not_guessed(self) -> None:
        self.add_step_page("steps")
        self.add_step_page("other-steps")
        StepBasedExercisePage.objects.filter(slug="other-steps").update(slug="steps")
        with self.assertLogs("apps.api.views.wagtail", level="ERROR"):
            response = self.client.get("/api/v1/wagtail/step-exercises/steps/")
        self.assertEqual(response.status_code, 404)

    def place(self, path: str) -> tuple[Any, Any]:
        body = self.client.get(f"/api/v1/{path}").json()
        return tuple(body[key] and body[key]["slug"] for key in ("lesson", "course"))

    def test_an_exercise_in_a_lesson_names_its_lesson_and_course(self) -> None:
        path = "learning/courses/a-course/lessons/a-lesson/exercises/practice/"
        self.assertEqual(self.place(path), ("a-lesson", "a-course"))

    def test_an_exercise_straight_under_a_course_has_no_lesson(self) -> None:
        self.a_course.add_child(
            instance=ExercisePage(
                title="Direct", slug="direct", exercise_type="project", description="d"
            )
        )
        self.a_course.add_child(instance=StepBasedExercisePage(title="Steps", slug="direct-steps"))
        self.assertEqual(self.place("wagtail/exercises/direct/"), (None, "a-course"))
        self.assertEqual(self.place("wagtail/step-exercises/direct-steps/"), (None, "a-course"))

    def test_an_exercise_outside_any_course_names_neither(self) -> None:
        self.add_step_page("loose-steps")
        self.assertEqual(self.place("wagtail/exercises/sum-a-list/"), (None, None))
        self.assertEqual(self.place("wagtail/step-exercises/loose-steps/"), (None, None))

    def add_quiz_page(self, slug: str, question_data: Any, exercise_type: str = "quiz") -> None:
        self.root.add_child(
            instance=ExercisePage(
                title=slug,
                slug=slug,
                description="d",
                exercise_type=exercise_type,
                question_data=question_data,
                live=True,
            )
        )

    def quiz_questions(self, slug: str) -> Any:
        return self.client.get(f"/api/v1/wagtail/exercises/{slug}/").json()["quiz"]["questions"]

    def test_only_a_quiz_sends_its_question_data(self) -> None:
        # A project page can hold question_data too; none of it is sent.
        self.add_quiz_page(
            "not-a-quiz",
            {"question": "Q?", "options": ["a", "b"], "correct_answer": 0},
            exercise_type="project",
        )
        for slug in ("sum-a-list", "not-a-quiz"):
            body = self.client.get(f"/api/v1/wagtail/exercises/{slug}/").json()
            self.assertFalse(has_key(body, "question_data"))
            self.assertFalse(has_key(body, "quiz"))

    def test_quiz_reply_carries_one_stored_question(self) -> None:
        # The shape create_sample_exercises wrote.
        self.add_quiz_page(
            "one-question",
            {
                "question": "Which makes a list?",
                "options": ["[1]", "(1,)"],
                "correct_answer": 0,
                "explanation": "Square brackets.",
            },
            exercise_type="multiple_choice",
        )
        self.assertEqual(
            self.quiz_questions("one-question"),
            [
                {
                    "id": 1,
                    "question": "Which makes a list?",
                    "options": ["[1]", "(1,)"],
                    "correct": 0,
                    "explanation": "Square brackets.",
                }
            ],
        )
        body = self.client.get("/api/v1/wagtail/exercises/one-question/").json()
        self.assertFalse(has_key(body, "question_data"))

    def test_quiz_reply_carries_a_list_of_questions(self) -> None:
        good = {"question": "Q?", "options": ["a", 2], "correct": 1}
        self.add_quiz_page(
            "several",
            {
                "questions": [
                    good,
                    "not a question",
                    {"question": "", "options": ["a", "b"], "correct": 0},
                    {"question": "One option", "options": ["a"], "correct": 0},
                    {"question": "Out of range", "options": ["a", "b"], "correct": 2},
                    {"question": "True is not a position", "options": ["a", "b"], "correct": True},
                    {"question": "No answer", "options": ["a", "b"]},
                    good,
                ]
            },
        )
        self.assertEqual(
            self.quiz_questions("several"),
            [
                {"id": 1, "question": "Q?", "options": ["a", "2"], "correct": 1, "explanation": ""},
                {"id": 2, "question": "Q?", "options": ["a", "2"], "correct": 1, "explanation": ""},
            ],
        )

    def test_quiz_reads_answers_and_data_typed_loosely(self) -> None:
        self.add_quiz_page(
            "loose",
            json.dumps(
                [
                    {"question": "As text", "options": ["a", "b"], "correct": "1"},
                    {"question": "As a float", "options": ["a", "b"], "correct": 1.0},
                    {
                        "question": "Other key",
                        "options": ["a", "b"],
                        "correct": None,
                        "correct_answer": 0,
                    },
                    {"question": "Odd options", "options": [{"text": "a"}, None], "correct": 0},
                ]
            ),
        )
        with self.assertLogs("apps.api.views.wagtail", level="WARNING") as logs:
            questions = self.quiz_questions("loose")
        self.assertEqual([q["correct"] for q in questions], [1, 1, 0])
        self.assertEqual(len(logs.output), 1)
        self.assertIn("question 4", logs.output[0])

    def test_quiz_hints_come_out_in_the_shape_the_panel_needs(self) -> None:
        self.root.add_child(
            instance=ExercisePage(
                title="hinted",
                slug="hinted",
                description="d",
                exercise_type="quiz",
                live=True,
                question_data={"question": "Q?", "options": ["a", "b"], "correct_answer": 0},
                progressive_hints=[None, {"content": "Think.", "triggerAttempts": 0}],
            )
        )
        hints = self.client.get("/api/v1/wagtail/exercises/hinted/").json()["quiz"][
            "progressiveHints"
        ]
        self.assertEqual(
            [(h["level"], h["content"], h["triggerAttempts"]) for h in hints], [(1, "Think.", 1)]
        )

    def test_quiz_with_unusable_question_data_has_no_questions(self) -> None:
        unusable: tuple[Any, ...] = (None, "text", 5, {"questions": "text"}, [])
        for number, stored in enumerate(unusable):
            self.add_quiz_page(f"unusable-{number}", stored)
            self.assertEqual(self.quiz_questions(f"unusable-{number}"), [])

    def test_missing_pages_are_404(self) -> None:
        for path in (
            "/api/v1/wagtail/exercises/none/",
            "/api/v1/wagtail/step-exercises/none/",
            "/api/v1/learning/courses/none/",
            "/api/v1/learning/courses/none/exercises/",
        ):
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, 404)

    def test_lesson_exercise_block_has_no_solution(self) -> None:
        block = SimpleNamespace(
            block_type="interactive_exercise",
            value={
                "title": "Try it",
                "instructions": "Write it",
                "starter_code": "pass",
                "solution": "the-answer",
                "hints": [],
            },
        )
        data = serialize_streamfield([block], RequestFactory().get("/"))
        self.assertEqual(data[0]["value"]["starter_code"], "pass")
        self.assertFalse(has_key(data, "solution"))
