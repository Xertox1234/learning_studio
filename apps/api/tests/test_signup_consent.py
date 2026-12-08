"""Sign-up is refused without consent to the terms and privacy policy."""

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.users.consent import CONSENT_REQUIRED_CODE, LEGAL_POLICY_VERSION

User = get_user_model()
URL = "/api/v1/auth/register/"
BODY = {"username": "newbie", "email": "newbie@example.com", "password": "Str0ng-pass-123!"}


class SignupConsentTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)

    def test_sign_up_without_the_flag_is_refused(self) -> None:
        response = APIClient().post(URL, BODY, format="json")
        self.assertEqual(response.status_code, 428)
        self.assertEqual(response.data["code"], CONSENT_REQUIRED_CODE)
        self.assertFalse(User.objects.filter(username="newbie").exists())
        self.assertNotIn("access_token", response.cookies)

    def test_only_the_json_boolean_true_is_consent(self) -> None:
        for value in ("true", 1, "on", False, None, [True]):
            with self.subTest(value=value):
                response = APIClient().post(URL, {**BODY, "accepted_terms": value}, format="json")
                self.assertEqual(response.status_code, 428)
        self.assertFalse(User.objects.filter(username="newbie").exists())

    def test_sign_up_with_consent_records_the_version_and_time(self) -> None:
        response = APIClient().post(URL, {**BODY, "accepted_terms": True}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        user = User.objects.get(username="newbie")
        self.assertEqual(user.policy_version_accepted, LEGAL_POLICY_VERSION)
        self.assertIsNotNone(user.policy_accepted_at)

    def test_a_json_body_that_is_not_an_object_is_refused(self) -> None:
        response = APIClient().post(URL, [True], format="json")
        self.assertEqual(response.status_code, 428)

    def test_invalid_json_is_still_a_400(self) -> None:
        response = APIClient().post(URL, "{not json", content_type="application/json")
        self.assertEqual(response.status_code, 400)

    @override_settings(RATELIMIT_ENABLE=True)
    def test_a_refusal_does_not_use_up_the_sign_up_limit(self) -> None:
        client = APIClient()
        for _ in range(6):
            self.assertEqual(client.post(URL, BODY, format="json").status_code, 428)
        response = client.post(URL, {**BODY, "accepted_terms": True}, format="json")
        self.assertEqual(response.status_code, 200, response.data)

    def allauth_sign_up(self, **extra: str) -> int:
        response = self.client.post(
            "/accounts/signup/",
            {
                "email": "side@example.com",
                "username": "sidedoor",
                "password1": "Str0ng-pass-123!",
                "password2": "Str0ng-pass-123!",
                **extra,
            },
        )
        return int(response.status_code)

    def test_the_allauth_sign_up_page_refuses_without_the_box(self) -> None:
        self.assertEqual(self.allauth_sign_up(), 200)  # the form again, with its error
        self.assertFalse(User.objects.filter(username="sidedoor").exists())

    def test_the_allauth_sign_up_page_records_consent(self) -> None:
        self.assertEqual(self.allauth_sign_up(accepted_terms="on"), 302)
        user = User.objects.get(username="sidedoor")
        self.assertEqual(user.policy_version_accepted, LEGAL_POLICY_VERSION)
        self.assertIsNotNone(user.policy_accepted_at)

    def test_the_allauth_sign_up_page_shows_the_box_and_links(self) -> None:
        page = self.client.get("/accounts/signup/").content.decode()
        self.assertIn('name="accepted_terms"', page)
        self.assertIn('href="/terms/"', page)
        self.assertIn('href="/privacy/"', page)

    def test_an_account_from_before_the_consent_step_has_no_version(self) -> None:
        user = User.objects.create_user(username="old", email="old@example.com", password="x")
        self.assertIsNone(user.policy_version_accepted)
