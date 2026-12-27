"""Saving how a learner's first try at a lesson card went."""

from __future__ import annotations

from typing import Any

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient
from wagtail.models import Page, PageViewRestriction

from apps.api.tests.test_code_execution_endpoints import frozen_ratelimit_clock
from apps.blog.models import CoursePage, LessonPage, SkillLevel
from apps.learning.models import FirstAnswer, PuzzleHintUse, TutorExchange

User = get_user_model()

URL = "/api/v1/learning/courses/first-course/lessons/{}/answers/"

CONTENT = [
    {"id": "read-1", "type": "text", "value": "<p>Lists hold items.</p>"},
    {
        "id": "quiz-1",
        "type": "quiz",
        "value": {
            "question": "Which one is a list?",
            "options": ["[1]", "(1)"],
            "correct_answer": 0,
            "skill": "lists",
        },
    },
    {
        "id": "puzzle-1",
        "type": "fill_blank_code",
        "value": {"title": "Fill", "template": "x = {{BLANK_1}}", "solutions": '{"1": "3"}'},
    },
]


class FirstAnswerTests(TestCase):

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        owner = User.objects.create_user(
            username="author", email="author@example.com", password="testpass123"
        )
        self.course: CoursePage = root.add_child(
            instance=CoursePage(
                title="Course",
                slug="first-course",
                course_code="first",
                short_description="s",
                detailed_description="d",
                difficulty_level="beginner",
                estimated_duration=1,
                is_free=True,
                instructor=owner,
                skill_level=SkillLevel.objects.create(name="Beginner", slug="first", order=1),
                live=True,
            )
        )
        self.lesson = self.add_lesson("lists")
        self.learner = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        self.client = APIClient()

    def add_lesson(self, slug: str, live: bool = True) -> LessonPage:
        page: LessonPage = self.course.add_child(
            instance=LessonPage(
                title=slug,
                slug=slug,
                lesson_number=1,
                estimated_duration="5 minutes",
                intro="<p>Intro</p>",
                content=CONTENT,
                live=live,
            )
        )
        return page

    def post(self, lesson: str = "lists", user: Any = None, **body: Any) -> Any:
        self.client.force_authenticate(user or self.learner)
        body = {"card_key": "quiz-1", "correct": True, **body}
        return self.client.post(URL.format(lesson), body, format="json")

    def test_saves_the_try_with_the_cards_own_skill(self) -> None:
        response = self.post(correct=False, skill="something-else")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.json(), {"saved": True})
        row = FirstAnswer.objects.get()
        self.assertEqual(
            (row.user, row.course, row.page_id), (self.learner, self.course, self.lesson.id)
        )
        self.assertEqual((row.card_key, row.skill), ("quiz-1", "lists"))
        self.assertEqual((row.correct, row.helped), (False, False))

    def test_a_card_without_a_skill_is_saved_too(self) -> None:
        self.assertEqual(self.post(card_key="puzzle-1").status_code, status.HTTP_201_CREATED)
        self.assertEqual(FirstAnswer.objects.get().skill, "")

    def test_a_later_try_changes_nothing(self) -> None:
        self.post(correct=False)
        response = self.post(correct=True)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {"saved": False})
        self.assertFalse(FirstAnswer.objects.get().correct)

    def test_each_learner_has_their_own_first_try(self) -> None:
        other = User.objects.create_user(username="other", email="o@example.com", password="x")
        self.post(correct=False)
        self.assertEqual(self.post(user=other).status_code, status.HTTP_201_CREATED)
        self.assertTrue(FirstAnswer.objects.get(user=other).correct)

    def test_help_is_marked_from_the_browser_or_the_servers_own_records(self) -> None:
        def exchange(state: str, scripted: bool = False, card_key: str = "quiz-1") -> None:
            TutorExchange.objects.create(
                user=self.learner,
                page=self.lesson,
                card_key=card_key,
                question="?",
                status=state,
                scripted=scripted,
            )

        def hint(user: Any) -> None:
            PuzzleHintUse.objects.create(user=user, page=self.lesson, puzzle_key="quiz-1", level=1)

        cases: list[tuple[str, Any, dict[str, Any], bool]] = [
            ("browser", lambda: None, {"hinted": True}, True),
            ("hint", lambda: hint(self.learner), {}, True),
            ("tutor", lambda: exchange("answered"), {}, True),
            ("scripted tutor", lambda: exchange("answered", scripted=True), {}, True),
            ("tutor still answering", lambda: exchange("pending"), {}, True),
            ("failed question", lambda: exchange("failed"), {}, False),
            ("another card", lambda: exchange("answered", card_key="puzzle-1"), {}, False),
            ("another learner", lambda: hint(self.course.instructor), {}, False),
        ]
        for name, arrange, body, helped in cases:
            with self.subTest(name):
                FirstAnswer.objects.all().delete()
                PuzzleHintUse.objects.all().delete()
                TutorExchange.objects.all().delete()
                arrange()
                self.post(**body)
                self.assertEqual(FirstAnswer.objects.get().helped, helped)

    def test_only_a_quiz_or_puzzle_of_a_lesson_open_to_all_is_accepted(self) -> None:
        self.add_lesson("draft", live=False)
        private = self.add_lesson("private")
        PageViewRestriction.objects.create(page=private, restriction_type="login")
        for body in (
            {"card_key": "read-1"},
            {"card_key": "nowhere"},
            {"lesson": "draft"},
            {"lesson": "private"},
            {"lesson": "missing"},
        ):
            with self.subTest(body):
                self.assertEqual(self.post(**body).status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(FirstAnswer.objects.exists())

    def test_a_bad_body_is_refused(self) -> None:
        for body in ({"correct": None}, {"correct": "maybe"}, {"card_key": ""}):
            with self.subTest(body):
                self.assertEqual(self.post(**body).status_code, status.HTTP_400_BAD_REQUEST)

    def test_signed_out_is_refused(self) -> None:
        response = self.client.post(
            URL.format("lists"), {"card_key": "quiz-1", "correct": True}, format="json"
        )
        self.assertIn(
            response.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN)
        )

    @override_settings(RATELIMIT_ENABLE=True)
    def test_rate_limited(self) -> None:
        with frozen_ratelimit_clock():
            for _ in range(60):
                self.post()
            self.assertEqual(self.post().status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_outlives_the_lesson_but_not_the_account(self) -> None:
        self.post()
        LessonPage.objects.get(pk=self.lesson.pk).delete()
        row = FirstAnswer.objects.get()
        self.assertEqual((row.page_id, row.course, row.skill), (None, self.course, "lists"))
        self.learner.delete()
        self.assertFalse(FirstAnswer.objects.exists())
