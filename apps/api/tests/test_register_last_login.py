"""Registering signs the person in, so it sets last_login as signing in does."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

User = get_user_model()


class RegisterLastLoginTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)

    def test_registering_sets_last_login(self) -> None:
        before = timezone.now()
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
        user = User.objects.get(username="newbie")
        assert user.last_login is not None
        self.assertGreaterEqual(user.last_login, before)
        self.assertNotIn("last_login", response.data["user"])
