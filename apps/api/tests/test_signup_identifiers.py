"""
A new account's username and email may not overlap an existing account's,
in any case or across the two fields.

Sign-in (apps.users.login_lockout.find_account) matches an identifier
case-insensitively against both fields. When two accounts could share an
identifier, a failed sign-in was counted against one of them while the other
was checked, and an account whose email equalled someone's username could be
locked to lock that person out.
"""

from typing import Any
from unittest.mock import patch

from allauth.account.models import EmailAddress
from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.users import login_lockout

User = get_user_model()
URL = "/api/v1/auth/register/"
PASSWORD = "Str0ng-pass-123!"


class RegisterIdentifierTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.existing = User.objects.create_user(
            username="alice", email="alice@example.com", password=PASSWORD
        )
        # An account made by staff (createsuperuser) may still have an
        # email-shaped username.
        self.staff = User.objects.create_user(
            username="boss@example.com", email="boss-mail@example.com", password=PASSWORD
        )

    def register(self, username: str, email: str) -> int:
        body = {
            "username": username,
            "email": email,
            "password": PASSWORD,
            "accepted_terms": True,
        }
        return int(APIClient().post(URL, body, format="json").status_code)

    def test_case_variants_are_refused(self) -> None:
        self.assertEqual(self.register("Alice", "new@example.com"), 400)
        self.assertEqual(self.register("newbie", "ALICE@example.com"), 400)
        self.assertEqual(User.objects.count(), 2)

    def test_an_email_equal_to_a_username_is_refused(self) -> None:
        self.assertEqual(self.register("decoy", "BOSS@example.com"), 400)
        self.assertFalse(User.objects.filter(username="decoy").exists())

    def test_a_username_with_an_at_sign_is_refused(self) -> None:
        self.assertEqual(self.register("someone@example.com", "own@example.com"), 400)
        self.assertFalse(User.objects.filter(email="own@example.com").exists())

    def test_a_lookalike_at_sign_is_refused(self) -> None:
        # create_user normalises a username (NFKC), which turns each of these
        # into "@": saved, it would be another person's email address.
        for sign in ("\uff20", "\ufe6b"):
            with self.subTest(sign=sign):
                self.assertEqual(self.register(f"victim{sign}example.com", "own@example.com"), 400)
        self.assertEqual(User.objects.count(), 2)

    def test_a_username_is_compared_as_it_will_be_saved(self) -> None:
        with patch.object(login_lockout, "identifiers_in_use", return_value=True) as in_use:
            self.assertEqual(self.register("\uff41lice", "new@example.com"), 400)
        in_use.assert_called_once_with("alice", "new@example.com")

    def test_an_email_that_is_not_an_address_is_refused(self) -> None:
        # Every email contains "@" and no new username does, so they cannot meet.
        self.assertEqual(self.register("x1", "carol"), 400)
        self.assertFalse(User.objects.filter(username="x1").exists())

    def test_fields_that_are_not_text_are_a_400(self) -> None:
        for username, email in ((123, "n@example.com"), ("n", ["n@example.com"])):
            with self.subTest(username=username, email=email):
                body = {
                    "username": username,
                    "email": email,
                    "password": PASSWORD,
                    "accepted_terms": True,
                }
                response = APIClient().post(URL, body, format="json")
                self.assertEqual(response.status_code, 400)

    def test_a_soft_deleted_accounts_old_identifiers_are_free(self) -> None:
        # Decided 2026-12-24: the old username is free again, as the old email
        # already was, so nothing about the person has to be kept to refuse it.
        self.existing.soft_delete()
        self.assertEqual(self.register("Alice", "alice@example.com"), 200)
        # Restoring the old account does not make a second "alice".
        self.existing.refresh_from_db()
        self.assertTrue(self.existing.restore())
        self.assertEqual(User.objects.filter(username__iexact="alice").count(), 1)

    def test_a_soft_deleted_accounts_placeholders_are_taken(self) -> None:
        # Its row still holds the unique index; a clash was a 500.
        self.existing.soft_delete()
        self.existing.refresh_from_db()
        for username in (self.existing.username, self.existing.username.upper()):
            with self.subTest(username=username):
                self.assertEqual(self.register(username, "new@example.com"), 400)
        self.assertFalse(User.objects.filter(email="new@example.com").exists())

    def test_a_clash_the_check_missed_is_the_same_400(self) -> None:
        # Two sign-ups at once both pass the check; the database refuses one.
        for username, email in (("Alice", "new@example.com"), ("newbie", "ALICE@example.com")):
            with (
                self.subTest(username=username, email=email),
                patch.object(login_lockout, "identifiers_in_use", return_value=False),
                self.assertLogs("apps.api.auth_views", "WARNING") as logs,
            ):
                body = {
                    "username": username,
                    "email": email,
                    "password": PASSWORD,
                    "accepted_terms": True,
                }
                response = APIClient().post(URL, body, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertEqual(
                    response.data, {"error": "User with these credentials already exists"}
                )
                self.assertNotIn("@", "".join(logs.output))
        self.assertEqual(User.objects.count(), 2)
        self.assertFalse(EmailAddress.objects.exists())

    def test_a_distinct_account_is_created(self) -> None:
        self.assertEqual(self.register("bob", "bob@example.com"), 200)
        self.assertTrue(User.objects.filter(username="bob").exists())


class RegisterPasswordAndVerificationTests(TestCase):
    """The React sign-up enforces AUTH_PASSWORD_VALIDATORS and starts unverified."""

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)

    def register(self, password: str, username: str = "newbie") -> Any:
        body = {
            "username": username,
            "email": f"{username}@example.com",
            "password": password,
            "accepted_terms": True,
        }
        return APIClient().post(URL, body, format="json")

    def test_weak_passwords_are_rejected(self) -> None:
        for password in ("1", "password"):
            with self.subTest(password=password):
                response = self.register(password)
                self.assertEqual(response.status_code, 400)
                self.assertIn("error", response.data)
        self.assertFalse(User.objects.filter(username="newbie").exists())

    def test_strong_password_is_accepted_and_starts_unverified(self) -> None:
        response = self.register(PASSWORD)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIs(response.data["user"]["email_verified"], False)
        # Unverified means no free-trial AI yet.
        self.assertIs(response.data["user"]["can_use_ai"], False)
        user = User.objects.get(username="newbie")
        address = EmailAddress.objects.get(user=user)
        self.assertEqual(address.email, "newbie@example.com")
        self.assertTrue(address.primary)
        self.assertFalse(address.verified)
        # The confirmation email really went out (send failures are
        # swallowed by the view, so only this pins it).
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["newbie@example.com"])

    def test_password_similar_to_username_is_rejected(self) -> None:
        # Proves validate_password runs against the candidate user:
        # length/common/numeric checks alone would accept this.
        response = self.register("sarahlearner99!", username="sarahlearner")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.filter(username="sarahlearner").exists())


class AllauthSignupIdentifierTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        User.objects.create_user(
            username="boss@example.com", email="boss-mail@example.com", password=PASSWORD
        )

    def sign_up(self, username: str, email: str) -> int:
        response = self.client.post(
            "/accounts/signup/",
            {
                "email": email,
                "username": username,
                "password1": PASSWORD,
                "password2": PASSWORD,
                "accepted_terms": "on",
            },
        )
        return int(response.status_code)

    def test_a_username_with_an_at_sign_is_refused(self) -> None:
        self.assertEqual(self.sign_up("someone@example.com", "own@example.com"), 200)
        self.assertFalse(User.objects.filter(email="own@example.com").exists())

    def test_a_lookalike_at_sign_is_refused(self) -> None:
        self.assertEqual(self.sign_up("victim\uff20example.com", "own@example.com"), 200)
        self.assertFalse(User.objects.filter(email="own@example.com").exists())

    def test_a_lookalike_of_a_taken_username_is_refused(self) -> None:
        User.objects.create_user(username="alice", email="alice@example.com", password=PASSWORD)
        self.assertEqual(self.sign_up("\uff41lice", "own@example.com"), 200)
        self.assertFalse(User.objects.filter(email="own@example.com").exists())

    def test_a_username_is_saved_normalised(self) -> None:
        self.assertEqual(self.sign_up("\uff42ob", "bob@example.com"), 302)
        self.assertTrue(User.objects.filter(username="bob").exists())

    def test_an_email_equal_to_a_username_is_refused(self) -> None:
        self.assertEqual(self.sign_up("decoy", "boss@example.com"), 200)
        self.assertFalse(User.objects.filter(username="decoy").exists())

    def test_the_refusal_does_not_say_which_identifier_is_taken(self) -> None:
        response = self.client.post(
            "/accounts/signup/",
            {
                "email": "boss@example.com",
                "username": "decoy",
                "password1": PASSWORD,
                "password2": PASSWORD,
                "accepted_terms": "on",
            },
        )
        form = response.context["form"]
        self.assertEqual(form.non_field_errors(), ["User with these credentials already exists"])
        self.assertNotIn("email", form.errors)

    def test_an_email_stored_with_capitals_is_refused(self) -> None:
        # The API's register view keeps the address as typed.
        User.objects.create_user(username="alice", email="Alice@example.com", password=PASSWORD)
        for email in ("Alice@example.com", "alice@example.com"):
            with self.subTest(email=email):
                self.assertEqual(self.sign_up("second", email), 200)
        self.assertFalse(User.objects.filter(username="second").exists())

    def test_an_email_allauth_finds_still_gets_its_own_answer(self) -> None:
        # Not a form error: allauth mails the address and answers as if signed up.
        self.assertEqual(self.sign_up("second", "boss-mail@example.com"), 302)
        self.assertFalse(User.objects.filter(username="second").exists())
        self.assertEqual(mail.outbox[-1].to, ["boss-mail@example.com"])

    def test_a_soft_deleted_accounts_old_username_is_free(self) -> None:
        User.objects.create_user(username="Gone", email="gone@example.com").soft_delete()
        self.assertEqual(self.sign_up("gone", "new@example.com"), 302)
        self.assertTrue(User.objects.filter(username="gone").exists())

    def test_a_soft_deleted_accounts_placeholder_is_refused(self) -> None:
        gone = User.objects.create_user(username="Gone", email="gone@example.com")
        gone.soft_delete()
        gone.refresh_from_db()
        for username in (gone.username, gone.username.upper()):
            with self.subTest(username=username):
                self.assertEqual(self.sign_up(username, "new@example.com"), 200)
        self.assertFalse(User.objects.filter(email="new@example.com").exists())

    def test_a_clash_the_check_missed_is_the_same_refusal(self) -> None:
        # Two sign-ups at once both pass the form's checks; the database refuses one.
        User.objects.create_user(username="alice", email="Alice@example.com", password=PASSWORD)
        for username, email in (("Alice", "new@example.com"), ("newbie", "alice@example.com")):
            with (
                self.subTest(username=username, email=email),
                patch("apps.users.forms.username_in_use", return_value=False),
                patch("apps.users.forms.email_in_use", return_value=False),
                patch(
                    "allauth.account.forms.flows.manage_email.email_already_exists",
                    side_effect=lambda value: (value, False),
                ),
                patch(
                    "allauth.account.internal.userkit.filter_users_by_username",
                    return_value=User.objects.none(),
                ),
            ):
                response = self.client.post(
                    "/accounts/signup/",
                    {
                        "email": email,
                        "username": username,
                        "password1": PASSWORD,
                        "password2": PASSWORD,
                        "accepted_terms": "on",
                    },
                )
                self.assertEqual(response.status_code, 200)
                self.assertEqual(
                    response.context["form"].non_field_errors(),
                    ["User with these credentials already exists"],
                )
        self.assertEqual(User.objects.count(), 2)
        self.assertFalse(EmailAddress.objects.exists())
        self.assertEqual(mail.outbox, [])

    def test_a_distinct_account_is_created(self) -> None:
        self.assertEqual(self.sign_up("carol", "carol@example.com"), 302)
        self.assertTrue(User.objects.filter(username="carol").exists())


class BackendChainTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)

    def test_plain_model_backend_is_not_listed(self) -> None:
        # It would retry a sign-in the lockout's backend refused, by exact
        # username, past the account the lockout counted against.
        self.assertNotIn(
            "django.contrib.auth.backends.ModelBackend", settings.AUTHENTICATION_BACKENDS
        )

    def test_a_username_equal_to_another_accounts_email_is_not_retried(self) -> None:
        # Accounts from before the sign-up rules: A's email is B's username.
        a = User.objects.create_user(username="a", email="boss@example.com", password="aaa")
        User.objects.create_user(username="boss@example.com", email="b@example.com", password="bbb")
        # The lockout counts this against A, so allauth's backend must not
        # go on to sign B in with B's password.
        self.assertIsNone(authenticate(username="boss@example.com", password="bbb"))
        key = login_lockout.account_key(a, "boss@example.com")
        self.assertEqual(cache.get(f"login-lockout:failures:{key}"), 1)

    def test_an_unknown_identifier_is_not_retried_by_secondary_address(self) -> None:
        from allauth.account.models import EmailAddress

        user = User.objects.create_user(username="eve", email="eve@example.com", password="pw")
        EmailAddress.objects.create(user=user, email="eve2@example.com", verified=True)
        self.assertIsNone(authenticate(username="eve2@example.com", password="pw"))
        key = login_lockout.account_key(None, "eve2@example.com")
        self.assertEqual(cache.get(f"login-lockout:failures:{key}"), 1)

    def test_the_right_details_still_sign_in(self) -> None:
        user = User.objects.create_user(username="fay", email="fay@example.com", password="pw")
        self.assertEqual(authenticate(username="fay", password="pw"), user)
        self.assertEqual(authenticate(username="FAY@example.com", password="pw"), user)

    def test_permissions_still_work_through_the_custom_backend(self) -> None:
        user = User.objects.create_superuser(username="root", email="r@example.com", password="x")
        self.assertTrue(user.has_perm("auth.view_user"))
