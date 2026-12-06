"""
The login route's limit: LOGIN_ATTEMPTS (5/m) by client address, read
through NUM_PROXIES, on a site behind one proxy.
"""

from typing import Any

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.api.tests.test_client_address import PROXY, with_proxies
from apps.api.tests.test_code_execution_endpoints import frozen_ratelimit_clock

User = get_user_model()

EMAIL = "learner@example.com"
PASSWORD = "testpass123"
ATTEMPTS = int(settings.RATE_LIMIT_SETTINGS["LOGIN_ATTEMPTS"].split("/")[0])


@override_settings(RATELIMIT_ENABLE=True)
class LoginRateLimitTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        User.objects.create_user(username="learner", email=EMAIL, password=PASSWORD)

    def post_login(self, forwarded: str, email: str = EMAIL, password: str = "wrong") -> Any:
        return APIClient().post(
            reverse("api:auth-login"),
            {"email": email, "password": password},
            format="json",
            REMOTE_ADDR=PROXY,
            HTTP_X_FORWARDED_FOR=forwarded,
        )

    def use_up_attempts(self, forwarded: str) -> None:
        for _ in range(ATTEMPTS):
            response = self.post_login(forwarded)
            self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_the_attempt_after_the_limit_is_refused(self) -> None:
        with with_proxies(1), frozen_ratelimit_clock():
            self.use_up_attempts("198.51.100.1")
            response = self.post_login("198.51.100.1")
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_the_right_password_is_refused_too_once_limited(self) -> None:
        with with_proxies(1), frozen_ratelimit_clock():
            self.use_up_attempts("198.51.100.1")
            response = self.post_login("198.51.100.1", password=PASSWORD)
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertNotIn(settings.SIMPLE_JWT["AUTH_COOKIE"], response.cookies)
        self.assertNotIn(settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH"], response.cookies)

    def test_another_client_behind_the_proxy_can_still_log_in(self) -> None:
        with with_proxies(1), frozen_ratelimit_clock():
            self.use_up_attempts("198.51.100.1")
            response = self.post_login("198.51.100.2", password=PASSWORD)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.content)
        self.assertIn(settings.SIMPLE_JWT["AUTH_COOKIE"], response.cookies)
        self.assertIn(settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH"], response.cookies)

    def test_a_limited_answer_does_not_tell_whether_the_email_exists(self) -> None:
        with with_proxies(1), frozen_ratelimit_clock():
            self.use_up_attempts("198.51.100.1")
            known = self.post_login("198.51.100.1", email=EMAIL)
            unknown = self.post_login("198.51.100.1", email="nobody@example.com")
        self.assertEqual(known.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(unknown.status_code, known.status_code)
        self.assertEqual(unknown.content, known.content)
