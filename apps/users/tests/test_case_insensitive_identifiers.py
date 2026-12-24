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

    def test_a_soft_deleted_account_keeps_its_username(self) -> None:
        self.bob.soft_delete()
        with self.assertRaises(IntegrityError), transaction.atomic():
            User.objects.create_user(username="Bob", email="other@example.com")


class CaseClashReportTests(TestCase):
    """0018 reports accounts that already clash and changes none of them."""

    def _run_check(self) -> None:
        name = "0018_case_insensitive_identifiers"
        migration = importlib.import_module(f"apps.users.migrations.{name}")
        # Historical models from just before the constraints, as on a real run.
        state = MigrationLoader(connection).project_state(("users", "0017_mark_lesson_tour_seen"))
        migration.refuse_case_clashes(state.apps, connection.schema_editor())

    def test_no_clash_passes(self) -> None:
        User.objects.create_user(username="bob", email="bob@example.com")
        User.objects.create_user(username="ann", email="ann@example.com")
        self._run_check()

    def test_clashes_are_reported_by_id_and_left_alone(self) -> None:
        # The test's transaction puts the indexes back.
        with connection.cursor() as cursor:
            cursor.execute("DROP INDEX user_username_ci_unique")
            cursor.execute("DROP INDEX user_email_ci_unique")
        deleted = User.objects.create_user(username="sam", email="sam@example.com")
        deleted.soft_delete()
        sam = User.objects.create_user(username="Sam", email="sam2@example.com")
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
