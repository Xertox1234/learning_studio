"""Recording that a learner asked for a hint on a puzzle."""

from __future__ import annotations

from typing import Any

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient
from wagtail.models import Page, PageViewRestriction

from apps.api.tests.test_code_execution_endpoints import frozen_ratelimit_clock
from apps.blog.models import CoursePage, ExercisePage, LessonPage, SkillLevel
from apps.learning.models import PuzzleHintUse

User = get_user_model()

URL = "/api/v1/puzzle-hints/"


class PuzzleHintTests(TestCase):

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        skill = SkillLevel.objects.create(name="Beginner", slug="beginner-hints", order=1)
        owner = User.objects.create_user(
            username="author", email="author@example.com", password="testpass123"
        )
        self.course: CoursePage = root.add_child(
            instance=CoursePage(
                title="Course",
                slug="hint-course",
                course_code="hint",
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

        def lesson(slug: str, live: bool = True) -> LessonPage:
            page: LessonPage = self.course.add_child(
                instance=LessonPage(
                    title=f"Lesson {slug}",
                    slug=slug,
                    lesson_number=1,
                    estimated_duration="5 minutes",
                    intro="<p>Intro</p>",
                    live=live,
                )
            )
            return page

        self.lesson = lesson("lists")
        self.draft = lesson("draft", live=False)
        self.exercise: ExercisePage = root.add_child(
            instance=ExercisePage(
                title="Fill a list",
                slug="fill-a-list",
                description="Fill the gap.",
                exercise_type="fill_blank",
                template_code="x = {{BLANK_1}}",
                solutions={"1": "3"},
                live=True,
            )
        )
        self.learner = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        self.client = APIClient()

    def post(self, body: dict[str, Any], signed_in: bool = True) -> Any:
        if signed_in:
            self.client.force_authenticate(self.learner)
        return self.client.post(URL, body, format="json")

    def test_records_a_hint(self) -> None:
        response = self.post({"page_id": self.lesson.id, "puzzle_key": "abc", "level": 2})
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.content, b"")
        row = PuzzleHintUse.objects.get()
        self.assertEqual(row.user, self.learner)
        self.assertEqual(row.page_id, self.lesson.id)
        self.assertEqual(row.puzzle_key, "abc")
        self.assertEqual(row.level, 2)

    def test_signed_out_is_refused(self) -> None:
        response = self.post({"page_id": self.lesson.id, "level": 1}, signed_in=False)
        self.assertIn(
            response.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN)
        )
        self.assertFalse(PuzzleHintUse.objects.exists())

    def test_bad_level_is_refused(self) -> None:
        for level in (0, 4, "2a", None):
            body: dict[str, Any] = {"page_id": self.lesson.id, "puzzle_key": "abc"}
            if level is not None:
                body["level"] = level
            with self.subTest(level=level):
                response = self.post(body)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(PuzzleHintUse.objects.exists())

    def test_long_puzzle_key_is_refused(self) -> None:
        response = self.post({"page_id": self.lesson.id, "puzzle_key": "k" * 65, "level": 1})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(PuzzleHintUse.objects.exists())

    def test_unknown_draft_or_other_page_type_is_404(self) -> None:
        for page_id in (999_999, self.draft.id, self.course.id):
            with self.subTest(page_id=page_id):
                response = self.post({"page_id": page_id, "puzzle_key": "", "level": 1})
                self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(PuzzleHintUse.objects.exists())

    def test_page_behind_a_view_restriction_is_404(self) -> None:
        # A password on the course hides its lessons too.
        PageViewRestriction.objects.create(
            page=self.course, restriction_type=PageViewRestriction.PASSWORD, password="secret"
        )
        response = self.post({"page_id": self.lesson.id, "puzzle_key": "abc", "level": 1})
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(PuzzleHintUse.objects.exists())

    def test_cookie_login_without_csrf_token_is_refused(self) -> None:
        client = APIClient(enforce_csrf_checks=True)
        login = client.post(
            "/api/v1/auth/login/",
            {"email": "learner@example.com", "password": "testpass123"},
            format="json",
        )
        self.assertEqual(login.status_code, status.HTTP_200_OK, login.content)
        body = {"page_id": self.lesson.id, "puzzle_key": "abc", "level": 1}
        refused = client.post(URL, body, format="json")
        self.assertEqual(refused.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(PuzzleHintUse.objects.exists())
        token = client.cookies[settings.CSRF_COOKIE_NAME].value
        accepted = client.post(URL, body, format="json", headers={"x-csrftoken": token})
        self.assertEqual(accepted.status_code, status.HTTP_201_CREATED)

    def test_exercise_page_is_accepted(self) -> None:
        response = self.post({"page_id": self.exercise.id, "puzzle_key": "", "level": 3})
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(PuzzleHintUse.objects.get().puzzle_key, "")

    @override_settings(RATELIMIT_ENABLE=True)
    def test_rate_limited(self) -> None:
        body = {"page_id": self.lesson.id, "puzzle_key": "abc", "level": 1}
        with frozen_ratelimit_clock():
            for _ in range(60):
                self.assertEqual(self.post(body).status_code, status.HTTP_201_CREATED)
            self.assertEqual(self.post(body).status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(PuzzleHintUse.objects.count(), 60)
