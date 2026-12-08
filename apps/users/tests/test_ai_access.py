"""AI features need the 3-day trial or a subscription (staff always pass)."""

from __future__ import annotations

from datetime import datetime, timedelta
from datetime import timezone as dt_timezone
from typing import Any

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.users.access import can_use_ai
from apps.users.models import User as UserModel

User = get_user_model()

NOW = datetime(2026, 12, 8, 12, 0, tzinfo=dt_timezone.utc)
OLD = NOW - timedelta(days=30)


class CanUseAITests(TestCase):
    def _user(self, joined: datetime, **extra: Any) -> UserModel:
        n = User.objects.count()
        user: UserModel = User.objects.create_user(
            username=f"u{n}", email=f"u{n}@example.com", password="x", **extra
        )
        user.date_joined = joined
        user.save(update_fields=["date_joined"])
        return user

    def test_new_account_is_in_trial(self) -> None:
        user = self._user(NOW - timedelta(days=2, hours=23))
        self.assertTrue(can_use_ai(user, now=NOW))

    def test_trial_ends_after_three_days(self) -> None:
        user = self._user(NOW - timedelta(days=3))
        self.assertFalse(can_use_ai(user, now=NOW))

    def test_future_subscription_passes(self) -> None:
        user = self._user(OLD, subscribed_until=NOW + timedelta(minutes=1))
        self.assertTrue(can_use_ai(user, now=NOW))

    def test_lapsed_subscription_fails(self) -> None:
        user = self._user(OLD, subscribed_until=NOW)
        self.assertFalse(can_use_ai(user, now=NOW))

    def test_staff_always_pass(self) -> None:
        user = self._user(OLD, is_staff=True)
        self.assertTrue(can_use_ai(user, now=NOW))


class CurrentUserReportsAITests(TestCase):
    def test_current_user_reports_can_use_ai(self) -> None:
        user = User.objects.create_user(username="newbie", email="newbie@example.com", password="x")
        client = APIClient()
        client.force_authenticate(user=user)

        response = client.get("/api/v1/auth/user/")
        self.assertEqual(response.status_code, 200)
        self.assertIs(response.data["user"]["can_use_ai"], True)

        user.date_joined = timezone.now() - timedelta(days=10)
        user.save(update_fields=["date_joined"])
        response = client.get("/api/v1/auth/user/")
        self.assertIs(response.data["user"]["can_use_ai"], False)
