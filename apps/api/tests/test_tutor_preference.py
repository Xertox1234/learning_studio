"""Tests for the saved lesson tutor on the learner's profile (GET /auth/user/, PATCH /auth/tutor/)."""

from __future__ import annotations

from typing import Any

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.users.models import UserProfile

User = get_user_model()

USER_URL = "/api/v1/auth/user/"
TUTOR_URL = "/api/v1/auth/tutor/"


class TutorPreferenceTests(TestCase):
    def setUp(self) -> None:
        self.user = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        self.other = User.objects.create_user(
            username="other", email="other@example.com", password="testpass123"
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def _profile_tutor(self, user: Any) -> str:
        return UserProfile.objects.get(user=user).tutor

    def test_current_user_reports_blank_tutor_by_default(self) -> None:
        response = self.client.get(USER_URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["tutor"], "")

    def test_current_user_without_profile_row(self) -> None:
        UserProfile.objects.filter(user=self.user).delete()
        response = self.client.get(USER_URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["tutor"], "")

    def test_patch_sets_tutor(self) -> None:
        response = self.client.patch(TUTOR_URL, {"tutor": "orb"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"tutor": "orb"})
        self.assertEqual(self._profile_tutor(self.user), "orb")
        self.assertEqual(self.client.get(USER_URL).data["user"]["tutor"], "orb")

    def test_patch_accepts_every_tutor_the_app_draws(self) -> None:
        # frontend/src/components/tutor/characters.ts lists the same five.
        for tutor in ("robot", "floater", "orb", "shard", "joe"):
            with self.subTest(tutor=tutor):
                response = self.client.patch(TUTOR_URL, {"tutor": tutor}, format="json")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(self._profile_tutor(self.user), tutor)

    def test_patch_leaves_the_theme_alone(self) -> None:
        self.client.patch("/api/v1/auth/theme/", {"theme": "midnight"}, format="json")
        self.client.patch(TUTOR_URL, {"tutor": "floater"}, format="json")
        profile = UserProfile.objects.get(user=self.user)
        self.assertEqual((profile.theme, profile.tutor), ("midnight", "floater"))

    def test_patch_creates_missing_profile(self) -> None:
        UserProfile.objects.filter(user=self.user).delete()
        response = self.client.patch(TUTOR_URL, {"tutor": "floater"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self._profile_tutor(self.user), "floater")

    def test_bad_tutor_is_400(self) -> None:
        self.client.patch(TUTOR_URL, {"tutor": "robot"}, format="json")
        bad_bodies: list[dict[str, Any]] = [
            {"tutor": "dragon"},
            {"tutor": ""},
            {"tutor": None},
            {"tutor": ["orb"]},
            {},
            {"tutor": "ORB"},
        ]
        for body in bad_bodies:
            with self.subTest(body=body):
                response = self.client.patch(TUTOR_URL, body, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertEqual(self._profile_tutor(self.user), "robot")

    def test_signed_out_is_refused(self) -> None:
        anon = APIClient()
        response = anon.patch(TUTOR_URL, {"tutor": "orb"}, format="json")
        self.assertIn(response.status_code, (401, 403))

    def test_cookie_login_without_csrf_is_refused(self) -> None:
        client = APIClient(enforce_csrf_checks=True)
        client.force_login(self.user)
        refused = client.patch(TUTOR_URL, {"tutor": "orb"}, format="json")
        self.assertEqual(refused.status_code, 403)
        self.assertFalse(UserProfile.objects.filter(user=self.user, tutor="orb").exists())

    def test_only_own_profile_changes(self) -> None:
        self.client.patch(TUTOR_URL, {"tutor": "orb"}, format="json")
        self.assertEqual(self._profile_tutor(self.other), "")


class TutorInAuthResponsesTests(TestCase):
    """Login and register carry the saved tutor, or the lesson shows the default after sign-in."""

    def test_login_carries_the_saved_tutor(self) -> None:
        user = User.objects.create_user(
            username="loginer", email="loginer@example.com", password="testpass123"
        )
        profile, _ = UserProfile.objects.get_or_create(user=user)
        profile.tutor = "orb"
        profile.save()
        response = APIClient().post(
            "/api/v1/auth/login/",
            {"email": "loginer@example.com", "password": "testpass123"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["tutor"], "orb")

    def test_register_carries_a_blank_tutor(self) -> None:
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
        self.assertEqual(response.data["user"]["tutor"], "")
