"""Tests for the saved theme on the learner's profile (GET /auth/user/, PATCH /auth/theme/)."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.users.models import UserProfile

User = get_user_model()

USER_URL = "/api/v1/auth/user/"
THEME_URL = "/api/v1/auth/theme/"


class ThemePreferenceTests(TestCase):
    def setUp(self) -> None:
        self.user = User.objects.create_user(
            username="themer", email="themer@example.com", password="testpass123"
        )
        self.other = User.objects.create_user(
            username="other", email="other@example.com", password="testpass123"
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def _profile_theme(self, user: Any) -> str:
        return UserProfile.objects.get(user=user).theme

    def test_current_user_reports_blank_theme_by_default(self) -> None:
        response = self.client.get(USER_URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["theme"], "")

    def test_current_user_without_profile_row(self) -> None:
        UserProfile.objects.filter(user=self.user).delete()
        response = self.client.get(USER_URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["theme"], "")

    def test_patch_sets_theme(self) -> None:
        response = self.client.patch(THEME_URL, {"theme": "graphite"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {"theme": "graphite"})
        self.assertEqual(self._profile_theme(self.user), "graphite")
        self.assertEqual(self.client.get(USER_URL).data["user"]["theme"], "graphite")

    def test_patch_creates_missing_profile(self) -> None:
        UserProfile.objects.filter(user=self.user).delete()
        response = self.client.patch(THEME_URL, {"theme": "midnight"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self._profile_theme(self.user), "midnight")

    def test_bad_theme_is_400(self) -> None:
        self.client.patch(THEME_URL, {"theme": "frost"}, format="json")
        bad_bodies: list[dict[str, Any]] = [
            {"theme": "blue"},
            {"theme": "dark"},
            {"theme": ""},
            {"theme": None},
            {},
            {"theme": "FROST"},
        ]
        for body in bad_bodies:
            with self.subTest(body=body):
                response = self.client.patch(THEME_URL, body, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertEqual(self._profile_theme(self.user), "frost")

    def test_signed_out_is_refused(self) -> None:
        anon = APIClient()
        response = anon.patch(THEME_URL, {"theme": "frost"}, format="json")
        self.assertIn(response.status_code, (401, 403))

    def test_cookie_login_without_csrf_is_refused(self) -> None:
        client = APIClient(enforce_csrf_checks=True)
        client.force_login(self.user)
        refused = client.patch(THEME_URL, {"theme": "frost"}, format="json")
        self.assertEqual(refused.status_code, 403)
        self.assertFalse(UserProfile.objects.filter(user=self.user, theme="frost").exists())

        token = client.get(USER_URL).cookies.get(settings.CSRF_COOKIE_NAME)
        if token is None:
            from django.middleware.csrf import _get_new_csrf_string

            csrf_value = _get_new_csrf_string()
            client.cookies[settings.CSRF_COOKIE_NAME] = csrf_value
        else:
            csrf_value = token.value
        allowed = client.patch(
            THEME_URL, {"theme": "frost"}, format="json", HTTP_X_CSRFTOKEN=csrf_value
        )
        self.assertEqual(allowed.status_code, 200)

    def test_only_own_profile_changes(self) -> None:
        self.client.patch(THEME_URL, {"theme": "midnight"}, format="json")
        self.assertEqual(self._profile_theme(self.other), "")


class ThemeInAuthResponsesTests(TestCase):
    """Login and register must carry the saved theme, or the client reads it as blank."""

    def test_login_carries_the_saved_theme(self) -> None:
        user = User.objects.create_user(
            username="loginer", email="loginer@example.com", password="testpass123"
        )
        profile, _ = UserProfile.objects.get_or_create(user=user)
        profile.theme = "graphite"
        profile.save()
        response = APIClient().post(
            "/api/v1/auth/login/",
            {"email": "loginer@example.com", "password": "testpass123"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["user"]["theme"], "graphite")

    def test_login_carries_can_use_ai_false_for_a_lapsed_account(self) -> None:
        user = User.objects.create_user(
            username="lapsed", email="lapsed@example.com", password="testpass123"
        )
        user.date_joined = timezone.now() - timedelta(days=10)
        user.save(update_fields=["date_joined"])
        response = APIClient().post(
            "/api/v1/auth/login/",
            {"email": "lapsed@example.com", "password": "testpass123"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertIs(response.data["user"]["can_use_ai"], False)

    def test_register_carries_a_blank_theme(self) -> None:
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
        self.assertEqual(response.data["user"]["theme"], "")
        # A fresh account starts unverified, so the free-trial AI access
        # waits for email verification (apps.users.access).
        self.assertIs(response.data["user"]["can_use_ai"], False)
