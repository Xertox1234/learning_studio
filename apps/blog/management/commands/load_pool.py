"""``manage.py load_pool <course_dir>``: put a course's question pool in the database."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError, CommandParser

from apps.blog.course_import.importer import ImportProblems
from apps.blog.course_import.load_pool import load_pool


class Command(BaseCommand):
    help = (
        "Load the question pool of a course that is already imported, for practice. Run it "
        "again after the pool files change: a question taken out is retired, never deleted."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("course_dir", type=Path, help="e.g. content/courses/html")
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="check everything and say what would happen, writing nothing",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        self.stdout.write(f"Database: {settings.DATABASES['default']['NAME']}")
        self.stdout.flush()  # or a pipe shows the problems (stderr) above it
        try:
            report = load_pool(options["course_dir"], dry_run=options["dry_run"])
        except ImportProblems as error:
            for problem in error.problems:
                self.stderr.write(str(problem))
            raise CommandError("Nothing was written.") from None
        self.stdout.write(
            f"Questions: {report.added} added, {report.updated} updated, "
            f"{report.unchanged} unchanged, {report.retired} retired."
        )
        if options["dry_run"]:
            self.stdout.write("Dry run: nothing was written.")
