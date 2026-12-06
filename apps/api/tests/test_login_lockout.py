"""
Per-account lockout (apps.users.login_lockout): LOCKOUT_THRESHOLD failed
sign-ins for one account within the window lock it, wherever they come from.
"""

from typing import Any

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.users import login_lockout

User = get_user_model()

EMAIL = "learner@example.com"
USERNAME = "learner"
PASSWORD = "testpass123"
THRESHOLD = login_lockout.LOCKOUT_THRESHOLD


# The per-address limit is off so that only the lockout is under test.
@override_settings(RATELIMIT_ENABLE=False)
class LoginLockoutTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(username=USERNAME, email=EMAIL, password=PASSWORD)
        self.key = f"user:{self.user.pk}"

    def post_login(self, email: str = EMAIL, password: str = "wrong") -> Any:
        return APIClient().post(
            reverse("api:auth-login"), {"email": email, "password": password}, format="json"
        )

    def fail_sign_in(self, times: int, identifier: str = EMAIL) -> None:
        for _ in range(times):
            self.assertIsNone(authenticate(username=identifier, password="wrong"))

    def test_the_threshold_failure_locks_the_account(self) -> None:
        self.fail_sign_in(THRESHOLD - 1)
        self.assertEqual(login_lockout.seconds_locked(self.key), 0)
        self.fail_sign_in(1)
        self.assertGreater(login_lockout.seconds_locked(self.key), 0)

    def test_the_right_password_is_refused_with_429_while_locked(self) -> None:
        self.fail_sign_in(THRESHOLD)
        response = self.post_login(password=PASSWORD)
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertIn("Try again in 60 minutes", response.json()["error"])
        self.assertNotIn(settings.SIMPLE_JWT["AUTH_COOKIE"], response.cookies)
        self.assertNotIn(settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH"], response.cookies)

    def test_the_api_counts_one_wrong_password_once(self) -> None:
        for _ in range(THRESHOLD - 1):
            response = self.post_login()
            self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(login_lockout.seconds_locked(self.key), 0)
        self.assertEqual(self.post_login().status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(
            self.post_login(password=PASSWORD).status_code,
            status.HTTP_429_TOO_MANY_REQUESTS,
        )

    def test_email_and_username_share_one_count(self) -> None:
        self.fail_sign_in(THRESHOLD // 2, identifier=EMAIL)
        self.fail_sign_in(THRESHOLD - THRESHOLD // 2, identifier=USERNAME.upper())
        self.assertGreater(login_lockout.seconds_locked(self.key), 0)

    def test_an_unknown_identifier_locks_like_a_known_one(self) -> None:
        for _ in range(THRESHOLD):
            self.post_login(email="nobody@example.com")
        self.fail_sign_in(THRESHOLD)
        known = self.post_login(email=EMAIL)
        unknown = self.post_login(email="Nobody@Example.com")
        self.assertEqual(unknown.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(unknown.status_code, known.status_code)
        self.assertEqual(unknown.content, known.content)

    def test_a_successful_sign_in_clears_the_count(self) -> None:
        self.fail_sign_in(THRESHOLD - 1)
        self.assertEqual(authenticate(username=EMAIL, password=PASSWORD), self.user)
        self.fail_sign_in(THRESHOLD - 1)
        self.assertEqual(login_lockout.seconds_locked(self.key), 0)

    def test_other_sign_in_routes_refuse_a_locked_account(self) -> None:
        self.fail_sign_in(THRESHOLD)
        # authenticate() is what the admin and allauth forms call.
        self.assertIsNone(authenticate(username=EMAIL, password=PASSWORD))
        self.assertIsNone(authenticate(username=USERNAME, password=PASSWORD))
        self.assertFalse(self.client.login(username=USERNAME, password=PASSWORD))

    def test_unlock_lifts_the_lock(self) -> None:
        self.fail_sign_in(THRESHOLD)
        login_lockout.unlock(self.key)
        self.assertEqual(self.post_login(password=PASSWORD).status_code, status.HTTP_200_OK)

    def test_another_account_is_not_locked(self) -> None:
        User.objects.create_user(username="other", email="other@example.com", password=PASSWORD)
        self.fail_sign_in(THRESHOLD)
        response = self.post_login(email="other@example.com", password=PASSWORD)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_a_password_is_checked_as_typed(self) -> None:
        # plant_id_community rule: a password is never altered before hashing.
        User.objects.create_user(username="spaced", email="spaced@example.com", password=" pw ")
        response = self.post_login(email="spaced@example.com", password=" pw ")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        response = self.post_login(email="spaced@example.com", password="pw")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_an_email_equal_to_another_accounts_username_signs_in(self) -> None:
        # Two accounts match the identifier: the one whose email it is.
        other = User.objects.create_user(username=EMAIL, email="x@example.com", password="other")
        response = self.post_login(email=EMAIL.upper(), password=PASSWORD)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.content)
        self.assertEqual(response.json()["user"]["id"], self.user.pk)
        self.assertEqual(login_lockout.account_key_for_identifier(EMAIL), self.key)
        self.assertNotEqual(self.key, f"user:{other.pk}")

    def test_an_inactive_accounts_right_password_is_not_counted(self) -> None:
        self.user.is_active = False
        self.user.save()
        for _ in range(THRESHOLD):
            self.assertIsNone(authenticate(username=EMAIL, password=PASSWORD))
        self.assertEqual(login_lockout.seconds_locked(self.key), 0)
