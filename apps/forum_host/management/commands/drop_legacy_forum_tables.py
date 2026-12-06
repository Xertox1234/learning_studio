"""Drop the tables the django-machina forum left behind.

The machina forum and its companion apps were removed from INSTALLED_APPS, so
`migrate` no longer knows their tables. A database that ran the old forum
still has them, with foreign keys to users that can block deleting a user.
A database created after the removal has none, and this command does nothing.

Without --confirm it only lists what it would drop. Tables are matched by
name: every table that starts with a removed app's label and belongs to no
installed model, so read the list before confirming. A copy named, say,
`forum_conversation_post_backup` matches too. The drop uses CASCADE, so views
and foreign keys that depend on a listed table go with it.
"""

from typing import Any

from django.core.management.base import BaseCommand, CommandParser
from django.db import connection, transaction
from django.db.migrations.recorder import MigrationRecorder

# App labels of the removed apps: machina's own, and this project's three.
LEGACY_APP_LABELS: tuple[str, ...] = (
    "forum",
    "forum_conversation",
    "forum_attachments",
    "forum_polls",
    "forum_member",
    "forum_permission",
    "forum_tracking",
    "forum_integration",
    "community",
)


def find_legacy_tables() -> list[str]:
    """Tables named for a removed app that no installed model uses."""
    in_use = set(connection.introspection.django_table_names())
    with connection.cursor() as cursor:
        existing = connection.introspection.table_names(cursor)
    prefixes = tuple(f"{label}_" for label in LEGACY_APP_LABELS)
    return sorted(name for name in existing if name.startswith(prefixes) and name not in in_use)


class Command(BaseCommand):
    help = (
        "List the tables left by the removed django-machina forum; "
        "drop them, permanently, with --confirm."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument(
            "--confirm",
            action="store_true",
            help="Drop the tables. The old forum data cannot be recovered afterwards.",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        tables = find_legacy_tables()
        records = MigrationRecorder.Migration.objects.filter(app__in=LEGACY_APP_LABELS)
        # An unmigrated database has no django_migrations table to count in.
        has_records_table = MigrationRecorder(connection).has_table()
        record_count = records.count() if has_records_table else 0
        if not tables and not record_count:
            self.stdout.write("No legacy forum tables found.")
            return

        for name in tables:
            self.stdout.write(name)

        if not options["confirm"]:
            self.stdout.write(
                f"{len(tables)} legacy table(s) and {record_count} migration "
                "record(s) found. Nothing was dropped. Every table above goes, "
                "with any view or foreign key that depends on it: check the "
                "list, back up the database outside these names, then rerun "
                "with --confirm."
            )
            return

        with transaction.atomic():
            with connection.cursor() as cursor:
                for name in tables:
                    cursor.execute(
                        f"DROP TABLE IF EXISTS {connection.ops.quote_name(name)} CASCADE"
                    )
            if has_records_table:
                records.delete()

        self.stdout.write(
            self.style.SUCCESS(
                f"Dropped {len(tables)} legacy table(s) and removed "
                f"{record_count} migration record(s)."
            )
        )
