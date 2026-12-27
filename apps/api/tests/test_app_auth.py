"""The phone app's sign-in: website accounts, with the tokens in the body."""

from datetime import timedelta
from typing import Any

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from apps.api.tests.test_code_execution_endpoints import frozen_ratelimit_clock
from apps.api.views.app_auth import REUSE_REFRESH_TOKEN_FOR, AppRefreshToken
from apps.users import login_lockout

User = get_user_model()

EMAIL = "learner@example.com"
PASSWORD = "Str0ng-pass-123!"
LOGIN = "/api/v1/auth/app/login/"
REGISTER = "/api/v1/auth/app/register/"
REFRESH = "/api/v1/auth/app/refresh/"
LOGOUT = "/api/v1/auth/app/logout/"


class AppAuthTestCase(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(username="learner", email=EMAIL, password=PASSWORD)

    def post(self, url: str, data: dict[str, Any]) -> Any:
        # A new client each time, as the app keeps no cookies. CSRF is checked
        # as for a real request, to show that none of this asks for a token.
        return APIClient(enforce_csrf_checks=True).post(url, data, format="json")

    def sign_in(self) -> dict[str, str]:
        response = self.post(LOGIN, {"email": EMAIL, "password": PASSWORD})
        self.assertEqual(response.status_code, 200, response.data)
        tokens: dict[str, str] = response.data
        return tokens

    def user_status(self, access: str) -> int:
        client = APIClient(enforce_csrf_checks=True)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        status: int = client.get("/api/v1/auth/user/").status_code
        return status

    def refresh_token_aged(self, age: timedelta) -> str:
        token = AppRefreshToken.for_user(self.user)
        issued = timezone.now() - age
        token.set_iat(at_time=issued)
        token.set_exp(from_time=issued)
        return str(token)


class AppLoginTests(AppAuthTestCase):
    def test_signing_in_answers_working_tokens_and_no_cookies(self) -> None:
        response = self.post(LOGIN, {"email": EMAIL, "password": PASSWORD})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.data), {"access", "refresh"})
        self.assertNotIn(settings.SIMPLE_JWT["AUTH_COOKIE"], response.cookies)
        self.assertNotIn(settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH"], response.cookies)
        self.assertEqual(self.user_status(response.data["access"]), 200)
        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.last_login)

    def test_the_sign_in_lasts_the_apps_time_and_an_access_token_does_not(self) -> None:
        tokens = self.sign_in()
        refresh = RefreshToken(tokens["refresh"])  # type: ignore[arg-type]
        self.assertEqual(
            refresh["exp"] - refresh["iat"], settings.APP_REFRESH_TOKEN_LIFETIME.total_seconds()
        )
        access = AccessToken(tokens["access"])  # type: ignore[arg-type]
        self.assertLessEqual(
            access["exp"] - timezone.now().timestamp(),
            settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds(),
        )

    # Without the allowance per address, which would answer first.
    @override_settings(RATELIMIT_ENABLE=False)
    def test_a_wrong_password_is_refused_and_counts_towards_the_lockout(self) -> None:
        for _ in range(login_lockout.LOCKOUT_THRESHOLD):
            response = self.post(LOGIN, {"email": EMAIL, "password": "wrong"})
            self.assertIn(response.status_code, (401, 429))
        response = self.post(LOGIN, {"email": EMAIL, "password": PASSWORD})
        self.assertEqual(response.status_code, 429)
        self.assertIn("Too many failed", str(response.data["error"]))

    def test_an_inactive_account_is_refused(self) -> None:
        User.objects.filter(pk=self.user.pk).update(is_active=False)
        response = self.post(LOGIN, {"email": EMAIL, "password": PASSWORD})
        self.assertEqual(response.status_code, 401)

    @override_settings(RATELIMIT_ENABLE=True)
    def test_the_app_and_the_website_share_one_allowance_for_an_address(self) -> None:
        attempts = int(settings.RATE_LIMIT_SETTINGS["LOGIN_ATTEMPTS"].split("/")[0])
        with frozen_ratelimit_clock():
            for _ in range(attempts):
                self.post("/api/v1/auth/login/", {"email": "x@example.com", "password": "wrong"})
            response = self.post(LOGIN, {"email": EMAIL, "password": PASSWORD})
        self.assertEqual(response.status_code, 429)


class AppRegisterTests(AppAuthTestCase):
    body = {
        "username": "newbie",
        "email": "newbie@example.com",
        "password": PASSWORD,
        "accepted_terms": True,
    }

    def test_signing_up_makes_an_account_and_signs_it_in(self) -> None:
        response = self.post(REGISTER, self.body)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(self.user_status(response.data["access"]), 200)
        user = User.objects.get(username="newbie")
        self.assertIsNotNone(user.policy_accepted_at)
        self.assertEqual(self.post(REFRESH, {"refresh": response.data["refresh"]}).status_code, 200)

    def test_no_account_without_consent(self) -> None:
        response = self.post(REGISTER, {**self.body, "accepted_terms": "true"})
        self.assertEqual(response.status_code, 428)
        self.assertFalse(User.objects.filter(username="newbie").exists())

    def test_the_websites_checks_apply(self) -> None:
        for change in ({"email": EMAIL}, {"password": "12345678"}, {"username": "a@b"}):
            with self.subTest(change):
                response = self.post(REGISTER, {**self.body, **change})
                self.assertEqual(response.status_code, 400)
                self.assertTrue(response.data["error"])
        self.assertFalse(User.objects.filter(username="newbie").exists())

    @override_settings(RATELIMIT_ENABLE=True)
    def test_the_app_and_the_website_share_one_allowance_for_an_address(self) -> None:
        attempts = int(settings.RATE_LIMIT_SETTINGS["REGISTRATION_ATTEMPTS"].split("/")[0])
        with frozen_ratelimit_clock():
            for _ in range(attempts):
                self.post("/api/v1/auth/register/", {**self.body, "email": "no"})
            response = self.post(REGISTER, self.body)
        self.assertEqual(response.status_code, 429)


class AppRefreshTests(AppAuthTestCase):
    def test_a_young_token_is_kept_so_a_lost_answer_does_no_harm(self) -> None:
        refresh = self.sign_in()["refresh"]
        for _ in range(2):
            response = self.post(REFRESH, {"refresh": refresh})
            self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual(set(response.data), {"access"})
            self.assertEqual(self.user_status(response.data["access"]), 200)

    def test_an_older_token_is_replaced(self) -> None:
        old = self.refresh_token_aged(REUSE_REFRESH_TOKEN_FOR + timedelta(minutes=1))
        response = self.post(REFRESH, {"refresh": old})
        self.assertEqual(response.status_code, 200, response.data)
        new = RefreshToken(response.data["refresh"])
        self.assertAlmostEqual(
            new["exp"] - timezone.now().timestamp(),
            settings.APP_REFRESH_TOKEN_LIFETIME.total_seconds(),
            delta=30,
        )
        self.assertNotIn("replaces", AccessToken(response.data["access"]).payload)
        self.assertEqual(self.user_status(response.data["access"]), 200)

    def test_a_replaced_token_is_spent_once_the_new_one_is_used(self) -> None:
        old = self.refresh_token_aged(REUSE_REFRESH_TOKEN_FOR + timedelta(minutes=1))
        # The first answer is lost, so the phone asks again with the old token.
        self.post(REFRESH, {"refresh": old})
        response = self.post(REFRESH, {"refresh": old})
        self.assertEqual(response.status_code, 200, response.data)

        new = response.data["refresh"]
        self.assertEqual(self.post(REFRESH, {"refresh": new}).status_code, 200)
        self.assertEqual(self.post(REFRESH, {"refresh": old}).status_code, 401)
        self.assertEqual(self.post(REFRESH, {"refresh": new}).status_code, 200)

    def test_an_expired_token_is_refused(self) -> None:
        old = self.refresh_token_aged(settings.APP_REFRESH_TOKEN_LIFETIME + timedelta(minutes=1))
        self.assertEqual(self.post(REFRESH, {"refresh": old}).status_code, 401)

    def test_a_changed_password_ends_the_sign_in(self) -> None:
        aged = self.refresh_token_aged(REUSE_REFRESH_TOKEN_FOR + timedelta(minutes=1))
        young = self.sign_in()["refresh"]
        self.user.set_password("An0ther-pass-456!")
        self.user.save()
        for token in (aged, young):
            self.assertEqual(self.post(REFRESH, {"refresh": token}).status_code, 401)

    def test_an_inactive_or_deleted_account_is_refused(self) -> None:
        tokens = [
            self.sign_in()["refresh"],
            self.refresh_token_aged(REUSE_REFRESH_TOKEN_FOR + timedelta(minutes=1)),
        ]
        User.objects.filter(pk=self.user.pk).update(is_active=False)
        for token in tokens:
            self.assertEqual(self.post(REFRESH, {"refresh": token}).status_code, 401)
        self.user.delete()
        for token in tokens:
            self.assertEqual(self.post(REFRESH, {"refresh": token}).status_code, 401)

    def test_an_access_token_or_nonsense_is_refused(self) -> None:
        access = self.sign_in()["access"]
        for token in (access, "nonsense"):
            self.assertEqual(self.post(REFRESH, {"refresh": token}).status_code, 401)
        self.assertEqual(self.post(REFRESH, {}).status_code, 400)


class AppLogoutTests(AppAuthTestCase):
    def test_signing_out_spends_the_replaced_token_too(self) -> None:
        old = self.refresh_token_aged(REUSE_REFRESH_TOKEN_FOR + timedelta(minutes=1))
        new = self.post(REFRESH, {"refresh": old}).data["refresh"]
        self.assertEqual(self.post(LOGOUT, {"refresh": new}).status_code, 204)
        for token in (old, new):
            self.assertEqual(self.post(REFRESH, {"refresh": token}).status_code, 401)

    def test_signing_out_spends_the_token(self) -> None:
        refresh = self.sign_in()["refresh"]
        self.assertEqual(self.post(LOGOUT, {"refresh": refresh}).status_code, 204)
        self.assertEqual(self.post(REFRESH, {"refresh": refresh}).status_code, 401)

    def test_signing_out_twice_or_without_a_token_is_fine(self) -> None:
        refresh = self.sign_in()["refresh"]
        for body in ({"refresh": refresh}, {"refresh": refresh}, {"refresh": "x"}, {}):
            self.assertEqual(self.post(LOGOUT, body).status_code, 204)
