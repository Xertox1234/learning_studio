"""Tests for the remembered lesson tour (PATCH /auth/lesson-tour/) and its data migration."""

from __future__ import annotations

import importlib
from typing import Any

from django.contrib.auth import get_user_model
from django.db import connection
from django.db.migrations.loader import MigrationLoader
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from wagtail.models import Page

from apps.api.tests.test_course_chapters import make_course, make_lesson
from apps.blog.models import SkillLevel, WagtailLessonProgress
from apps.users.models import UserProfile

User = get_user_model()

USER_URL = "/api/v1/auth/user/"
TOUR_URL = "/api/v1/auth/lesson-tour/"
ALL_PARTS = ["opening", "question", "puzzle"]


class LessonTourTests(TestCase):
    def setUp(self) -> None:
        self.user = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        self.other = User.objects.create_user(
            username="other", email="other@example.com", password="testpass123"
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def _seen(self, user: Any) -> list[str]:
        seen: list[str] = UserProfile.objects.get(user=user).lesson_tour_seen
        return seen

    def test_current_user_reports_nothing_seen_by_default(self) -> None:
        response = self.client.get(USER_URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["lesson_tour_seen"], [])

    def test_current_user_without_profile_row(self) -> None:
        UserProfile.objects.filter(user=self.user).delete()
        response = self.client.get(USER_URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["lesson_tour_seen"], [])

    def test_patch_sets_replaces_and_clears(self) -> None:
        for seen in (["opening"], ["question", "puzzle"], []):
            with self.subTest(seen=seen):
                response = self.client.patch(TOUR_URL, {"seen": seen}, format="json")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.data, {"lesson_tour_seen": seen})
                self.assertEqual(self._seen(self.user), seen)
                user = self.client.get(USER_URL).data["user"]
                self.assertEqual(user["lesson_tour_seen"], seen)

    def test_patch_keeps_each_part_once_in_tour_order(self) -> None:
        response = self.client.patch(
            TOUR_URL,
            {"seen": ["puzzle", "opening", "puzzle", "question", "opening"]},
            format="json",
        )
        self.assertEqual(response.data, {"lesson_tour_seen": ALL_PARTS})
        self.assertEqual(self._seen(self.user), ALL_PARTS)

    def test_bad_body_is_400_and_changes_nothing(self) -> None:
        self.client.patch(TOUR_URL, {"seen": ["opening"]}, format="json")
        bad_bodies: list[Any] = [
            {},
            {"seen": None},
            {"seen": "opening"},
            {"seen": {"opening": True}},
            {"seen": ["opening", "nope"]},
            {"seen": [""]},
            {"seen": [1]},
            {"seen": [None]},
            {"seen": [["opening"]]},
            {"seen": [{"a": 1}]},
            ["opening"],
            "opening",
        ]
        for body in bad_bodies:
            with self.subTest(body=body):
                response = self.client.patch(TOUR_URL, body, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertEqual(self._seen(self.user), ["opening"])

    def test_form_body_is_400(self) -> None:
        response = self.client.patch(TOUR_URL, {"seen": "opening"}, format="multipart")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self._seen(self.user), [])

    def test_refused_patch_creates_no_profile(self) -> None:
        UserProfile.objects.filter(user=self.user).delete()
        response = self.client.patch(TOUR_URL, {"seen": [1]}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(UserProfile.objects.filter(user=self.user).exists())

    def test_patch_creates_missing_profile(self) -> None:
        UserProfile.objects.filter(user=self.user).delete()
        response = self.client.patch(TOUR_URL, {"seen": ["opening"]}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self._seen(self.user), ["opening"])

    def test_patch_writes_neither_theme_nor_tutor(self) -> None:
        UserProfile.objects.filter(user=self.user).update(theme="midnight", tutor="orb")
        with CaptureQueriesContext(connection) as queries:
            self.client.patch(TOUR_URL, {"seen": ["opening"]}, format="json")
        updates = [q["sql"] for q in queries if q["sql"].startswith("UPDATE")]
        self.assertEqual(len(updates), 1)
        self.assertNotIn('"theme"', updates[0])
        self.assertNotIn('"tutor"', updates[0])
        profile = UserProfile.objects.get(user=self.user)
        self.assertEqual((profile.theme, profile.tutor), ("midnight", "orb"))

    def test_only_own_profile_changes(self) -> None:
        self.client.patch(TOUR_URL, {"seen": ["opening"]}, format="json")
        self.assertEqual(self._seen(self.other), [])

    def test_signed_out_is_refused(self) -> None:
        response = APIClient().patch(TOUR_URL, {"seen": ["opening"]}, format="json")
        self.assertIn(response.status_code, (401, 403))

    def test_cookie_login_without_csrf_is_refused(self) -> None:
        client = APIClient(enforce_csrf_checks=True)
        client.force_login(self.user)
        refused = client.patch(TOUR_URL, {"seen": ["opening"]}, format="json")
        self.assertEqual(refused.status_code, 403)
        self.assertEqual(self._seen(self.user), [])

    def test_profile_route_cannot_write_it(self) -> None:
        profile = UserProfile.objects.get(user=self.user)
        response = self.client.patch(
            f"/api/v1/user-profiles/{profile.pk}/",
            {"lesson_tour_seen": {"x": 1}},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self._seen(self.user), [])


class LessonTourInAuthResponsesTests(TestCase):
    """Login and register carry the list, or the tour would repeat after sign-in."""

    def test_login_carries_what_was_seen(self) -> None:
        user = User.objects.create_user(
            username="loginer", email="loginer@example.com", password="testpass123"
        )
        UserProfile.objects.filter(user=user).update(lesson_tour_seen=["opening"])
        response = APIClient().post(
            "/api/v1/auth/login/",
            {"email": "loginer@example.com", "password": "testpass123"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["lesson_tour_seen"], ["opening"])

    def test_register_carries_an_empty_list(self) -> None:
        response = APIClient().post(
            "/api/v1/auth/register/",
            {
                "username": "newbie",
                "email": "newbie@example.com",
                "password": "Str0ng-pass-123!",
                "accepted_terms": True,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["user"]["lesson_tour_seen"], [])


class MarkLessonTourSeenMigrationTests(TestCase):
    """0017: whoever had finished a lesson before the tour shipped never sees it."""

    def setUp(self) -> None:
        owner = self._user("owner")
        course = make_course(
            Page.objects.get(depth=1),
            "tour-course",
            owner,
            SkillLevel.objects.create(name="Beginner", slug="beginner"),
        )
        self.lessons = [make_lesson(course, n) for n in (1, 2)]

    def _user(self, name: str) -> Any:
        return User.objects.create_user(
            username=name, email=f"{name}@example.com", password="testpass123"
        )

    def _run_migration(self) -> None:
        name = "0017_mark_lesson_tour_seen"
        migration = importlib.import_module(f"apps.users.migrations.{name}")
        # Historical models, as on a real deploy: no signals, methods or class attributes.
        apps = MigrationLoader(connection).project_state(("users", name)).apps
        migration.mark_lesson_tour_seen(apps, None)

    def test_learners_who_finished_a_lesson_are_marked(self) -> None:
        with_row = self._user("withrow")
        without_row = self._user("withoutrow")
        newcomer = self._user("newcomer")
        newcomer_without_row = self._user("newcomerwithoutrow")
        for learner in (with_row, without_row):
            for lesson in self.lessons:
                WagtailLessonProgress.objects.create(user=learner, lesson=lesson)
        UserProfile.objects.filter(user=with_row).update(theme="midnight")
        UserProfile.objects.filter(user__in=[without_row, newcomer_without_row]).delete()

        self._run_migration()

        kept = UserProfile.objects.get(user=with_row)
        self.assertEqual((kept.lesson_tour_seen, kept.theme), (ALL_PARTS, "midnight"))
        made = UserProfile.objects.get(user=without_row)
        self.assertEqual(made.lesson_tour_seen, ALL_PARTS)
        self.assertEqual(
            (made.theme, made.tutor, made.skill_level, made.profile_visibility),
            ("", "", "beginner", "public"),
        )
        self.assertEqual(UserProfile.objects.get(user=newcomer).lesson_tour_seen, [])
        self.assertFalse(UserProfile.objects.filter(user=newcomer_without_row).exists())
