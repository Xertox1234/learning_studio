"""``manage.py load_session <session folder> <recordings folder>``: save a practice session."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError, CommandParser

from apps.blog.course_import.importer import ImportProblems
from apps.blog.course_import.sessions import load_session


class Command(BaseCommand):
    help = (
        "Save a practice session from its script and its recordings (see "
        "content/practice/README.md). A new one is not in use until it is switched on in "
        "Wagtail. Running it again replaces the script."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("session", type=Path, help="e.g. content/practice/moon-cafe")
        parser.add_argument("recordings", type=Path, help="with a folder for each character")
        parser.add_argument(
            "--dry-run", action="store_true", help="check everything, writing nothing"
        )

    def handle(self, *args: Any, **options: Any) -> None:
        self.stdout.write(f"Database: {settings.DATABASES['default']['NAME']}")
        self.stdout.flush()
        try:
            session, count = load_session(
                options["session"], options["recordings"], dry_run=options["dry_run"]
            )
        except ImportProblems as error:
            for problem in error.problems:
                self.stderr.write(str(problem))
            number = len(error.problems)
            noun = "problem" if number == 1 else "problems"
            raise CommandError(f"{number} {noun}; nothing was written.") from None
        if options["dry_run"]:
            self.stdout.write(
                f"Session {session.slug}: {count} lines are fine. Nothing was written."
            )
            return
        state = "in use" if session.in_use else "not in use yet: switch it on in Wagtail"
        self.stdout.write(f"Session {session.slug}: {count} lines saved; {state}.")
