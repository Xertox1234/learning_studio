"""What ends a sign-in: a new password ends every one, logging out ends this one."""

import re

from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils.html import escape
from rest_framework import status
from rest_framework.test import APIClient

from apps.users import login_lockout
from apps.users.models import User

USER = "/api/v1/auth/user/"
REFRESH = "/api/v1/auth/refresh/"


class SessionsEndTests(TestCase):
    def setUp(self) -> None:
        # The login limit counts in the shared cache, by address.
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user("ada", "ada@example.com", "first-pass-123")

    def sign_in(self, password: str) -> APIClient:
        client = APIClient()
        response = client.post(
            "/api/v1/auth/login/", {"email": "ada@example.com", "password": password}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return client

    def test_a_new_password_ends_older_sign_ins(self) -> None:
        client = self.sign_in("first-pass-123")
        self.assertEqual(client.get(USER).status_code, status.HTTP_200_OK)

        self.user.set_password("second-pass-456")
        self.user.save()

        self.assertEqual(client.get(USER).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(client.post(REFRESH).status_code, status.HTTP_401_UNAUTHORIZED)
        # Both cookies go, or the spent one would get a 401 from public pages too.
        self.assertEqual(client.cookies["access_token"].value, "")
        self.assertEqual(client.cookies["refresh_token"].value, "")

        client = self.sign_in("second-pass-456")
        self.assertEqual(client.post(REFRESH).status_code, status.HTTP_200_OK)
        self.assertEqual(client.get(USER).status_code, status.HTTP_200_OK)

    def test_logging_out_ends_a_django_session_too(self) -> None:
        """/accounts/login/ and the admin sign in with one, and the API accepts it."""
        client = APIClient()
        client.force_login(self.user, backend="apps.users.backends.EmailOrUsernameModelBackend")
        self.assertEqual(client.get(USER).status_code, status.HTTP_200_OK)
        self.assertEqual(client.post("/api/v1/auth/logout/").status_code, status.HTTP_200_OK)
        self.assertNotEqual(client.get(USER).status_code, status.HTTP_200_OK)

    def test_logging_out_with_a_revoked_token_still_ends_the_django_session(self) -> None:
        client = self.sign_in("first-pass-123")
        self.user.set_password("second-pass-456")
        self.user.save()
        client.force_login(self.user, backend="apps.users.backends.EmailOrUsernameModelBackend")

        self.assertEqual(client.post("/api/v1/auth/logout/").status_code, status.HTTP_200_OK)
        self.assertNotIn("_auth_user_id", client.session)
        self.assertEqual(client.cookies["access_token"].value, "")

    def test_logging_out_by_cookie_needs_the_csrf_token(self) -> None:
        signed_in = self.sign_in("first-pass-123")
        client = APIClient(enforce_csrf_checks=True)
        client.cookies = signed_in.cookies
        self.assertEqual(client.post("/api/v1/auth/logout/").status_code, status.HTTP_403_FORBIDDEN)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_reset_finds_an_address_stored_with_capitals(self) -> None:
        User.objects.create_user("grace", "Grace@example.com", "first-pass-123")
        self.client.post("/accounts/password/reset/", {"email": "GRACE@Example.com"})
        self.assertEqual(mail.outbox[0].to, ["Grace@example.com"])
        self.assertIn("/accounts/password/reset/key/", str(mail.outbox[0].body))

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_reset_writes_only_to_the_accounts_own_address(self) -> None:
        """PostgreSQL ignores case by upper-casing, where a dotless i equals an i."""
        User.objects.create_user("mike", "mike@example.com", "first-pass-123")
        self.client.post("/accounts/password/reset/", {"email": "m\u0131ke@example.com"})
        for message in mail.outbox:
            if "/reset/key/" in str(message.body):
                self.assertEqual(message.to, ["mike@example.com"])

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_reset_by_email(self) -> None:
        client = self.sign_in("first-pass-123")
        # Forgetting a password is how most people get locked out.
        key = login_lockout.account_key(self.user, "")
        for _ in range(login_lockout.LOCKOUT_THRESHOLD):
            login_lockout.record_failure(key)
        browser = self.client
        browser.post("/accounts/password/reset/", {"email": "ada@example.com"})
        match = re.search(r"/accounts/password/reset/key/\S+", str(mail.outbox[0].body))
        assert match is not None

        page = browser.get(match[0], follow=True)
        self.assertTemplateUsed(page, "account/password_reset_from_key.html")
        self.assertContains(page, "Choose a new password")
        action = page.redirect_chain[-1][0]

        refused = browser.post(action, {"password1": "second-pass-456", "password2": "other"})
        self.assertContains(refused, escape("You must type the same password each time."))

        done = browser.post(
            action, {"password1": "second-pass-456", "password2": "second-pass-456"}, follow=True
        )
        self.assertContains(done, 'href="/login/"')
        self.assertEqual(client.get(USER).status_code, status.HTTP_401_UNAUTHORIZED)
        self.sign_in("second-pass-456")

        self.assertContains(browser.get(match[0], follow=True), "no longer works")
