"""
No response that describes an exercise may carry its answers: its
`solution_code`, or a test case that is hidden or is not a sample. (The
submit endpoint, after a run, reports each case that is not hidden.)
"""

from typing import Any

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient
from wagtail.models import Page

from apps.api.serializers import (
    ExerciseSerializer,
    StudentProgressSerializer,
    SubmissionSerializer,
)
from apps.api.tests.test_exercise_submission_endpoint import make_exercise
from apps.blog.models import ExercisePage
from apps.learning.exercise_models import TestCase as ExerciseTestCase

HIDDEN_ANSWER = "hidden-answer"  # expected output of the hidden sample
GRADING_ANSWER = "grading-answer"  # expected output of a case that is not a sample
SAMPLE_ANSWER = "sample-answer"  # expected output of the sample learners may see


def has_key(data: Any, key: str) -> bool:
    """Whether `key` appears anywhere in a decoded JSON value."""
    if isinstance(data, dict):
        return key in data or any(has_key(value, key) for value in data.values())
    if isinstance(data, list):
        return any(has_key(item, key) for item in data)
    return False


class DjangoExerciseAnswerTests(TestCase):
    """
    The `Exercise` model and the serializers that carry it.

    The routes themselves are requested in test_exercise_api_routes.py.
    """

    def setUp(self) -> None:
        cache.clear()
        self.exercise = make_exercise()
        # make_exercise adds two cases that are not samples; add the rest.
        ExerciseTestCase.objects.create(
            exercise=self.exercise,
            name="sample",
            input_data="add(1000, 234)",
            expected_output=SAMPLE_ANSWER,
            order=3,
            is_sample=True,
        )
        ExerciseTestCase.objects.create(
            exercise=self.exercise,
            name="hidden sample",
            input_data="add(31000, 337)",
            expected_output=HIDDEN_ANSWER,
            order=4,
            is_sample=True,
            is_hidden=True,
        )
        ExerciseTestCase.objects.create(
            exercise=self.exercise,
            name="grading",
            input_data="add(271000, 828)",
            expected_output=GRADING_ANSWER,
            order=5,
        )
        self.client: APIClient = APIClient()

    def test_exercise_serializer_has_no_answer_fields(self) -> None:
        fields = ExerciseSerializer().fields
        self.assertNotIn("solution_code", fields)
        self.assertNotIn("expected_output", fields)

    def test_serializers_that_nest_an_exercise_have_no_solution_field(self) -> None:
        for serializer in (SubmissionSerializer, StudentProgressSerializer):
            with self.subTest(serializer=serializer.__name__):
                self.assertNotIn("solution_code", serializer().fields["exercise"].fields)  # type: ignore[attr-defined]

    def test_exercise_serializer_lists_only_cases_shown_to_learners(self) -> None:
        cases = ExerciseSerializer().get_test_cases(self.exercise)
        self.assertEqual([case["name"] for case in cases], ["sample"])

    def test_exercise_test_cases_action(self) -> None:
        response = self.client.get(f"/api/v1/exercises/{self.exercise.pk}/test_cases/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([case["name"] for case in response.json()], ["sample"])

    def test_test_case_list(self) -> None:
        response = self.client.get("/api/v1/test-cases/")
        self.assertEqual(response.status_code, 200)
        body = response.content.decode()
        self.assertIn(SAMPLE_ANSWER, body)
        self.assertNotIn(HIDDEN_ANSWER, body)
        self.assertNotIn(GRADING_ANSWER, body)

    def test_hidden_test_case_cannot_be_fetched_by_id(self) -> None:
        hidden = ExerciseTestCase.objects.get(name="hidden sample")
        response = self.client.get(f"/api/v1/test-cases/{hidden.pk}/")
        self.assertEqual(response.status_code, 404)


class WagtailExerciseAnswerTests(TestCase):
    """`ExercisePage`, through the slug views React reads."""

    def setUp(self) -> None:
        cache.clear()
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        self.page = root.add_child(
            instance=ExercisePage(
                title="Sum a list",
                slug="sum-a-list",
                description="Add the numbers up.",
                exercise_type="coding",
                starter_code="def total(numbers):\n    pass\n",
                solution_code="def total(numbers):\n    return sum(numbers)\n",
                template_code="x = {{BLANK_1}}",
                solutions={"1": "fill-in-answer"},
                test_cases=[
                    (
                        "test_case",
                        {
                            "input": "total([1000, 234])",
                            "expected_output": SAMPLE_ANSWER,
                            "description": "shown",
                            "is_hidden": False,
                        },
                    ),
                    (
                        "test_case",
                        {
                            "input": "total([31000, 337])",
                            "expected_output": HIDDEN_ANSWER,
                            "description": "final check",
                            "is_hidden": True,
                        },
                    ),
                ],
                live=True,
            )
        )
        self.client: APIClient = APIClient()

    def assert_no_answers(self, path: str) -> None:
        response = self.client.get(path)
        self.assertEqual(response.status_code, 200, path)
        data = response.json()
        body = response.content.decode()
        self.assertFalse(has_key(data, "solution_code"), path)
        self.assertNotIn("return sum(numbers)", body, path)
        self.assertNotIn(HIDDEN_ANSWER, body, path)
        self.assertEqual([case["description"] for case in data["test_cases"]], ["shown"])
        self.assertEqual(data["starter_code"], "def total(numbers):\n    pass\n")
        # Fill-in-the-blank answers are checked in the browser, so they stay.
        self.assertEqual(data["solutions"], {"1": "fill-in-answer"})

    def test_exercise_detail_by_slug(self) -> None:
        self.assert_no_answers("/api/v1/wagtail/exercises/sum-a-list/")

    def test_unknown_exercise_is_a_404(self) -> None:
        response = self.client.get("/api/v1/wagtail/exercises/no-such-exercise/")
        self.assertEqual(response.status_code, 404)

    def test_exercise_lists_carry_no_solution(self) -> None:
        response = self.client.get("/api/v1/wagtail/exercises/")
        self.assertEqual(response.status_code, 200)
        body = response.content.decode()
        self.assertIn("Sum a list", body)
        self.assertFalse(has_key(response.json(), "solution_code"))
        self.assertNotIn("return sum(numbers)", body)
        self.assertNotIn(HIDDEN_ANSWER, body)
