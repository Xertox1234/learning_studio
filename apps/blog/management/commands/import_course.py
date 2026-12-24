"""``manage.py import_course <dir>``: create or update a course from its files."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError, CommandParser

from apps.blog.course_import.importer import ImportProblems, ImportReport, import_course

HEADINGS = (
    ("created", "Created"),
    ("updated", "Updated"),
    ("unchanged", "Unchanged"),
    ("refused", "Refused"),
    ("orphaned", "Orphaned"),
    ("kept", "Kept"),
)


class Command(BaseCommand):
    help = (
        "Create or update a course and its lesson drafts from a course folder "
        "(see content/courses/README.md). Nothing is ever deleted."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("course_dir", type=Path, help="e.g. content/courses/sample-html")
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="check everything and say what would happen, writing nothing",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        # Said first, before any problem, so the owner knows which database this is.
        self.stdout.write(f"Database: {settings.DATABASES['default']['NAME']}")
        self.stdout.flush()  # or a pipe shows the problems (stderr) above it
        try:
            report = import_course(options["course_dir"], dry_run=options["dry_run"])
        except ImportProblems as error:
            for problem in error.problems:
                self.stderr.write(str(problem))
            count = len(error.problems)
            noun = "problem" if count == 1 else "problems"
            raise CommandError(f"{count} {noun}; nothing was written.") from None
        self._print_report(report)
        if options["dry_run"]:
            self.stdout.write("Dry run: nothing was written.")

    def _print_report(self, report: ImportReport) -> None:
        for field, heading in HEADINGS:
            lines = getattr(report, field)
            if not lines:
                continue
            self.stdout.write(f"{heading}:")
            for line in lines:
                self.stdout.write(f"  {line}")
