"""A soft-deleted account loses its username, which is then free again.

The choice (2026-12-24): the old username is not reserved, as the old email
is not. Sign-up's side of it is in apps/api/tests/test_signup_identifiers.py,
what the forum shows in apps/forum_host/tests/test_public_reading.py.
"""

import importlib

from django.contrib.auth import get_user_model
from django.db import connection
from django.db.migrations.loader import MigrationLoader
from django.test import TestCase
from wagtail_forum.models import ForumProfile

User = get_user_model()

PLACEHOLDER = r"^deleted_user_[0-9a-f]{16}$"


class DeletedUsernameTests(TestCase):
    def setUp(self) -> None:
        self.user = User.objects.create_user(username="john.smith.1987", email="j@example.com")

    def test_soft_delete_replaces_the_username(self) -> None:
        self.user.soft_delete()
        self.user.refresh_from_db()
        self.assertRegex(self.user.username, PLACEHOLDER)

    def test_no_account_can_hold_the_placeholder_beforehand(self) -> None:
        # A name built from the id could be registered to block the deletion.
        User.objects.create_user(username=f"deleted_user_{self.user.pk}", email="x@example.com")
        self.user.soft_delete()
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_deleted)

    def test_no_account_can_hold_the_placeholder_email_beforehand(self) -> None:
        User.objects.create_user(
            username="blocker", email=f"deleted_user_{self.user.pk}@deleted.local"
        )
        self.user.soft_delete()
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_deleted)

    def test_restore_and_a_new_owner_of_the_name_live_side_by_side(self) -> None:
        self.user.soft_delete()
        new = User.objects.create_user(username="John.Smith.1987", email="new@example.com")
        self.user.refresh_from_db()
        self.assertTrue(self.user.restore())
        self.assertEqual(User.objects.get(username__iexact="john.smith.1987"), new)


class EarlierDeletionsMigrationTests(TestCase):
    """0018 does the same for accounts deleted before the change."""

    def test_only_deleted_accounts_are_renamed(self) -> None:
        old = [
            User.objects.create_user(username=f"old{n}", email=f"old{n}@example.com")
            for n in range(2)
        ]
        live = User.objects.create_user(username="live", email="live@example.com")
        for user in (*old, live):
            ForumProfile.objects.update_or_create(
                user=user, defaults={"display_name": user.username}
            )
        User.objects.filter(pk__in=[user.pk for user in old]).update(is_deleted=True)

        name = "0018_anonymise_deleted_usernames"
        migration = importlib.import_module(f"apps.users.migrations.{name}")
        state = MigrationLoader(connection).project_state(("users", name))
        migration.anonymise_deleted_usernames(state.apps, connection.schema_editor())

        for user in old:
            user.refresh_from_db()
            self.assertRegex(user.username, PLACEHOLDER)
            self.assertEqual(ForumProfile.objects.get(user_id=user.pk).display_name, "")
        self.assertNotEqual(old[0].username, old[1].username)
        live.refresh_from_db()
        self.assertEqual(live.username, "live")
        self.assertEqual(ForumProfile.objects.get(user=live).display_name, "live")
