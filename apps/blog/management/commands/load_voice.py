"""``manage.py load_voice <words file> <recordings folder>``: save what the tutor says."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError, CommandParser

from apps.blog.course_import.importer import ImportProblems
from apps.blog.course_import.voices import load_voice


class Command(BaseCommand):
    help = (
        "Save a lesson's voice from its words and their recordings "
        "(see content/courses/README.md). Running it again replaces that tutor's lines."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("words", type=Path, help="e.g. content/courses/html/voice/01-x.json")
        parser.add_argument("recordings", type=Path, help="the folder with the MP3 files")
        parser.add_argument(
            "--dry-run", action="store_true", help="check everything, writing nothing"
        )

    def handle(self, *args: Any, **options: Any) -> None:
        self.stdout.write(f"Database: {settings.DATABASES['default']['NAME']}")
        self.stdout.flush()
        try:
            voice, count = load_voice(
                options["words"], options["recordings"], dry_run=options["dry_run"]
            )
        except ImportProblems as error:
            for problem in error.problems:
                self.stderr.write(str(problem))
            number = len(error.problems)
            noun = "problem" if number == 1 else "problems"
            raise CommandError(f"{number} {noun}; nothing was written.") from None
        if options["dry_run"]:
            self.stdout.write(f"Voice {voice.slug}: {count} lines are fine. Nothing was written.")
        else:
            self.stdout.write(f"Voice {voice.slug}: {count} lines saved.")
