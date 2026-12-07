"""Asking the tutor robot about a lesson card."""

from __future__ import annotations

import json
from datetime import timedelta
from decimal import Decimal
from io import StringIO
from types import SimpleNamespace
from typing import Any
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from openai import OpenAIError
from rest_framework import status
from rest_framework.test import APIClient
from wagtail.models import Page, PageViewRestriction

from apps.api.services import tutor
from apps.blog.models import CoursePage, LessonPage, SkillLevel, WagtailLessonProgress
from apps.learning.models import TutorExchange

User = get_user_model()

URL = "/api/v1/tutor/"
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
                is_free=True,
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

    def test_earlier_questions_on_the_lesson_are_sent_as_history(self) -> None:
        self.ask(message="First question")
        self.ask(message="Second question")
        contents = [m["content"] for m in self.sent_messages()]
        self.assertIn("First question", contents)
        self.assertEqual(contents[-1], "Second question")

    def test_another_learners_questions_are_not_sent(self) -> None:
        other = User.objects.create_user(username="other", email="o@example.com", password="x")
        TutorExchange.objects.create(
            user=other, page=self.lesson, question="Private", reply="r", emotion="neutral"
        )
        self.ask()
        self.assertNotIn("Private", json.dumps(self.sent_messages()))

    def test_unknown_emotion_and_gesture_fall_back(self) -> None:
        self.complete.return_value = model_reply(emotion="furious", gesture="backflip")
        body = self.ask().json()
        self.assertEqual((body["emotion"], body["gesture"]), ("neutral", ""))

    def test_long_reply_is_cut_and_long_code_is_flagged(self) -> None:
        code = "```python\n" + "\n".join(f"line{i} = {i}" for i in range(10)) + "\n```"
        self.complete.return_value = model_reply(say=code + "x" * 900)
        body = self.ask().json()
        self.assertEqual(len(body["say"]), tutor.MAX_SAY)
        self.assertTrue(TutorExchange.objects.get().flagged)

    def test_reply_that_is_not_json_is_a_503_and_is_not_stored(self) -> None:
        self.complete.return_value = SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content="plain words"))]
        )
        self.assertEqual(self.ask().status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertFalse(TutorExchange.objects.exists())

    def test_provider_failure_is_a_503(self) -> None:
        self.complete.side_effect = OpenAIError("down")
        response = self.ask()
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertNotIn("down", json.dumps(response.json()))

    @override_settings(OPENROUTER_API_KEY="")
    def test_no_key_is_a_503_without_a_call(self) -> None:
        self.assertEqual(self.ask().status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.complete.assert_not_called()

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

    def test_message_is_required_and_bounded(self) -> None:
        self.assertEqual(self.ask(message="").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.ask(message="x" * 1001).status_code, status.HTTP_400_BAD_REQUEST)
        self.complete.assert_not_called()

    def test_visitor_is_refused(self) -> None:
        self.client.force_authenticate(None)
        self.assertIn(self.ask().status_code, (401, 403))
        self.complete.assert_not_called()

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
        self.assertEqual(self.ask(page_id=self.course.pk, card_key="").status_code, 404)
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

    def test_prune_deletes_only_old_rows(self) -> None:
        self.ask(message="old")
        TutorExchange.objects.update(created_at=timezone.now() - timedelta(days=91))
        self.ask(message="new")
        call_command("prune_tutor_chats", stdout=StringIO())
        self.assertEqual([row.question for row in TutorExchange.objects.all()], ["new"])
