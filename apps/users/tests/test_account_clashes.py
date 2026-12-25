"""Clashes the account forms miss, which were a 500 from the database.

A soft-deleted account keeps a row, under placeholder identifiers, that the
default manager hides from Django's own uniqueness checks. And two requests at
once can both pass a check that only one of them should.
"""

from __future__ import annotations

from typing import Any
from unittest.mock import patch

from allauth.account.models import EmailAddress
from django.contrib.auth import get_user_model
from django.contrib.messages import get_messages
from django.core import mail
from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse

from .test_admin_add_user import FormReader

User = get_user_model()
PASSWORD = "Quiet-harbour-41"


class DeletedAccountClashTests(TestCase):
    """Staff give someone the placeholder of a soft-deleted account."""

    def setUp(self) -> None:
        self.client.force_login(
            User.objects.create_superuser(username="root", email="root@example.com", password="x")
        )
        self.gone = User.objects.create_user(username="gone", email="gone@example.com")
        self.gone.soft_delete()
        self.gone.refresh_from_db()
        self.bob = User.objects.create_user(username="bob", email="bob@example.com")

    def assert_refused(self, url: str, form_id: str, changes: dict[str, str]) -> None:
        reader = FormReader(form_id)
        reader.feed(self.client.get(url).content.decode())
        fields = dict(reader.fields)
        fields.update({name: [value] for name, value in changes.items()})
        response = self.client.post(url, fields)
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "already exists")

    def test_the_django_admin(self) -> None:
        change = reverse("admin:users_user_change", args=[self.bob.pk])
        for field, value in (
            ("username", self.gone.username),
            ("username", self.gone.username.upper()),
            ("email", self.gone.email),
        ):
            with self.subTest(field=field, value=value):
                self.assert_refused(change, "user_form", {field: value})
        self.assert_refused(
            reverse("admin:users_user_add"),
            "user_form",
            {
                "username": self.gone.username,
                "email": "new@example.com",
                "password1": PASSWORD,
                "password2": PASSWORD,
            },
        )
        self.bob.refresh_from_db()
        self.assertEqual((self.bob.username, self.bob.email), ("bob", "bob@example.com"))

    def test_the_wagtail_admin(self) -> None:
        url = reverse("wagtailusers_users:edit", args=[self.bob.pk])
        response = self.client.post(
            url,
            {
                "username": self.gone.username,
                "email": "bob@example.com",
                "first_name": "Bob",
                "last_name": "B",
                "is_active": "on",
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "already exists")

    def test_a_deleted_account_does_not_clash_with_itself(self) -> None:
        self.gone.full_clean(exclude=["password"])


class PrimaryEmailTests(TestCase):
    """/accounts/email/, where one person's second address is another's own."""

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.ann = User.objects.create_user(
            username="ann", email="ann@example.com", password=PASSWORD
        )
        EmailAddress.objects.create(
            user=self.ann, email="ann@example.com", primary=True, verified=True
        )
        self.second = EmailAddress.objects.create(
            user=self.ann, email="shared@example.com", verified=True
        )
        self.client.force_login(self.ann)

    def make_primary(self) -> Any:
        with patch(
            "allauth.account.internal.flows.manage_email.raise_if_reauthentication_required"
        ):
            return self.client.post(
                "/accounts/email/", {"email": "shared@example.com", "action_primary": ""}
            )

    def test_an_address_another_account_holds(self) -> None:
        User.objects.create_user(username="ben", email="Shared@example.com")
        response = self.make_primary()
        self.assertRedirects(response, "/accounts/email/", fetch_redirect_response=False)
        shown = [str(message) for message in get_messages(response.wsgi_request)]
        self.assertEqual(shown, ["This address can't be your primary address. Choose another one."])
        # Neither half of the change is left behind.
        self.ann.refresh_from_db()
        self.assertEqual(self.ann.email, "ann@example.com")
        primary = EmailAddress.objects.get(user=self.ann, primary=True)
        self.assertEqual(primary.email, "ann@example.com")
        self.assertEqual(mail.outbox, [])

    def test_a_free_address_still_becomes_primary(self) -> None:
        self.assertRedirects(self.make_primary(), "/accounts/email/", fetch_redirect_response=False)
        self.ann.refresh_from_db()
        self.assertEqual(self.ann.email, "shared@example.com")


class PasswordChangeRaceTests(TestCase):
    """The account is deleted while its password is being changed."""

    def test_the_visitor_is_sent_to_sign_in(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        user = User.objects.create_user(username="ann", email="ann@example.com", password=PASSWORD)
        self.client.force_login(user)
        original = User.set_password

        def delete_first(stale: Any, raw: str) -> None:
            User.objects.get(pk=user.pk).soft_delete()
            original(stale, raw)

        with patch.object(User, "set_password", delete_first):
            response = self.client.post(
                "/accounts/password/change/",
                {
                    "oldpassword": PASSWORD,
                    "password1": "Other-harbour-42",
                    "password2": "Other-harbour-42",
                },
            )
        self.assertRedirects(response, "/accounts/login/", fetch_redirect_response=False)
        row = User.objects.all_with_deleted().get(pk=user.pk)
        self.assertTrue(row.is_deleted)
