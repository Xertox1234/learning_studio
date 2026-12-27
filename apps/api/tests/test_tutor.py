"""Asking the tutor robot about a lesson card."""

from __future__ import annotations

import json
import threading
import time
from datetime import timedelta
from decimal import Decimal
from io import StringIO
from types import SimpleNamespace
from typing import Any
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, TransactionTestCase, override_settings
from django.utils import timezone
from django.utils.crypto import salted_hmac
from openai import OpenAIError
from rest_framework import status
from rest_framework.test import APIClient
from wagtail.models import Locale, Page, PageViewRestriction

from apps.api.services import lesson_points, tutor
from apps.api.services.scripted_tutor import SCRIPTED_END
from apps.api.views import tutor as tutor_view
from apps.blog.models import (
    CoursePage,
    ExercisePage,
    LessonPage,
    SkillLevel,
    StepBasedExercisePage,
    WagtailLessonProgress,
)
from apps.learning.models import TutorExchange
from apps.learning.tests.concurrency_utils import db_thread

User = get_user_model()

URL = "/api/v1/tutor/"
WAITING = "Wait for the answer to your last question, then ask again."
SECRET_SOLUTION = "print('the hidden solution')"


def model_reply(say: str = "Try the loop variable.", **fields: Any) -> SimpleNamespace:
    """What the OpenRouter client returns, cut down to what the code reads."""
    content = json.dumps({"say": say, "emotion": "happy", "gesture": "point", **fields})
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=content))],
        model="anthropic/claude-haiku-5.5",
        usage=SimpleNamespace(cost=0.000161),
    )


@override_settings(OPENROUTER_API_KEY="test-key", TUTOR_DAILY_LIMIT=3)
class TutorTests(TestCase):

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        skill = SkillLevel.objects.create(name="Beginner", slug="beginner-tutor", order=1)
        owner = User.objects.create_user(
            username="author", email="author@example.com", password="testpass123"
        )
        self.course: CoursePage = root.add_child(
            instance=CoursePage(
                title="Course",
                slug="tutor-course",
                course_code="tutor",
                short_description="s",
                detailed_description="d",
                difficulty_level="beginner",
                estimated_duration=1,
                is_free=False,
                instructor=owner,
                skill_level=skill,
                live=True,
            )
        )
        self.lesson: LessonPage = self.course.add_child(
            instance=LessonPage(
                title="Loops",
                slug="loops",
                lesson_number=1,
                estimated_duration="5 minutes",
                intro="<p>All about <b>loops</b>.</p>",
                live=True,
                content=[
                    {"type": "heading", "value": "For loops", "id": "h1"},
                    {"type": "text", "value": "<p>A loop repeats.</p>", "id": "t1"},
                    {
                        "type": "quiz",
                        "value": {
                            "question": "Which keyword starts a loop?",
                            "options": ["for", "def"],
                            "correct_answer": 0,
                            "explanation": "<p>for</p>",
                        },
                        "id": "q1",
                    },
                    {"type": "text", "value": "<p>After the quiz.</p>", "id": "t2"},
                    {
                        "type": "code_example",
                        "value": {
                            "title": "Compare",
                            "language": "python",
                            "code": "if a < b and c > d:\n    print(a)",
                            "explanation": "<p>Two <b>comparisons</b>.</p>",
                        },
                        "id": "c1",
                    },
                    {
                        "type": "interactive_exercise",
                        "value": {
                            "title": "Write a loop",
                            "instructions": "<p>Print three numbers.</p>",
                            "starter_code": "# your code",
                            "solution": SECRET_SOLUTION,
                            "hints": [],
                        },
                        "id": "x1",
                    },
                ],
            )
        )
        self.learner = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        self.client = APIClient()
        self.client.force_authenticate(self.learner)
        patcher = patch.object(tutor, "complete", return_value=model_reply())
        self.complete = patcher.start()
        self.addCleanup(patcher.stop)

    def ask(self, **overrides: Any) -> Any:
        body = {"page_id": self.lesson.pk, "card_key": "q1", "message": "Help me"}
        return self.client.post(URL, {**body, **overrides}, format="json")

    def sent_messages(self) -> list[dict[str, str]]:
        messages: list[dict[str, str]] = self.complete.call_args.args[0]
        return messages

    def test_reply_is_returned_and_stored(self) -> None:
        response = self.ask()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.json(),
            {
                "say": "Try the loop variable.",
                "emotion": "happy",
                "gesture": "point",
                "remaining": 2,
                "card_points": 8,
                "mode": "ai",
            },
        )
        row = TutorExchange.objects.get()
        self.assertEqual(
            (row.user, row.page_id, row.card_key), (self.learner, self.lesson.pk, "q1")
        )
        self.assertEqual((row.question, row.reply), ("Help me", "Try the loop variable."))
        self.assertEqual(row.cost_usd, Decimal("0.000161"))

    def test_model_reads_the_card_from_the_page(self) -> None:
        self.ask()
        card = self.sent_messages()[1]["content"]
        self.assertIn("Which keyword starts a loop?", card)
        self.assertIn("Lesson: Loops", card)
        self.assertNotIn("After the quiz", card)

    def test_reading_card_runs_to_the_next_interactive_block(self) -> None:
        self.ask(card_key="h1")
        card = self.sent_messages()[1]["content"]
        self.assertIn("## For loops", card)
        self.assertIn("A loop repeats.", card)
        self.assertNotIn("Which keyword", card)

    def test_exercise_solution_never_reaches_the_model(self) -> None:
        for key in ("x1", "t2"):
            self.ask(card_key=key)
            sent = json.dumps(self.sent_messages())
            self.assertIn("Print three numbers.", sent)
            self.assertNotIn("hidden solution", sent)

    def test_code_keeps_its_angle_brackets_and_rich_text_loses_its_tags(self) -> None:
        self.ask(card_key="c1")
        card = self.sent_messages()[1]["content"]
        self.assertIn("if a < b and c > d:\n    print(a)", card)
        self.assertIn("Two comparisons.", card)

    def test_no_card_sends_the_lesson_intro(self) -> None:
        self.ask(card_key="")
        self.assertIn("All about loops.", self.sent_messages()[1]["content"])

    def test_learner_is_named_by_an_opaque_reference(self) -> None:
        self.ask()
        reference = self.complete.call_args.args[1]
        self.assertEqual(len(reference), 32)
        self.assertEqual(reference, tutor.learner_ref(self.learner.pk))
        self.assertNotIn("learner", reference)
        # Derived from SECRET_KEY under a salt of its own, like Django's other signatures.
        expected = salted_hmac(
            "apps.api.services.tutor.learner_ref", str(self.learner.pk), algorithm="sha256"
        ).hexdigest()[:32]
        self.assertEqual(reference, expected)

    @override_settings(OPENROUTER_API_KEY="k1")
    def test_one_client_serves_every_request_until_the_key_changes(self) -> None:
        first = tutor.client()
        self.assertIs(tutor.client(), first)
        self.assertEqual(first.api_key, "k1")
        self.assertEqual(first.timeout, tutor.TIMEOUT)
        self.assertLessEqual(tutor.TIMEOUT, 15)
        self.assertEqual(first.max_retries, 0)
        with self.settings(OPENROUTER_API_KEY="k2"):
            self.assertEqual(tutor.client().api_key, "k2")

    def test_earlier_questions_on_the_card_are_sent_as_history(self) -> None:
        self.ask(message="First question")
        self.ask(message="Second question")
        contents = [m["content"] for m in self.sent_messages()]
        self.assertIn("First question", contents)
        self.assertEqual(contents[-1], "Second question")

    def test_questions_on_another_card_are_not_sent(self) -> None:
        self.ask(card_key="h1", message="About the heading")
        self.ask(card_key="q1", message="About the quiz")
        self.assertNotIn("About the heading", json.dumps(self.sent_messages()))

    @override_settings(TUTOR_DAILY_LIMIT=100)
    def test_failed_and_flagged_exchanges_are_not_sent(self) -> None:
        for question, fields in (
            ("Failed one", {"status": TutorExchange.Status.FAILED, "reply": ""}),
            ("Waiting one", {"status": TutorExchange.Status.PENDING, "reply": ""}),
            (
                "Flagged one",
                {
                    "reply": "```lots of code```",
                    "flagged": True,
                    "status": TutorExchange.Status.ANSWERED,
                },
            ),
        ):
            TutorExchange.objects.create(
                user=self.learner,
                page=self.lesson,
                card_key="q1",
                question=question,
                emotion="neutral",
                **fields,
            )
        self.ask()
        sent = json.dumps(self.sent_messages())
        for question in ("Failed one", "Waiting one", "Flagged one"):
            self.assertNotIn(question, sent)

    def test_history_older_than_twelve_hours_is_not_sent(self) -> None:
        self.ask(message="Morning question")
        TutorExchange.objects.update(created_at=timezone.now() - timedelta(hours=12, minutes=1))
        self.ask(message="Evening question")
        self.assertNotIn("Morning question", json.dumps(self.sent_messages()))

    @override_settings(TUTOR_DAILY_LIMIT=100)
    def test_history_keeps_the_last_six_turns(self) -> None:
        for n in range(8):
            TutorExchange.objects.create(
                user=self.learner,
                page=self.lesson,
                card_key="q1",
                question=f"Question {n}",
                reply="r",
                emotion="neutral",
                status=TutorExchange.Status.ANSWERED,
            )
        self.ask(message="Now")
        learner_lines = [m["content"] for m in self.sent_messages()[3::2]]
        self.assertEqual(learner_lines, [f"Question {n}" for n in range(2, 8)] + ["Now"])

    def test_another_learners_questions_are_not_sent(self) -> None:
        other = User.objects.create_user(username="other", email="o@example.com", password="x")
        TutorExchange.objects.create(
            user=other,
            page=self.lesson,
            question="Private",
            reply="r",
            emotion="neutral",
            status=TutorExchange.Status.ANSWERED,
        )
        self.ask()
        self.assertNotIn("Private", json.dumps(self.sent_messages()))

    def test_unknown_emotion_and_gesture_fall_back(self) -> None:
        self.complete.return_value = model_reply(emotion="furious", gesture="backflip")
        body = self.ask().json()
        self.assertEqual((body["emotion"], body["gesture"]), ("neutral", ""))

    def test_long_reply_is_cut(self) -> None:
        self.complete.return_value = model_reply(say="x" * 900)
        self.assertEqual(self.ask().json()["say"], "x" * tutor.MAX_SAY)
        self.assertFalse(TutorExchange.objects.get().flagged)

    @override_settings(TUTOR_DAILY_LIMIT=100)
    def test_a_reply_with_too_much_code_is_withheld(self) -> None:
        code = "\n".join(f"line{i} = {i}" for i in range(tutor.MAX_CODE_LINES + 1))
        for label, say in (
            ("named language", f"```python\n{code}\n```"),
            ("no language", f"```\n{code}\n```"),
            ("never closed", f"```python\n{code}"),
            ("past the cut", "x" * tutor.MAX_SAY + f"```python\n{code}\n```"),
        ):
            with self.subTest(label):
                TutorExchange.objects.all().delete()
                self.complete.return_value = model_reply(say=say)
                response = self.ask()
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(
                    response.json(),
                    {
                        "say": tutor.WITHHELD_SAY,
                        "emotion": "neutral",
                        "gesture": "",
                        "remaining": 99,
                        "card_points": 8,
                        "mode": "ai",
                    },
                )
                # Staff can still read what the model said.
                row = TutorExchange.objects.get()
                self.assertTrue(row.flagged)
                self.assertEqual(row.reply, say[: tutor.MAX_SAY])

    def test_a_reply_with_a_little_code_is_delivered(self) -> None:
        code = "\n".join(f"line{i} = {i}" for i in range(tutor.MAX_CODE_LINES))
        for say in (f"```python\n{code}\n```", f"```\n{code}\n```"):
            with self.subTest(say=say):
                self.complete.return_value = model_reply(say=say)
                self.assertEqual(self.ask().json()["say"], say)

    def waiting_rows(self, count: int) -> None:
        for _ in range(count):
            TutorExchange.objects.create(user=self.learner, page=self.lesson, question="q")

    @override_settings(TUTOR_DAILY_LIMIT=100)
    def test_too_many_questions_waiting_is_a_429_that_spends_nothing(self) -> None:
        self.waiting_rows(tutor_view.MAX_WAITING)
        response = self.ask()
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(response.json(), {"error": WAITING})
        self.complete.assert_not_called()
        self.assertEqual(TutorExchange.objects.count(), tutor_view.MAX_WAITING)

    @override_settings(TUTOR_DAILY_LIMIT=100)
    def test_questions_left_by_a_dead_request_hold_no_place(self) -> None:
        self.waiting_rows(tutor_view.MAX_WAITING)
        TutorExchange.objects.update(
            created_at=timezone.now() - timedelta(seconds=tutor.TIMEOUT + 11)
        )
        self.assertEqual(self.ask().status_code, status.HTTP_200_OK)

    @override_settings(TUTOR_DAILY_LIMIT=100)
    def test_another_learners_waiting_questions_hold_no_place_of_mine(self) -> None:
        self.waiting_rows(tutor_view.MAX_WAITING)
        other = User.objects.create_user(username="other3", email="o3@example.com", password="x")
        self.client.force_authenticate(other)
        self.assertEqual(self.ask().status_code, status.HTTP_200_OK)

    @override_settings(TUTOR_DAILY_LIMIT=100)
    def test_scripted_hints_are_given_while_questions_wait(self) -> None:
        self.waiting_rows(tutor_view.MAX_WAITING)
        self.lapse()
        self.assertEqual(self.ask().json()["mode"], "scripted")

    def test_reply_that_is_not_json_is_a_503_kept_as_failed_with_its_cost(self) -> None:
        self.complete.return_value = SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content="plain words"))],
            model="anthropic/claude-haiku-5.5",
            usage=SimpleNamespace(cost=0.0002),
        )
        self.assertEqual(self.ask().status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        row = TutorExchange.objects.get()
        self.assertEqual(row.status, TutorExchange.Status.FAILED)
        self.assertEqual((row.question, row.reply), ("Help me", ""))
        self.assertEqual(row.cost_usd, Decimal("0.000200"))

    def test_reply_cut_off_at_max_tokens_is_a_503(self) -> None:
        self.complete.return_value = SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content='{"say": "Try the'))],
            model="m",
            usage=SimpleNamespace(cost=0.0001),
        )
        self.assertEqual(self.ask().status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertEqual(TutorExchange.objects.get().status, TutorExchange.Status.FAILED)

    def test_failed_attempts_count_toward_the_daily_limit_and_say_so(self) -> None:
        self.complete.side_effect = OpenAIError("down")
        left = [self.ask().json()["remaining"] for _ in range(3)]
        self.assertEqual(left, [2, 1, 0])
        self.complete.side_effect = None
        response = self.ask()
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(response.json()["remaining"], 0)
        self.assertEqual(self.complete.call_count, 3)

    def test_an_unexpected_error_does_not_leave_the_question_waiting(self) -> None:
        self.complete.side_effect = RuntimeError("bug")
        with self.assertRaises(RuntimeError):
            self.ask()
        self.assertEqual(TutorExchange.objects.get().status, TutorExchange.Status.FAILED)

    def test_a_new_row_waits_for_the_model_until_told_otherwise(self) -> None:
        row = TutorExchange.objects.create(user=self.learner, page=self.lesson, question="q")
        self.assertEqual(row.status, TutorExchange.Status.PENDING)

    def test_the_message_is_counted_before_the_model_is_called(self) -> None:
        # Two requests at once each see the other's row, so neither can pass the limit.
        def while_waiting(*args: Any) -> SimpleNamespace:
            row = TutorExchange.objects.get()
            self.assertEqual(row.status, TutorExchange.Status.PENDING)
            return model_reply()

        self.complete.side_effect = while_waiting
        self.assertEqual(self.ask().status_code, status.HTTP_200_OK)
        self.assertEqual(TutorExchange.objects.get().status, TutorExchange.Status.ANSWERED)

    def test_a_question_still_waiting_counts_toward_the_limit(self) -> None:
        for _ in range(3):
            TutorExchange.objects.create(
                user=self.learner,
                page=self.lesson,
                question="q",
                emotion="neutral",
                status=TutorExchange.Status.PENDING,
            )
        self.assertEqual(self.ask().status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.complete.assert_not_called()

    def test_provider_failure_is_a_503(self) -> None:
        self.complete.side_effect = OpenAIError("down")
        response = self.ask()
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertNotIn("down", json.dumps(response.json()))

    @override_settings(OPENROUTER_API_KEY="")
    def test_no_key_is_a_503_without_a_call(self) -> None:
        self.assertEqual(self.ask().status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.complete.assert_not_called()
        self.assertFalse(TutorExchange.objects.exists())

    @override_settings(TUTOR_MODELS=[])
    def test_no_models_is_a_503_without_a_call(self) -> None:
        self.assertEqual(self.ask().status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.complete.assert_not_called()
        self.assertFalse(TutorExchange.objects.exists())

    @override_settings(TUTOR_DAILY_LIMIT=100)
    def test_more_than_twelve_questions_a_minute_is_a_429(self) -> None:
        # One fixed moment, so the requests cannot straddle two rate-limit windows.
        frozen = patch("django_ratelimit.core.time.time", return_value=1_800_000_000.0)
        frozen.start()
        self.addCleanup(frozen.stop)
        for _ in range(12):
            self.assertEqual(self.ask().status_code, status.HTTP_200_OK)
        self.assertEqual(self.ask().status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(self.complete.call_count, 12)

    def test_reply_without_a_cost_is_logged(self) -> None:
        self.complete.return_value = SimpleNamespace(
            choices=model_reply().choices, model="m", usage=SimpleNamespace()
        )
        with self.assertLogs("apps.api.services.tutor", level="WARNING") as logs:
            self.assertEqual(self.ask().status_code, status.HTTP_200_OK)
        self.assertIn("no cost", "\n".join(logs.output))
        self.assertEqual(TutorExchange.objects.get().cost_usd, Decimal(0))

    def test_daily_limit(self) -> None:
        for _ in range(3):
            self.assertEqual(self.ask().status_code, status.HTTP_200_OK)
        response = self.ask()
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(self.complete.call_count, 3)

    def test_yesterdays_messages_do_not_count(self) -> None:
        for _ in range(3):
            self.ask()
        TutorExchange.objects.update(created_at=timezone.now() - timedelta(days=1, minutes=1))
        self.assertEqual(self.ask().status_code, status.HTTP_200_OK)

    def test_unknown_card_is_a_400(self) -> None:
        self.assertEqual(self.ask(card_key="nope").status_code, status.HTTP_400_BAD_REQUEST)
        self.complete.assert_not_called()
        self.assertFalse(TutorExchange.objects.exists())

    def test_message_is_required_and_bounded(self) -> None:
        self.assertEqual(self.ask(message="").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.ask(message="x" * 1001).status_code, status.HTTP_400_BAD_REQUEST)
        self.complete.assert_not_called()

    def test_visitor_is_refused(self) -> None:
        self.client.force_authenticate(None)
        self.assertIn(self.ask().status_code, (401, 403))
        self.complete.assert_not_called()

    # Exercise pages: one-question exercises use card key "", step exercises "step-<n>".

    def exercise(self) -> ExercisePage:
        page: ExercisePage = self.course.add_child(
            instance=ExercisePage(
                title="Loop over a list",
                slug="loop-list",
                description="<p>Fill in the <b>loop</b>.</p>",
                template_code="for {{BLANK_1}} in x:\n    print(item)",
                solutions={"1": "item"},
                solution_code=SECRET_SOLUTION,
                live=True,
            )
        )
        return page

    def step_exercise(self) -> StepBasedExercisePage:
        def step(number: int, title: str) -> dict[str, Any]:
            return {
                "type": "exercise_step",
                "value": {
                    "step_number": number,
                    "title": title,
                    "description": f"<p>{title} text</p>",
                    "exercise_type": "fill_blank",
                    "template": f"x = {{{{BLANK_1}}}}  # {title}",
                    "solutions": '{"1": "1"}',
                    "points": 10,
                },
            }

        page: StepBasedExercisePage = self.course.add_child(
            instance=StepBasedExercisePage(
                title="Two steps",
                slug="two-steps",
                live=True,
                # Stored out of order: step_number decides, as the page shows them.
                exercise_steps=[step(2, "Second step"), step(1, "First step")],
            )
        )
        return page

    def test_exercise_page_is_answered(self) -> None:
        page = self.exercise()
        response = self.ask(page_id=page.pk, card_key="")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNone(response.json()["card_points"])
        sent = json.dumps(self.sent_messages())
        self.assertIn("for {{BLANK_1}}", sent)
        self.assertIn("Exercise: Loop over a list", sent)
        self.assertNotIn("hidden solution", sent)
        self.assertEqual(TutorExchange.objects.get().page_id, page.pk)

    def test_step_key_follows_step_number_order(self) -> None:
        page = self.step_exercise()
        self.assertEqual(self.ask(page_id=page.pk, card_key="step-0").status_code, 200)
        card = self.sent_messages()[1]["content"]
        self.assertIn("Step 1: First step", card)
        self.assertNotIn("Second step", card)
        self.assertEqual(self.ask(page_id=page.pk, card_key="step-1").status_code, 200)
        self.assertIn("Step 2: Second step", self.sent_messages()[1]["content"])

    def test_step_without_a_hint_sends_no_none(self) -> None:
        page = self.step_exercise()
        self.assertEqual(self.ask(page_id=page.pk, card_key="step-0").status_code, 200)
        card = self.sent_messages()[1]["content"]
        self.assertNotIn("None", card)

    def test_bad_step_keys_are_400(self) -> None:
        steps = self.step_exercise()
        single = self.exercise()
        for page_id, key in (
            (steps.pk, "step-2"),
            (steps.pk, "step-x"),
            (steps.pk, "step--1"),
            (steps.pk, ""),
            (single.pk, "step-0"),
        ):
            with self.subTest(key=key):
                response = self.ask(page_id=page_id, card_key=key)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.complete.assert_not_called()
        self.assertFalse(TutorExchange.objects.exists())

    # Scripted mode: free courses, and learners past the trial without a subscription.

    def lapse(self) -> None:
        self.learner.date_joined = timezone.now() - timedelta(days=10)
        self.learner.save(update_fields=["date_joined"])

    def hinted_lesson(self) -> LessonPage:
        page: LessonPage = self.course.add_child(
            instance=LessonPage(
                title="Hinted",
                slug="hinted",
                lesson_number=2,
                estimated_duration="5 minutes",
                intro="<p>i</p>",
                live=True,
                content=[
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
                    }
                ],
            )
        )
        return page

    def test_lapsed_user_gets_scripted_hint(self) -> None:
        self.lapse()
        page = self.hinted_lesson()
        with patch.object(tutor, "answer") as answer:
            first = self.ask(page_id=page.pk, card_key="x1")
            second = self.ask(page_id=page.pk, card_key="x1")
        answer.assert_not_called()
        self.complete.assert_not_called()
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(first.json()["say"], "One")
        self.assertEqual(first.json()["mode"], "scripted")
        self.assertEqual(first.json()["emotion"], "happy")
        self.assertEqual(first.json()["gesture"], "point")
        self.assertEqual(first.json()["remaining"], 2)
        # After the last hint the panel closes the card itself, so it hears how many are left.
        self.assertIs(first.json()["hint"], True)
        self.assertEqual(first.json()["hints_left"], 1)
        self.assertEqual(second.json()["say"], "Two")
        self.assertEqual(second.json()["hints_left"], 0)
        rows = TutorExchange.objects.all()
        self.assertEqual(rows.count(), 2)
        for row in rows:
            self.assertTrue(row.scripted)
            self.assertEqual(row.status, TutorExchange.Status.ANSWERED)
            self.assertEqual(row.cost_usd, Decimal(0))

    def test_lapsed_user_on_exercise_pages_gets_scripted_without_the_model(self) -> None:
        self.lapse()
        for label, page, key in (
            ("exercise", self.exercise(), ""),
            ("step exercise", self.step_exercise(), "step-0"),
        ):
            with self.subTest(label):
                self.complete.reset_mock()
                with patch.object(tutor, "answer") as answer:
                    response = self.ask(page_id=page.pk, card_key=key)
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(response.json()["mode"], "scripted")
                answer.assert_not_called()
                self.complete.assert_not_called()

    def test_scripted_closing_line_is_neutral(self) -> None:
        self.lapse()
        response = self.ask()
        self.assertEqual(response.json()["say"], SCRIPTED_END)
        self.assertEqual(response.json()["emotion"], "neutral")
        self.assertEqual(response.json()["gesture"], "none")
        self.assertIs(response.json()["hint"], False)
        self.assertEqual(response.json()["hints_left"], 0)

    def test_scripted_costs_no_points(self) -> None:
        self.lapse()
        response = self.ask()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNone(response.json()["card_points"])
        self.assertEqual(lesson_points.questions_by_card(self.learner, self.lesson), {})

    def test_free_course_scripted_without_openrouter(self) -> None:
        self.course.is_free = True
        self.course.save()
        page = self.hinted_lesson()
        with (
            override_settings(TUTOR_DAILY_LIMIT=5),
            patch.object(tutor, "is_set_up", return_value=False),
        ):
            replies = [self.ask(page_id=page.pk, card_key="x1") for _ in range(3)]
        self.assertEqual([r.status_code for r in replies], [200, 200, 200])
        self.assertEqual({r.json()["mode"] for r in replies}, {"scripted"})
        # The same closing line as on a paid course.
        self.assertEqual(replies[2].json()["say"], SCRIPTED_END)

    def test_scripted_counts_toward_daily_limit(self) -> None:
        self.lapse()
        with override_settings(TUTOR_DAILY_LIMIT=1):
            self.assertEqual(self.ask().status_code, status.HTTP_200_OK)
            response = self.ask()
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_unknown_card_is_400_when_scripted(self) -> None:
        self.lapse()
        self.assertEqual(self.ask(card_key="nope").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(TutorExchange.objects.exists())

    def test_hint_position_restarts_after_12_hours(self) -> None:
        self.lapse()
        page = self.hinted_lesson()
        self.assertEqual(self.ask(page_id=page.pk, card_key="x1").json()["say"], "One")
        TutorExchange.objects.update(created_at=timezone.now() - timedelta(hours=13))
        self.assertEqual(self.ask(page_id=page.pk, card_key="x1").json()["say"], "One")

    def test_ai_history_skips_scripted_rows(self) -> None:
        self.lapse()
        self.ask()
        self.assertEqual(TutorExchange.objects.filter(scripted=True).count(), 1)
        self.learner.subscribed_until = timezone.now() + timedelta(days=30)
        self.learner.save(update_fields=["subscribed_until"])
        with patch.object(tutor, "answer", wraps=tutor.answer) as answer:
            response = self.ask()
        self.assertEqual(response.json()["mode"], "ai")
        self.assertEqual(answer.call_args.args[2], [])

    def test_subscribed_user_past_the_trial_is_answered(self) -> None:
        self.learner.date_joined = timezone.now() - timedelta(days=10)
        self.learner.subscribed_until = timezone.now() + timedelta(days=30)
        self.learner.save(update_fields=["date_joined", "subscribed_until"])
        self.assertEqual(self.ask().status_code, status.HTTP_200_OK)

    def test_draft_restricted_and_other_pages_are_404(self) -> None:
        draft: LessonPage = self.course.add_child(
            instance=LessonPage(
                title="Draft",
                slug="draft",
                lesson_number=2,
                estimated_duration="5 minutes",
                intro="<p>i</p>",
                live=False,
            )
        )
        self.assertEqual(self.ask(page_id=draft.pk, card_key="").status_code, 404)
        other = self.course.get_parent()  # no page the tutor answers on
        self.assertEqual(self.ask(page_id=other.pk, card_key="").status_code, 404)
        self.assertEqual(self.ask(page_id=999999, card_key="").status_code, 404)
        PageViewRestriction.objects.create(
            page=self.lesson, restriction_type=PageViewRestriction.LOGIN
        )
        self.assertEqual(self.ask().status_code, 404)
        self.complete.assert_not_called()

    # Points: a quiz or puzzle card is worth 10, less 2 for each tutor question, never below 4.

    def finish(self) -> Any:
        return self.client.post("/api/v1/learning/courses/tutor-course/lessons/loops/complete/")

    def progress(self) -> Any:
        return self.client.get("/api/v1/learning/courses/tutor-course/lessons/loops/progress/")

    def test_a_question_on_a_quiz_card_says_what_the_card_is_now_worth(self) -> None:
        self.assertEqual(self.ask().json()["card_points"], 8)
        self.assertEqual(self.ask().json()["card_points"], 6)

    def test_a_card_keeps_at_least_four_points(self) -> None:
        with override_settings(TUTOR_DAILY_LIMIT=10):
            worth = [self.ask().json()["card_points"] for _ in range(5)]
        self.assertEqual(worth, [8, 6, 4, 4, 4])

    def test_questions_on_reading_cards_are_free(self) -> None:
        for key in ("h1", "x1", ""):
            self.assertIsNone(self.ask(card_key=key).json()["card_points"])
        self.assertEqual(self.finish().json()["points"], {"earned": 10, "possible": 10})

    def test_finishing_the_lesson_fixes_the_points(self) -> None:
        self.ask()
        self.ask()
        self.assertIsNone(self.progress().json()["points"])
        self.assertEqual(self.finish().json()["points"], {"earned": 6, "possible": 10})
        self.assertEqual(self.progress().json()["points"], {"earned": 6, "possible": 10})

    def test_help_after_finishing_costs_nothing(self) -> None:
        self.finish()
        self.assertIsNone(self.ask().json()["card_points"])
        self.assertEqual(self.finish().json()["points"], {"earned": 10, "possible": 10})

    def test_help_on_a_lesson_finished_before_points_existed_is_free(self) -> None:
        WagtailLessonProgress.objects.create(user=self.learner, lesson=self.lesson)
        self.assertIsNone(self.ask().json()["card_points"])
        # Finishing it again writes the score; the free question must not count.
        self.assertEqual(self.finish().json()["points"], {"earned": 10, "possible": 10})

    def test_a_lesson_finished_before_points_existed_gets_full_marks(self) -> None:
        # Help from before that first finish was never announced as costing points.
        self.ask()
        WagtailLessonProgress.objects.create(user=self.learner, lesson=self.lesson)
        self.ask()
        self.assertEqual(self.finish().json()["points"], {"earned": 10, "possible": 10})

    def test_another_learners_questions_do_not_cost_me(self) -> None:
        other = User.objects.create_user(username="other2", email="o2@example.com", password="x")
        TutorExchange.objects.create(
            user=other, page=self.lesson, card_key="q1", question="q", reply="r", emotion="neutral"
        )
        self.assertEqual(self.finish().json()["points"], {"earned": 10, "possible": 10})

    def test_a_quiz_with_no_valid_answer_is_worth_nothing(self) -> None:
        for block in self.lesson.content:
            if block.block_type == "quiz":
                block.value["correct_answer"] = 7
        self.lesson.save()
        self.assertEqual(self.finish().json()["points"], {"earned": 0, "possible": 0})

    def test_a_question_still_waiting_when_the_lesson_is_finished_costs_points(self) -> None:
        finished: list[Any] = []

        def finish_while_waiting(*args: Any) -> SimpleNamespace:
            finished.append(self.finish().json()["points"])
            return model_reply()

        self.complete.side_effect = finish_while_waiting
        self.assertEqual(self.ask().status_code, status.HTTP_200_OK)
        self.assertEqual(finished, [{"earned": 8, "possible": 10}])

    def test_a_failed_question_costs_no_points(self) -> None:
        self.complete.side_effect = OpenAIError("down")
        self.assertEqual(self.ask().status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.complete.side_effect = None
        self.assertEqual(self.ask().json()["card_points"], 8)
        self.assertEqual(self.finish().json()["points"], {"earned": 8, "possible": 10})

    @override_settings(TUTOR_DAILY_LIMIT=100)
    def test_every_kind_of_puzzle_is_scored_and_the_cards_add_up(self) -> None:
        puzzles = {
            "f1": (
                "fill_blank_code",
                {"template": "print({{BLANK_1}})", "solutions": '{"1": "3"}'},
            ),
            "m1": (
                "multiple_choice_code",
                {
                    "template": "print({{CHOICE_1}})",
                    "solutions": '{"1": "3"}',
                    "choices": '{"1": ["3", "4"]}',
                },
            ),
            "b1": (
                "tap_build_code",
                {"template": "print({{SLOT_1}})", "solutions": '{"1": ["3"]}'},
            ),
        }
        stream = list(self.lesson.content.raw_data)
        stream += [
            {"type": kind, "value": value, "id": key} for key, (kind, value) in puzzles.items()
        ]
        self.lesson.content = stream
        self.lesson.save()
        for key, times in (("q1", 1), ("f1", 2), ("m1", 4), ("b1", 0)):
            for _ in range(times):
                self.assertEqual(self.ask(card_key=key).status_code, status.HTTP_200_OK)
        # quiz 8, fill-in 6, multiple choice 4 (its floor), tap-to-build 10
        self.assertEqual(self.finish().json()["points"], {"earned": 28, "possible": 40})

    def test_progress_says_what_each_card_is_worth_until_the_lesson_is_finished(self) -> None:
        self.ask()
        self.ask()
        self.ask(card_key="h1")
        self.assertEqual(self.progress().json()["card_points"], {"q1": 6})
        self.finish()
        self.assertEqual(self.progress().json()["card_points"], {})

    def test_finishing_writes_the_record_and_the_score_together(self) -> None:
        from apps.api.services import lesson_points

        with patch.object(lesson_points, "settle", side_effect=RuntimeError("bug")):
            with self.assertRaises(RuntimeError):
                self.finish()
        self.assertFalse(WagtailLessonProgress.objects.filter(user=self.learner).exists())

    def test_prune_deletes_old_rows_nothing_needs(self) -> None:
        self.ask(card_key="h1", message="old reading")
        self.complete.side_effect = OpenAIError("down")
        self.ask(message="old failure")
        self.complete.side_effect = None
        TutorExchange.objects.update(created_at=timezone.now() - timedelta(days=91))
        self.ask(card_key="h1", message="new")
        call_command("prune_tutor_chats", stdout=StringIO())
        self.assertEqual([row.question for row in TutorExchange.objects.all()], ["new"])

    def test_prune_keeps_what_help_cost_on_an_unfinished_lesson_but_not_the_words(self) -> None:
        self.ask(message="old question")
        TutorExchange.objects.update(created_at=timezone.now() - timedelta(days=91))
        call_command("prune_tutor_chats", stdout=StringIO())
        row = TutorExchange.objects.get()
        self.assertEqual((row.question, row.reply), ("", ""))
        # A question asked months later still finds the earlier one counted.
        self.assertEqual(self.ask().json()["card_points"], 6)
        self.assertEqual(self.finish().json()["points"], {"earned": 6, "possible": 10})

    def test_help_kept_without_its_words_is_not_sent_as_history(self) -> None:
        self.ask(message="Earlier question")
        TutorExchange.objects.update(created_at=timezone.now() - timedelta(days=91))
        call_command("prune_tutor_chats", stdout=StringIO())
        self.ask(message="Now")
        learner_lines = [m["content"] for m in self.sent_messages()[3::2]]
        self.assertEqual(learner_lines, ["Now"])

    def test_prune_twice_changes_nothing_more(self) -> None:
        self.ask(message="old question")
        self.ask(card_key="h1", message="old reading")
        TutorExchange.objects.update(created_at=timezone.now() - timedelta(days=91))
        call_command("prune_tutor_chats", stdout=StringIO())
        rows = list(TutorExchange.objects.values())
        out = StringIO()
        call_command("prune_tutor_chats", stdout=out)
        self.assertEqual(list(TutorExchange.objects.values()), rows)
        self.assertIn("Deleted 0 tutor chat rows", out.getvalue())
        self.assertIn("emptied 0 kept", out.getvalue())

    def test_prune_refuses_fewer_than_thirty_days(self) -> None:
        self.ask(card_key="h1", message="recent")
        TutorExchange.objects.update(created_at=timezone.now() - timedelta(days=29))
        for days in ("-365", "0", "9", "29"):
            with self.subTest(days=days):
                with self.assertRaisesMessage(CommandError, "--days must be at least 30"):
                    call_command("prune_tutor_chats", f"--days={days}", stdout=StringIO())
        call_command("prune_tutor_chats", "--days=30", stdout=StringIO())
        self.assertEqual(TutorExchange.objects.get().question, "recent")

    def test_prune_dry_run_reports_and_changes_nothing(self) -> None:
        self.ask(message="old question")
        self.ask(card_key="h1", message="old reading")
        TutorExchange.objects.update(created_at=timezone.now() - timedelta(days=91))
        rows = list(TutorExchange.objects.values())
        out = StringIO()
        call_command("prune_tutor_chats", "--dry-run", stdout=out)
        self.assertEqual(list(TutorExchange.objects.values()), rows)
        self.assertIn("Would delete 1 tutor chat rows", out.getvalue())
        self.assertIn("would empty 1 kept", out.getvalue())

    def test_prune_deletes_old_help_on_a_finished_lesson(self) -> None:
        self.ask(message="old question")
        self.finish()
        TutorExchange.objects.update(created_at=timezone.now() - timedelta(days=91))
        call_command("prune_tutor_chats", stdout=StringIO())
        self.assertFalse(TutorExchange.objects.exists())


@override_settings(OPENROUTER_API_KEY="test-key", TUTOR_DAILY_LIMIT=100)
class ConcurrencyTests(TransactionTestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        # An earlier TransactionTestCase's flush removes the rows Wagtail's migrations made.
        Locale.objects.get_or_create(language_code="en")
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        self.exercise: ExercisePage = root.add_child(
            instance=ExercisePage(
                title="Race",
                slug="race",
                description="<p>d</p>",
                template_code="print({{BLANK_1}})",
                solutions={"1": "3"},
                solution_code=SECRET_SOLUTION,
                live=True,
            )
        )
        self.learner = User.objects.create_user(
            username="racer", email="racer@example.com", password="testpass123"
        )

    def test_parallel_questions_cannot_all_reach_the_model(self) -> None:
        """Four questions at once: the cap's worth reach the model, the rest are refused.

        The count is slowed so that, without the lock on the learner's row, all
        four would read it before any row exists. The model answers only once
        the refusals are in, so the first rows are still pending by then.
        """
        asked = 4
        refused = asked - tutor_view.MAX_WAITING
        replies: list[tuple[int, Any]] = []
        refusals_in = threading.Event()

        def answer_late(*args: Any) -> SimpleNamespace:
            refusals_in.wait(timeout=10)
            return model_reply()

        real_waiting = tutor_view._waiting

        def slow_waiting(user: Any) -> int:
            count = real_waiting(user)
            time.sleep(0.2)
            return count

        @db_thread
        def post() -> None:
            client = APIClient()
            client.force_authenticate(self.learner)
            body = {"page_id": self.exercise.pk, "card_key": "", "message": "hi"}
            response = client.post(URL, body, format="json")
            replies.append((response.status_code, response.json().get("error")))
            if len(replies) >= refused:
                refusals_in.set()

        with (
            patch.object(tutor, "complete", side_effect=answer_late) as complete,
            patch.object(tutor_view, "_waiting", slow_waiting),
        ):
            threads = [threading.Thread(target=post) for _ in range(asked)]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join()
        self.assertEqual(
            sorted(replies, key=lambda reply: reply[0]),
            [(200, None)] * tutor_view.MAX_WAITING + [(429, WAITING)] * refused,
        )
        self.assertEqual(complete.call_count, tutor_view.MAX_WAITING)
        self.assertEqual(TutorExchange.objects.count(), tutor_view.MAX_WAITING)
