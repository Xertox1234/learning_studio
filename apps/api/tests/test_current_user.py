"""What GET /auth/user/ sends: exactly these keys, in a fixed number of queries."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.users.models import UserProfile

User = get_user_model()

USER_URL = "/api/v1/auth/user/"

USER_KEYS = {
    "id",
    "username",
    "email",
    "first_name",
    "last_name",
    "is_staff",
    "is_superuser",
    "date_joined",
    "can_use_ai",
    "theme",
    "tutor",
    "lesson_tour_seen",
}


class CurrentUserTests(TestCase):
    def setUp(self) -> None:
        self.user = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        UserProfile.objects.get_or_create(user=self.user)
        # As a request finds the user: without the relations setUp has cached.
        self.client = APIClient()
        self.client.force_authenticate(user=User.objects.get(pk=self.user.pk))

    def _assert_keys(self) -> None:
        response = self.client.get(USER_URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.data), {"user", "authenticated"})
        self.assertIs(response.data["authenticated"], True)
        self.assertEqual(set(response.data["user"]), USER_KEYS)

    def test_keys(self) -> None:
        self._assert_keys()

    def test_keys_without_a_profile_row(self) -> None:
        UserProfile.objects.filter(user=self.user).delete()
        self._assert_keys()

    def test_query_count(self) -> None:
        # can_use_ai looks for the account's email addresses; one more reads the profile.
        with self.assertNumQueries(2):
            response = self.client.get(USER_URL)
        self.assertEqual(response.status_code, 200)
