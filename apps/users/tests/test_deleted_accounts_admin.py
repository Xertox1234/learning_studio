"""The Django admin's "Deleted accounts" page: find, restore and erase.

Staff who can view users see soft-deleted accounts there, read-only; staff
who can change users may restore them; only superusers may erase them, and
only after a confirmation page (owner's rulings, 2026-12-15).
"""

from __future__ import annotations

import hashlib
from typing import Any
from unittest import mock

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.test import TestCase
from django.urls import reverse

from apps.billing.models import Subscription
from apps.users.models import UserProfile, deleted_email_digest

User = get_user_model()

CHANGELIST = "admin:users_deleteduser_changelist"


class DeletedAccountsAdminTestBase(TestCase):
    """A superuser, a staff member with view and change on users, one live
    account and one soft-deleted account with a profile."""

    def setUp(self) -> None:
        self.superuser = User.objects.create_superuser(
            username="root", email="root@example.com", password="testpass123"
        )
        self.staff = User.objects.create_user(
            username="helper", email="helper@example.com", password="testpass123", is_staff=True
        )
        self.staff.user_permissions.add(
            Permission.objects.get(codename="view_user", content_type__app_label="users"),
            Permission.objects.get(codename="change_user", content_type__app_label="users"),
        )
        self.live = User.objects.create_user(
            username="livealice", email="alice@example.com", password="testpass123"
        )
        self.gone = User.objects.create_user(
            username="gonebob", email="bob@example.com", password="testpass123"
        )
        UserProfile.objects.get_or_create(user=self.gone)
        self.gone.soft_delete(reason="admin_delete")

    def post_action(self, action: str, pks: list[int], follow: bool = False, **extra: str) -> Any:
        return self.client.post(
            reverse(CHANGELIST),
            {"action": action, "_selected_action": [str(pk) for pk in pks], **extra},
            follow=follow,
        )


class FindTests(DeletedAccountsAdminTestBase):
    def test_lists_only_soft_deleted_accounts(self) -> None:
        self.client.force_login(self.staff)
        response = self.client.get(reverse(CHANGELIST))
        self.assertEqual(response.status_code, 200)
        listed = {user.pk for user in response.context["cl"].result_list}
        self.assertEqual(listed, {self.gone.pk})

    def test_account_page_is_read_only(self) -> None:
        self.client.force_login(self.superuser)
        url = reverse("admin:users_deleteduser_change", args=(self.gone.pk,))
        response = self.client.get(url)
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.context["has_change_permission"])
        self.assertEqual(self.client.post(url, {"username": "changed"}).status_code, 403)
        self.assertEqual(self.client.get(reverse("admin:users_deleteduser_add")).status_code, 403)
        delete_url = reverse("admin:users_deleteduser_delete", args=(self.gone.pk,))
        self.assertEqual(self.client.get(delete_url).status_code, 403)

    def test_live_account_has_no_page_here(self) -> None:
        self.client.force_login(self.superuser)
        url = reverse("admin:users_deleteduser_change", args=(self.live.pk,))
        # The admin redirects a missing object to the index with a message.
        self.assertEqual(self.client.get(url).status_code, 302)

    def test_staff_without_view_user_cannot_see_the_page(self) -> None:
        nobody = User.objects.create_user(
            username="nobody", email="nobody@example.com", password="testpass123", is_staff=True
        )
        self.client.force_login(nobody)
        self.assertEqual(self.client.get(reverse(CHANGELIST)).status_code, 403)

    def test_django_delete_selected_is_not_offered(self) -> None:
        self.client.force_login(self.superuser)
        response = self.client.get(reverse(CHANGELIST))
        choices = [
            value for value, _label in response.context["action_form"].fields["action"].choices
        ]
        self.assertNotIn("delete_selected", choices)
        self.assertIn("restore_selected", choices)
        self.assertIn("erase_selected", choices)


class ChangeImpliesViewTests(DeletedAccountsAdminTestBase):
    def test_change_user_alone_can_open_the_page_and_restore(self) -> None:
        changer = User.objects.create_user(
            username="changer", email="changer@example.com", password="testpass123", is_staff=True
        )
        changer.user_permissions.add(
            Permission.objects.get(codename="change_user", content_type__app_label="users")
        )
        self.client.force_login(changer)
        self.assertEqual(self.client.get(reverse(CHANGELIST)).status_code, 200)
        self.post_action("restore_selected", [self.gone.pk])
        self.assertFalse(User.objects.all_with_deleted().get(pk=self.gone.pk).is_deleted)


class RestoreTests(DeletedAccountsAdminTestBase):
    def test_restore_brings_the_account_back(self) -> None:
        self.client.force_login(self.staff)
        response = self.post_action("restore_selected", [self.gone.pk])
        self.assertEqual(response.status_code, 302)

        row = User.objects.get(pk=self.gone.pk)  # the default manager finds it again
        self.assertFalse(row.is_deleted)
        self.assertIsNone(row.deleted_at)
        self.assertEqual(row.deletion_reason, "")
        self.assertTrue(row.is_active)
        listed = self.client.get(reverse("admin:users_user_changelist")).context["cl"].result_list
        self.assertIn(self.gone.pk, {user.pk for user in listed})

    def test_restore_needs_change_user(self) -> None:
        viewer = User.objects.create_user(
            username="viewer", email="viewer@example.com", password="testpass123", is_staff=True
        )
        viewer.user_permissions.add(
            Permission.objects.get(codename="view_user", content_type__app_label="users")
        )
        self.client.force_login(viewer)
        self.post_action("restore_selected", [self.gone.pk])
        self.assertTrue(User.objects.all_with_deleted().get(pk=self.gone.pk).is_deleted)

    def test_model_restore_clears_the_reason(self) -> None:
        user = User.objects.all_with_deleted().get(pk=self.gone.pk)
        user.restore()
        user = User.objects.get(pk=self.gone.pk)
        self.assertEqual(user.deletion_reason, "")


class RestoreKeepsABanTests(DeletedAccountsAdminTestBase):
    """Restore puts back the is_active the account had before its soft delete
    (owner's ruling, 2026-12-15), so a banned account stays banned."""

    def make_banned_and_deleted(self) -> Any:
        banned = User.objects.create_user(
            username="bannedcarl", email="carl@example.com", password="testpass123"
        )
        banned.is_active = False
        banned.save()
        banned.soft_delete(reason="terms_violation")
        return User.objects.all_with_deleted().get(pk=banned.pk)

    def test_soft_delete_records_the_flag(self) -> None:
        self.assertIs(
            User.objects.all_with_deleted().get(pk=self.gone.pk).was_active_before_delete, True
        )
        self.assertIs(self.make_banned_and_deleted().was_active_before_delete, False)

    def test_an_account_inactive_before_its_delete_stays_inactive(self) -> None:
        banned = self.make_banned_and_deleted()
        self.client.force_login(self.staff)
        response = self.post_action("restore_selected", [banned.pk], follow=True)

        row = User.objects.get(pk=banned.pk)
        self.assertFalse(row.is_deleted)
        self.assertFalse(row.is_active)
        self.assertIsNone(row.was_active_before_delete)
        shown = [str(message) for message in response.context["messages"]]
        self.assertTrue(
            any(f"still inactive: {banned.username}" in message for message in shown), shown
        )

    def test_an_account_active_before_its_delete_comes_back_active(self) -> None:
        self.client.force_login(self.staff)
        response = self.post_action("restore_selected", [self.gone.pk], follow=True)

        row = User.objects.get(pk=self.gone.pk)
        self.assertTrue(row.is_active)
        self.assertIsNone(row.was_active_before_delete)
        shown = [str(message) for message in response.context["messages"]]
        self.assertFalse(any("still inactive" in message for message in shown), shown)

    def test_an_account_deleted_before_the_flag_existed_comes_back_active(self) -> None:
        User.objects.all_with_deleted().filter(pk=self.gone.pk).update(
            was_active_before_delete=None
        )
        User.objects.all_with_deleted().get(pk=self.gone.pk).restore()
        self.assertTrue(User.objects.get(pk=self.gone.pk).is_active)

    def test_a_second_restore_does_not_unban(self) -> None:
        banned = self.make_banned_and_deleted()
        stale = User.objects.all_with_deleted().get(pk=banned.pk)
        self.assertTrue(banned.restore())
        self.assertFalse(banned.is_active)
        self.assertFalse(stale.restore())  # e.g. a double-submitted action
        self.assertFalse(User.objects.get(pk=banned.pk).is_active)

    def test_the_history_entry_says_it_was_left_inactive(self) -> None:
        from django.contrib.admin.models import LogEntry

        banned = self.make_banned_and_deleted()
        self.client.force_login(self.staff)
        self.post_action("restore_selected", [banned.pk])
        entry = LogEntry.objects.filter(object_id=str(banned.pk)).latest("action_time")
        self.assertIn("left inactive", entry.get_change_message())

    def test_a_mixed_restore_names_only_the_inactive_ones(self) -> None:
        banned = self.make_banned_and_deleted()
        self.client.force_login(self.staff)
        response = self.post_action("restore_selected", [self.gone.pk, banned.pk], follow=True)

        self.assertTrue(User.objects.get(pk=self.gone.pk).is_active)
        self.assertFalse(User.objects.get(pk=banned.pk).is_active)
        shown = " ".join(str(message) for message in response.context["messages"])
        self.assertIn("1 of them had been deactivated", shown)
        self.gone.refresh_from_db()
        self.assertIn(banned.username, shown)
        self.assertNotIn(self.gone.username, shown)


class FindByEmailTests(DeletedAccountsAdminTestBase):
    """A keyed hash of the original email is kept at soft delete, so staff can
    find the account by the address the person gives (owner's ruling,
    2026-12-15)."""

    def search(self, term: str) -> set[int]:
        self.client.force_login(self.staff)
        response = self.client.get(reverse(CHANGELIST), {"q": term})
        return {user.pk for user in response.context["cl"].result_list}

    def test_the_original_email_finds_the_account_in_any_letter_case(self) -> None:
        self.assertEqual(self.search("bob@example.com"), {self.gone.pk})
        self.assertEqual(self.search("  BOB@Example.COM "), {self.gone.pk})

    def test_another_address_finds_nothing(self) -> None:
        self.assertEqual(self.search("rob@example.com"), set())
        # A live account's address does not reach this page either.
        self.assertEqual(self.search("alice@example.com"), set())

    def test_the_old_username_finds_nothing_and_the_placeholder_does(self) -> None:
        self.assertEqual(self.search("gonebob"), set())
        self.gone.refresh_from_db()
        self.assertEqual(self.search(self.gone.username), {self.gone.pk})
        self.assertEqual(self.search(f"deleted_user_{self.gone.pk}@"), {self.gone.pk})

    def test_the_stored_value_is_a_keyed_hash(self) -> None:
        stored = User.objects.all_with_deleted().get(pk=self.gone.pk).deleted_email_hash
        self.assertEqual(stored, deleted_email_digest("bob@example.com"))
        self.assertNotIn("bob", stored)
        for unkeyed in (hashlib.sha256, hashlib.sha1, hashlib.md5):
            self.assertNotEqual(stored, unkeyed(b"bob@example.com").hexdigest())
        with self.settings(SECRET_KEY="another-key-entirely-" + "x" * 40):
            self.assertNotEqual(stored, deleted_email_digest("bob@example.com"))

    def test_live_accounts_have_no_hash(self) -> None:
        self.assertEqual(User.objects.get(pk=self.live.pk).deleted_email_hash, "")

    def test_an_address_among_other_words_still_matches(self) -> None:
        self.assertEqual(self.search("Bob <bob@example.com>"), {self.gone.pk})

    def test_a_second_delete_after_restore_still_finds_the_real_address(self) -> None:
        user = User.objects.all_with_deleted().get(pk=self.gone.pk)
        user.restore()
        User.objects.get(pk=self.gone.pk).soft_delete(reason="user_request")
        self.assertEqual(self.search("bob@example.com"), {self.gone.pk})

    def test_a_new_real_address_replaces_the_hash_on_the_next_delete(self) -> None:
        User.objects.all_with_deleted().get(pk=self.gone.pk).restore()
        user = User.objects.get(pk=self.gone.pk)
        user.email = "robert@example.com"
        user.save()
        user.soft_delete(reason="user_request")
        self.assertEqual(self.search("robert@example.com"), {self.gone.pk})
        self.assertEqual(self.search("bob@example.com"), set())

    def test_a_hash_made_with_a_fallback_key_is_still_found(self) -> None:
        old_key = "the-old-key-" + "y" * 50
        User.objects.all_with_deleted().filter(pk=self.gone.pk).update(
            deleted_email_hash=deleted_email_digest("bob@example.com", old_key)
        )
        self.assertEqual(self.search("bob@example.com"), set())
        with self.settings(SECRET_KEY_FALLBACKS=[old_key]):
            self.assertEqual(self.search("bob@example.com"), {self.gone.pk})


class EraseTests(DeletedAccountsAdminTestBase):
    def test_first_post_shows_the_confirmation_page_and_erases_nothing(self) -> None:
        self.client.force_login(self.superuser)
        response = self.post_action("erase_selected", [self.gone.pk])
        self.assertEqual(response.status_code, 200)
        self.assertTemplateUsed(response, "admin/users/deleteduser/erase_confirmation.html")
        self.assertContains(response, "Yes, erase them")
        self.assertContains(response, 'value="erase_selected"')
        # What will go: the account and its related rows, such as the profile.
        self.gone.refresh_from_db()
        self.assertContains(response, self.gone.username)
        self.assertContains(response, "User profile")
        self.assertTrue(User.objects.all_with_deleted().filter(pk=self.gone.pk).exists())

    def test_yes_erases_the_account_and_its_rows(self) -> None:
        self.client.force_login(self.superuser)
        response = self.post_action("erase_selected", [self.gone.pk], post="yes")
        self.assertEqual(response.status_code, 302)
        self.assertFalse(User.objects.all_with_deleted().filter(pk=self.gone.pk).exists())
        self.assertFalse(UserProfile.objects.filter(user_id=self.gone.pk).exists())
        self.assertTrue(User.objects.filter(pk=self.live.pk).exists())

    def test_erase_writes_a_history_entry(self) -> None:
        from django.contrib.admin.models import DELETION, LogEntry

        self.client.force_login(self.superuser)
        self.post_action("erase_selected", [self.gone.pk], post="yes")
        entry = LogEntry.objects.get(object_id=str(self.gone.pk))
        self.assertEqual(entry.action_flag, DELETION)
        self.assertEqual(entry.user_id, self.superuser.pk)

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.cancel_subscription_now")
    def test_a_leftover_subscription_row_does_not_block_erase(
        self, cancel: mock.Mock, _configured: mock.Mock
    ) -> None:
        """SubscriptionAdmin refuses every delete; erasing still goes ahead,
        and the billing receiver cancels at Stripe."""
        Subscription.objects.create(
            user_id=self.gone.pk,
            stripe_customer_id="cus_2",
            stripe_subscription_id="sub_2",
            status="active",
        )
        self.client.force_login(self.superuser)
        confirm = self.post_action("erase_selected", [self.gone.pk])
        self.assertContains(confirm, "Yes, erase them")

        self.post_action("erase_selected", [self.gone.pk], post="yes")
        self.assertFalse(User.objects.all_with_deleted().filter(pk=self.gone.pk).exists())
        cancel.assert_called_once_with("sub_2")

    def test_erase_ignores_a_live_account_even_if_its_pk_is_posted(self) -> None:
        self.client.force_login(self.superuser)
        self.post_action("erase_selected", [self.live.pk, self.gone.pk], post="yes")
        self.assertTrue(User.objects.filter(pk=self.live.pk).exists())
        self.assertFalse(User.objects.all_with_deleted().filter(pk=self.gone.pk).exists())

    def test_staff_who_are_not_superusers_cannot_erase(self) -> None:
        self.client.force_login(self.staff)
        choices = [
            value
            for value, _label in self.client.get(reverse(CHANGELIST))
            .context["action_form"]
            .fields["action"]
            .choices
        ]
        self.assertNotIn("erase_selected", choices)
        # Posting the action directly is refused too.
        self.post_action("erase_selected", [self.gone.pk], post="yes")
        self.assertTrue(User.objects.all_with_deleted().filter(pk=self.gone.pk).exists())

    def test_erase_view_refuses_a_non_superuser_called_directly(self) -> None:
        from django.contrib.admin.sites import site
        from django.core.exceptions import PermissionDenied
        from django.test import RequestFactory

        from apps.users.models import DeletedUser

        request = RequestFactory().post("/", {"post": "yes"})
        request.user = self.staff
        model_admin = site._registry[DeletedUser]
        with self.assertRaises(PermissionDenied):
            model_admin.erase_selected(request, DeletedUser.objects.all())
        self.assertTrue(User.objects.all_with_deleted().filter(pk=self.gone.pk).exists())

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.cancel_subscription_now")
    def test_erase_does_not_call_stripe_again(
        self, cancel: mock.Mock, _configured: mock.Mock
    ) -> None:
        """soft_delete already cancelled the subscription and dropped its row,
        so the billing pre_delete receiver finds nothing to cancel."""
        paying = User.objects.create_user(
            username="payer", email="payer@example.com", password="testpass123"
        )
        Subscription.objects.create(
            user=paying, stripe_customer_id="cus_1", stripe_subscription_id="sub_1", status="active"
        )
        paying.soft_delete(reason="admin_delete")
        cancel.assert_called_once_with("sub_1")
        cancel.reset_mock()

        self.client.force_login(self.superuser)
        self.post_action("erase_selected", [paying.pk], post="yes")

        self.assertFalse(User.objects.all_with_deleted().filter(pk=paying.pk).exists())
        cancel.assert_not_called()

    def test_erase_sends_pre_delete_with_the_user_sender(self) -> None:
        """The billing receiver is connected for sender=User; erasing through
        the proxy page must still reach it."""
        from django.db.models.signals import pre_delete

        senders: list[type] = []

        def record(sender: type, **kwargs: object) -> None:
            senders.append(sender)

        pre_delete.connect(record, weak=False, dispatch_uid="test-erase-sender")
        try:
            self.client.force_login(self.superuser)
            self.post_action("erase_selected", [self.gone.pk], post="yes")
        finally:
            pre_delete.disconnect(dispatch_uid="test-erase-sender")
        self.assertIn(User, senders)
