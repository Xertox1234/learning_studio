"""Usernames and emails are unique ignoring case, in the database itself."""

import importlib

from django.contrib.auth import get_user_model
from django.db import IntegrityError, connection, transaction
from django.db.migrations.loader import MigrationLoader
from django.test import TestCase

User = get_user_model()


class CaseInsensitiveConstraintTests(TestCase):
    def setUp(self) -> None:
        self.bob = User.objects.create_user(username="bob", email="bob@example.com")

    def test_a_username_in_another_case_is_refused(self) -> None:
        with self.assertRaises(IntegrityError), transaction.atomic():
            User.objects.create_user(username="Bob", email="other@example.com")

    def test_an_email_in_another_case_is_refused(self) -> None:
        with self.assertRaises(IntegrityError), transaction.atomic():
            User.objects.create_user(username="other", email="BOB@example.com")

    def test_a_soft_deleted_account_counts_under_its_placeholder(self) -> None:
        self.bob.soft_delete()
        self.bob.refresh_from_db()
        with self.assertRaises(IntegrityError), transaction.atomic():
            User.objects.create_user(username=self.bob.username.upper(), email="new@example.com")
        # Its old username is free again, in any case.
        User.objects.create_user(username="Bob", email="other@example.com")


class CaseClashReportTests(TestCase):
    """0019 reports accounts that already clash and changes none of them."""

    def _run(self, name: str, function: str) -> None:
        migration = importlib.import_module(f"apps.users.migrations.{name}")
        # Historical models from just before the constraints, as on a real run.
        state = MigrationLoader(connection).project_state(
            ("users", "0018_anonymise_deleted_usernames")
        )
        getattr(migration, function)(state.apps, connection.schema_editor())

    def _run_check(self) -> None:
        self._run("0019_case_insensitive_identifiers", "refuse_case_clashes")

    def _drop_indexes(self) -> None:
        # The test's transaction puts them back.
        with connection.cursor() as cursor:
            cursor.execute("DROP INDEX user_username_ci_unique")
            cursor.execute("DROP INDEX user_email_ci_unique")

    def test_no_clash_passes(self) -> None:
        User.objects.create_user(username="bob", email="bob@example.com")
        User.objects.create_user(username="ann", email="ann@example.com")
        self._run_check()

    def test_clashes_are_reported_by_id_and_left_alone(self) -> None:
        self._drop_indexes()
        deleted = User.objects.create_user(username="sam", email="sam@example.com")
        deleted.soft_delete()
        deleted.refresh_from_db()
        sam = User.objects.create_user(username=deleted.username.upper(), email="sam2@example.com")
        pat = User.objects.create_user(username="pat@work.example", email="pat@example.com")
        pat2 = User.objects.create_user(username="pat2", email="Pat@Example.com")
        before = list(User.objects.all_with_deleted().order_by("pk").values())

        with self.assertRaises(RuntimeError) as caught:
            self._run_check()

        report = str(caught.exception)
        self.assertIn(f"username: account ids {deleted.pk}, {sam.pk}", report)
        self.assertIn(f"email: account ids {pat.pk}, {pat2.pk}", report)
        self.assertNotIn("@", report)
        self.assertEqual(list(User.objects.all_with_deleted().order_by("pk").values()), before)

    def test_0018_clears_a_clash_with_a_deleted_account(self) -> None:
        self._drop_indexes()
        deleted = User.objects.create_user(username="sam", email="sam@example.com")
        deleted.soft_delete()
        # As an account deleted before 0018 was stored.
        User.objects.all_with_deleted().filter(pk=deleted.pk).update(username="sam")
        User.objects.create_user(username="Sam", email="sam2@example.com")
        with self.assertRaises(RuntimeError):
            self._run_check()

        self._run("0018_anonymise_deleted_usernames", "anonymise_deleted_usernames")
        self._run_check()
