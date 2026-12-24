"""Staff who delete a user in either admin soft-delete the account.

The account is anonymised and closed (User.soft_delete) and its rows stay,
whichever of the four delete routes is used: the Django admin's delete page
or its "delete selected" action, and the Wagtail admin's delete page or its
bulk delete.
"""

from __future__ import annotations

from typing import Any
from unittest import mock
from urllib.parse import urlencode

from allauth.account.models import EmailAddress
from allauth.socialaccount.models import SocialAccount
from django.contrib.auth import get_user_model
from django.contrib.messages import get_messages
from django.test import TestCase
from django.urls import reverse

from apps.users.models import UserProfile

User = get_user_model()


class AdminDeleteTestBase(TestCase):
    """Staff signed in; alice and bob with profiles and allauth rows."""

    def setUp(self) -> None:
        self.staff = User.objects.create_superuser(
            username="staff", email="staff@example.com", password="testpass123"
        )
        self.client.force_login(self.staff)
        self.alice = User.objects.create_user(
            username="alice", email="alice@example.com", password="testpass123"
        )
        self.bob = User.objects.create_user(
            username="bob", email="bob@example.com", password="testpass123"
        )
        for user in (self.alice, self.bob):
            UserProfile.objects.get_or_create(user=user)
            EmailAddress.objects.create(user=user, email=user.email, verified=True, primary=True)
        SocialAccount.objects.create(user=self.alice, provider="github", uid="alice-gh")

    def assert_soft_deleted(self, user: User) -> None:  # type: ignore[valid-type]
        row = User.objects.all_with_deleted().get(pk=user.pk)
        self.assertTrue(row.is_deleted)
        self.assertFalse(row.is_active)
        self.assertEqual(row.deletion_reason, "admin_delete")
        self.assertNotIn("example.com", row.email)
        self.assertTrue(UserProfile.objects.filter(user_id=user.pk).exists())
        # allauth's own copies of the address go too.
        self.assertFalse(EmailAddress.objects.filter(user_id=user.pk).exists())
        self.assertFalse(SocialAccount.objects.filter(user_id=user.pk).exists())

    def assert_not_deleted(self, user: User) -> None:  # type: ignore[valid-type]
        row = User.objects.get(pk=user.pk)
        self.assertTrue(row.is_active)
        self.assertTrue(EmailAddress.objects.filter(user_id=user.pk).exists())


class AdminSoftDeleteTests(AdminDeleteTestBase):

    def test_django_admin_delete_page(self) -> None:
        url = reverse("admin:users_user_delete", args=(self.alice.pk,))
        confirm = self.client.get(url)
        self.assertEqual(confirm.status_code, 200)

        response = self.client.post(url, {"post": "yes"})

        self.assertEqual(response.status_code, 302)
        self.assert_soft_deleted(self.alice)
        self.assertFalse(User.objects.all_with_deleted().get(pk=self.bob.pk).is_deleted)

    def test_django_admin_delete_selected_action(self) -> None:
        url = reverse("admin:users_user_changelist")
        response = self.client.post(
            url,
            {
                "action": "delete_selected",
                "_selected_action": [self.alice.pk, self.bob.pk],
                "post": "yes",
            },
        )

        self.assertEqual(response.status_code, 302)
        self.assert_soft_deleted(self.alice)
        self.assert_soft_deleted(self.bob)

    def test_wagtail_admin_delete_page(self) -> None:
        url = reverse("wagtailusers_users:delete", args=(self.alice.pk,))

        response = self.client.post(url)

        self.assertEqual(response.status_code, 302)
        self.assert_soft_deleted(self.alice)
        shown = [str(message) for message in get_messages(response.wsgi_request)]
        self.assertTrue(any("alice" in message for message in shown), shown)

    def test_wagtail_admin_bulk_delete(self) -> None:
        url = reverse(
            "wagtail_bulk_action", args=(User._meta.app_label, User._meta.model_name, "delete")
        )
        query = urlencode(
            {"next": reverse("wagtailusers_users:index"), "id": [self.alice.pk, self.bob.pk]},
            doseq=True,
        )

        response = self.client.post(f"{url}?{query}")

        self.assertEqual(response.status_code, 302)
        self.assert_soft_deleted(self.alice)
        self.assert_soft_deleted(self.bob)


def cancel_fails_for_bob(user: Any) -> None:
    if user.username == "bob":
        raise RuntimeError("Stripe refused")


class BulkSoftDeleteFailureTests(AdminDeleteTestBase):
    """One user's failed deletion (say, Stripe refusing to cancel) neither
    undoes the others nor stops the rest of the batch."""

    def setUp(self) -> None:
        super().setUp()
        patcher = mock.patch(
            "apps.billing.deletion.cancel_for_deleted_user", side_effect=cancel_fails_for_bob
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_django_admin_delete_selected_action(self) -> None:
        url = reverse("admin:users_user_changelist")
        with self.assertLogs("apps.users.models", level="ERROR"):
            response = self.client.post(
                url,
                {
                    "action": "delete_selected",
                    "_selected_action": [self.bob.pk, self.alice.pk],
                    "post": "yes",
                },
            )

        self.assertEqual(response.status_code, 302)
        self.assert_soft_deleted(self.alice)
        self.assert_not_deleted(self.bob)

    def test_wagtail_admin_bulk_delete(self) -> None:
        url = reverse(
            "wagtail_bulk_action", args=(User._meta.app_label, User._meta.model_name, "delete")
        )
        query = urlencode(
            {"next": reverse("wagtailusers_users:index"), "id": [self.bob.pk, self.alice.pk]},
            doseq=True,
        )
        with self.assertLogs("apps.users.models", level="ERROR"):
            response = self.client.post(f"{url}?{query}")

        self.assertEqual(response.status_code, 302)
        self.assert_soft_deleted(self.alice)
        self.assert_not_deleted(self.bob)
