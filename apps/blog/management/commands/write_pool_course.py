"""``manage.py write_pool_course <course_dir> <target>``: a course made of the question pool.

``scripts/check-course.sh --pool`` imports the result into its throwaway database, so the
pool's cards are played in the browser. The target must have no ``lessons`` folder yet.
The database is not used.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError, CommandParser

from apps.blog.course_import.pool import write_pool_course


class Command(BaseCommand):
    help = (
        "Write a course folder with one lesson per question pool file, "
        "for scripts/check-course.sh --pool."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("course_dir", type=Path, help="e.g. content/courses/sample-html")
        parser.add_argument(
            "target", type=Path, help="where to write the course; must have no lessons folder"
        )

    def handle(self, *args: Any, **options: Any) -> None:
        target = options["target"]
        try:
            count = write_pool_course(options["course_dir"], target)
        except (OSError, ValueError) as error:
            raise CommandError(str(error)) from None
        noun = "lesson" if count == 1 else "lessons"
        self.stdout.write(f"{count} pool {noun} written to {target}")
