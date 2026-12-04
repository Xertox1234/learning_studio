"""`drop_legacy_forum_tables` drops only what the old forum left behind."""

from __future__ import annotations

from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.db import connection
from django.db.migrations.recorder import MigrationRecorder
from django.test import TestCase

LEGACY = ('forum_integration_trustlevel', 'forum_conversation_post', 'community_studygroup')


def table_names() -> set[str]:
    with connection.cursor() as cursor:
        return set(connection.introspection.table_names(cursor))


def run(*args: str) -> str:
    out = StringIO()
    call_command('drop_legacy_forum_tables', *args, stdout=out)
    return out.getvalue()


class DropLegacyForumTablesTests(TestCase):
    def setUp(self) -> None:
        with connection.cursor() as cursor:
            for name in LEGACY:
                cursor.execute(f'CREATE TABLE {name} (id integer)')
        MigrationRecorder.Migration.objects.create(app='forum_integration', name='0001_initial')

    def test_nothing_to_do_on_a_clean_database(self) -> None:
        with connection.cursor() as cursor:
            for name in LEGACY:
                cursor.execute(f'DROP TABLE {name}')
        MigrationRecorder.Migration.objects.filter(app='forum_integration').delete()
        self.assertIn('No legacy forum tables found', run())

    def test_without_confirm_it_lists_and_drops_nothing(self) -> None:
        output = run()
        for name in LEGACY:
            self.assertIn(name, output)
        self.assertIn('Nothing was dropped', output)
        self.assertTrue(set(LEGACY) <= table_names())

    def test_confirm_drops_legacy_tables_and_nothing_else(self) -> None:
        before = table_names()
        run('--confirm')
        after = table_names()
        self.assertEqual(before - after, set(LEGACY))
        self.assertFalse(
            MigrationRecorder.Migration.objects.filter(app='forum_integration').exists()
        )

    def test_a_table_an_installed_model_uses_is_kept(self) -> None:
        in_use = LEGACY[0]
        real = connection.introspection.django_table_names()
        with patch.object(
            connection.introspection, 'django_table_names', return_value=[*real, in_use]
        ):
            output = run('--confirm')
        self.assertNotIn(in_use, output)
        self.assertIn(in_use, table_names())
        self.assertFalse(set(LEGACY[1:]) & table_names())

    def test_stale_migration_records_go_even_when_the_tables_are_gone(self) -> None:
        with connection.cursor() as cursor:
            for name in LEGACY:
                cursor.execute(f'DROP TABLE {name}')
        self.assertIn('1 migration record(s)', run())
        run('--confirm')
        self.assertFalse(
            MigrationRecorder.Migration.objects.filter(app='forum_integration').exists()
        )
