"""The account page's API: email address, password and deletion."""

import re
from typing import Any
from unittest import mock
from urllib.parse import parse_qs, urlparse

import stripe
from allauth.account.models import EmailAddress
from django.contrib.auth import get_user_model
from django.core import mail, signing
from django.core.cache import cache
from django.db import IntegrityError
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.api.tests.test_code_execution_endpoints import frozen_ratelimit_clock
from apps.billing.models import Subscription
from apps.learning.models import PracticeRound
from apps.projects.models import Project
from apps.users import login_lockout
from apps.users.account import EMAIL_CHANGE_SALT

User = get_user_model()

ACCOUNT = "/api/v1/auth/account/"
PASSWORD_URL = ACCOUNT + "password/"
EMAIL_URL = ACCOUNT + "email/"
CONFIRM = EMAIL_URL + "confirm/"
RESEND = EMAIL_URL + "resend/"
DELETE = ACCOUNT + "delete/"
WHO = "/api/v1/auth/user/"
REFRESH = "/api/v1/auth/refresh/"

EMAIL = "ada@example.com"
NEW_EMAIL = "ada.new@example.com"
PASSWORD = "first-pass-123"
NEW_PASSWORD = "second-pass-456"


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", RATELIMIT_ENABLE=False
)
class AccountTestCase(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user("ada", EMAIL, PASSWORD, first_name="Ada")
        EmailAddress.objects.create(user=self.user, email=EMAIL, primary=True, verified=True)
        self.browser = self.sign_in()

    def sign_in(self, email: str = EMAIL, password: str = PASSWORD) -> APIClient:
        client = APIClient()
        response = client.post("/api/v1/auth/login/", {"email": email, "password": password})
        self.assertEqual(response.status_code, 200)
        return client

    def post(self, url: str, **data: Any) -> Any:
        return self.browser.post(url, data, format="json")

    def assert_refused(self, response: Any, field: str, code: int = 400) -> None:
        self.assertEqual(response.status_code, code, response.data)
        self.assertEqual(list(response.data["errors"]), [field])

    def token(self) -> str:
        """The token in the newest email's link."""
        match = re.search(r"http\S+/account/confirm-email\?\S+", str(mail.outbox[-1].body))
        assert match is not None
        return parse_qs(urlparse(match[0]).query)["token"][0]


class AccessTests(AccountTestCase):
    def test_a_visitor_gets_nowhere(self) -> None:
        self.assertEqual(APIClient().get(ACCOUNT).status_code, 401)
        for url in (PASSWORD_URL, EMAIL_URL, CONFIRM, RESEND, DELETE):
            with self.subTest(url):
                self.assertEqual(APIClient().post(url, {}).status_code, 401)

    def test_a_cookie_sign_in_needs_the_csrf_token(self) -> None:
        client = APIClient(enforce_csrf_checks=True)
        client.cookies = self.browser.cookies
        for url in (PASSWORD_URL, EMAIL_URL, CONFIRM, RESEND, DELETE):
            with self.subTest(url):
                self.assertEqual(client.post(url, {}).status_code, 403)

    def test_details(self) -> None:
        response = self.browser.get(ACCOUNT)
        self.assertEqual(
            response.data,
            {
                "username": "ada",
                "first_name": "Ada",
                "last_name": "",
                "email": EMAIL,
                "email_confirmed": True,
                "has_subscription": False,
                "can_delete": True,
            },
        )

    def test_every_change_needs_the_current_password(self) -> None:
        bodies = {
            PASSWORD_URL: {"new_password": NEW_PASSWORD},
            EMAIL_URL: {"email": NEW_EMAIL},
            DELETE: {},
        }
        for url, body in bodies.items():
            for typed in ({}, {"current_password": "wrong"}, {"current_password": ["x"]}):
                with self.subTest(url=url, typed=typed):
                    self.assert_refused(self.post(url, **body, **typed), "current_password")
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(PASSWORD))
        self.assertFalse(self.user.is_deleted)
        self.assertEqual(mail.outbox, [])

    def test_wrong_passwords_lock_the_account_as_at_sign_in(self) -> None:
        for _ in range(login_lockout.LOCKOUT_THRESHOLD):
            self.post(DELETE, current_password="wrong")
        response = self.post(DELETE, current_password=PASSWORD)
        self.assertEqual(response.status_code, 429)
        self.assertIn("Too many failed", str(response.data["error"]))
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_deleted)

    @override_settings(RATELIMIT_ENABLE=True)
    def test_emails_to_other_addresses_are_limited(self) -> None:
        with frozen_ratelimit_clock():
            for n in range(10):
                self.post(EMAIL_URL, email=f"n{n}@example.com", current_password=PASSWORD)
            response = self.post(EMAIL_URL, email=NEW_EMAIL, current_password=PASSWORD)
        self.assertEqual(response.status_code, 429)
        self.assertEqual(len(mail.outbox), 10)


class PasswordTests(AccountTestCase):
    def change(self) -> Any:
        return self.post(PASSWORD_URL, current_password=PASSWORD, new_password=NEW_PASSWORD)

    def test_this_browser_stays_signed_in_and_others_do_not(self) -> None:
        other = self.sign_in()
        self.assertEqual(self.change().status_code, 200)
        self.assertEqual(self.browser.get(WHO).status_code, 200)
        self.assertEqual(self.browser.post(REFRESH).status_code, 200)
        self.assertEqual(other.get(WHO).status_code, 401)
        self.assertEqual(other.post(REFRESH).status_code, 401)
        self.sign_in(password=NEW_PASSWORD)

    def test_a_django_session_stays_signed_in(self) -> None:
        self.browser = APIClient()
        self.browser.force_login(
            self.user, backend="apps.users.backends.EmailOrUsernameModelBackend"
        )
        response = self.change()
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("access_token", response.cookies)
        self.assertEqual(self.browser.get(WHO).status_code, 200)

    def test_a_header_sign_in_gets_no_cookies(self) -> None:
        access = self.browser.cookies["access_token"].value
        self.browser = APIClient()
        self.browser.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        response = self.change()
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("access_token", response.cookies)

    def test_the_owner_is_told(self) -> None:
        self.change()
        self.assertEqual([m.to for m in mail.outbox], [[EMAIL]])
        self.assertIn("/accounts/password/reset/", str(mail.outbox[0].body))

    def test_a_mail_fault_does_not_undo_it(self) -> None:
        with mock.patch("apps.users.account.send_mail", side_effect=OSError("down")):
            with self.assertLogs("apps.users.account", "ERROR"):
                self.assertEqual(self.change().status_code, 200)
        self.sign_in(password=NEW_PASSWORD)

    def test_a_weak_password_is_refused(self) -> None:
        for weak in ("", "short", "12345678901", "ada@example.com"):
            with self.subTest(weak):
                self.assert_refused(
                    self.post(PASSWORD_URL, current_password=PASSWORD, new_password=weak),
                    "new_password",
                )

    def test_spaces_are_kept(self) -> None:
        self.post(PASSWORD_URL, current_password=PASSWORD, new_password=" spaced-pass-9 ")
        self.sign_in(password=" spaced-pass-9 ")


class EmailTests(AccountTestCase):
    def ask(self, email: str = NEW_EMAIL) -> Any:
        return self.post(EMAIL_URL, email=email, current_password=PASSWORD)

    def address(self) -> str:
        self.user.refresh_from_db()
        return str(self.user.email)

    def test_nothing_changes_until_the_link_is_used(self) -> None:
        response = self.ask("Ada.New@Example.com")
        self.assertEqual(response.data, {"sent_to": NEW_EMAIL})
        self.assertEqual(mail.outbox[0].to, [NEW_EMAIL])
        self.assertEqual(self.address(), EMAIL)
        self.assertEqual(EmailAddress.objects.filter(user=self.user).count(), 1)

        response = self.post(CONFIRM, token=self.token())
        self.assertEqual(response.data, {"email": NEW_EMAIL})
        self.assertEqual(self.address(), NEW_EMAIL)
        row = EmailAddress.objects.get(user=self.user)
        self.assertEqual((row.email, row.primary, row.verified), (NEW_EMAIL, True, True))
        # The old address hears of it, and this browser is still signed in.
        self.assertEqual(mail.outbox[-1].to, [EMAIL])
        self.assertEqual(self.browser.get(WHO).data["user"]["email"], NEW_EMAIL)
        self.sign_in(email=NEW_EMAIL)

    def test_a_link_works_once(self) -> None:
        self.ask()
        token = self.token()
        self.post(CONFIRM, token=token)
        self.assert_refused(self.post(CONFIRM, token=token), "form")

    def test_an_older_link_is_dead_after_a_change(self) -> None:
        self.ask("typo@example.com")
        older = self.token()
        self.ask()
        self.post(CONFIRM, token=self.token())
        self.assert_refused(self.post(CONFIRM, token=older), "form")
        self.assertEqual(self.address(), NEW_EMAIL)

    def test_somebody_elses_sign_in_cannot_use_the_link(self) -> None:
        User.objects.create_user("eve", "eve@example.com", PASSWORD)
        self.ask()
        token = self.token()
        self.browser = self.sign_in("eve@example.com")
        self.assert_refused(self.post(CONFIRM, token=token), "form")
        self.assertEqual(self.address(), EMAIL)

    def test_a_bad_or_old_token(self) -> None:
        change = {"user": self.user.pk, "from": EMAIL, "to": NEW_EMAIL}
        for token in ("", "nonsense", signing.dumps(change, salt="other")):
            self.assert_refused(self.post(CONFIRM, token=token), "form")
        self.ask()
        with mock.patch("apps.users.account.EMAIL_CHANGE_MAX_AGE", -1):
            self.assert_refused(self.post(CONFIRM, token=self.token()), "form")
        good = signing.dumps(change, salt=EMAIL_CHANGE_SALT)
        self.assertEqual(self.post(CONFIRM, token=good).status_code, 200)

    def test_addresses_that_cannot_be_used(self) -> None:
        User.objects.create_user("bob", "Bob@example.com", PASSWORD)
        User.objects.create_user("old@example.com", "x@example.com", PASSWORD)
        for email in (
            "bob@example.com",
            "OLD@example.com",
            "ADA@example.com",
            "no",
            "",
            "a" * 250 + "@b.cd",
        ):
            with self.subTest(email):
                self.assert_refused(self.ask(email), "email")
        self.assertEqual(mail.outbox, [])

    def test_an_address_taken_before_the_link_is_used(self) -> None:
        self.ask()
        User.objects.create_user("bob", NEW_EMAIL, PASSWORD)
        self.assert_refused(self.post(CONFIRM, token=self.token()), "form")
        self.assertEqual(self.address(), EMAIL)

    def test_an_address_taken_at_the_same_moment(self) -> None:
        self.ask()
        with mock.patch.object(User, "save", side_effect=IntegrityError):
            self.assert_refused(self.post(CONFIRM, token=self.token()), "form")
        self.assertEqual(self.address(), EMAIL)

    def test_a_mail_fault_is_reported(self) -> None:
        with mock.patch("apps.users.account.send_mail", side_effect=OSError("down")):
            with self.assertLogs("apps.api.views.account", "ERROR"):
                self.assert_refused(self.ask(), "form", 503)

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.update_customer_email")
    def test_stripe_gets_the_new_address(self, update: mock.Mock, _cfg: mock.Mock) -> None:
        Subscription.objects.create(user=self.user, stripe_customer_id="cus_1")
        self.ask()
        update.side_effect = stripe.APIConnectionError("down")
        with self.assertLogs("apps.users.account", "ERROR"):
            self.assertEqual(self.post(CONFIRM, token=self.token()).status_code, 200)
        update.assert_called_once_with("cus_1", NEW_EMAIL)
        self.assertEqual(self.address(), NEW_EMAIL)

    def test_the_link_email_carries_none_of_the_senders_own_words(self) -> None:
        User.objects.filter(pk=self.user.pk).update(first_name="Visit evil.example")
        self.ask()
        self.assertNotIn("evil", str(mail.outbox[0].body))

    def test_the_old_page_that_asked_for_no_password_is_gone(self) -> None:
        self.client.force_login(
            self.user, backend="apps.users.backends.EmailOrUsernameModelBackend"
        )
        response = self.client.post("/accounts/email/", {"email": NEW_EMAIL, "action_add": ""})
        self.assertRedirects(response, "/account", fetch_redirect_response=False)
        self.assertEqual(EmailAddress.objects.filter(user=self.user).count(), 1)


class ResendTests(AccountTestCase):
    def test_an_unconfirmed_address_gets_another_link(self) -> None:
        EmailAddress.objects.filter(user=self.user).update(verified=False)
        self.assertIs(self.browser.get(ACCOUNT).data["email_confirmed"], False)
        self.assertEqual(self.post(RESEND).status_code, 200)
        self.assertEqual(mail.outbox[0].to, [EMAIL])
        match = re.search(r"/accounts/confirm-email/\S+", str(mail.outbox[0].body))
        assert match is not None
        self.client.post(match[0])
        self.assertIs(self.browser.get(ACCOUNT).data["email_confirmed"], True)

    def test_a_confirmed_address_gets_none(self) -> None:
        self.assertEqual(self.post(RESEND).data, {"email_confirmed": True})
        EmailAddress.objects.all().delete()
        self.assertEqual(self.post(RESEND).data, {"email_confirmed": True})
        self.assertEqual(mail.outbox, [])


class DeleteTests(AccountTestCase):
    def test_the_account_goes_and_the_browser_is_signed_out(self) -> None:
        other = self.sign_in()
        Project.objects.create(user=self.user, name="Diary")
        bystander = User.objects.create_user("bob", "bob@example.com", PASSWORD)
        kept = Project.objects.create(user=bystander, name="Kept")

        response = self.post(DELETE, current_password=PASSWORD)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.browser.cookies["access_token"].value, "")
        self.assertEqual(self.browser.cookies["refresh_token"].value, "")
        self.assertEqual(other.get(WHO).status_code, 401)
        self.user = User.objects.all_with_deleted().get(pk=self.user.pk)
        self.assertTrue(self.user.is_deleted)
        self.assertEqual(self.user.deletion_reason, "user_request")
        self.assertNotIn("ada", self.user.email)
        self.assertEqual(list(Project.objects.all()), [kept])
        # The name and the address are free for a new account.
        User.objects.create_user("ada", EMAIL, PASSWORD)

    def test_what_another_tab_saves_meanwhile_goes_too(self) -> None:
        original = User.soft_delete

        def save_first(user: Any, **kwargs: Any) -> None:
            Project.objects.create(user=user, name="Late")
            original(user, **kwargs)

        with mock.patch.object(User, "soft_delete", save_first):
            self.post(DELETE, current_password=PASSWORD)
        self.assertFalse(Project.objects.exists())

    def test_a_staff_account_is_refused(self) -> None:
        for flag in ("is_staff", "is_superuser"):
            with self.subTest(flag):
                User.objects.filter(pk=self.user.pk).update(
                    is_staff=flag == "is_staff", is_superuser=flag == "is_superuser"
                )
                self.assertIs(self.browser.get(ACCOUNT).data["can_delete"], False)
                self.assert_refused(self.post(DELETE, current_password=PASSWORD), "form", 403)

    def test_the_rounds_played_go_with_the_account(self) -> None:
        PracticeRound.objects.create(user=self.user, activity="film", subject="mix", counts=True)
        self.assertEqual(self.post(DELETE, current_password=PASSWORD).status_code, 200)
        self.assertFalse(PracticeRound.objects.exists())

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.cancel_subscription_now")
    def test_nothing_is_deleted_while_stripe_still_bills(
        self, cancel: mock.Mock, _cfg: mock.Mock
    ) -> None:
        Project.objects.create(user=self.user, name="Diary")
        Subscription.objects.create(
            user=self.user,
            stripe_customer_id="cus_1",
            stripe_subscription_id="sub_1",
            status="active",
        )
        self.assertIs(self.browser.get(ACCOUNT).data["has_subscription"], True)
        cancel.side_effect = stripe.APIConnectionError("down")
        with self.assertLogs("apps.billing.deletion", "ERROR"):
            self.assert_refused(self.post(DELETE, current_password=PASSWORD), "form", 502)
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_deleted)
        self.assertEqual(Project.objects.count(), 1)
        self.assertEqual(self.browser.get(WHO).status_code, 200)

        cancel.side_effect = None
        self.assertEqual(self.post(DELETE, current_password=PASSWORD).status_code, 200)
        self.assertFalse(Subscription.objects.exists())
