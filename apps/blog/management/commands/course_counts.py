"""``manage.py course_counts <course_dir>``: lesson length, quiz coverage and pool size.

Exits 1 when a chapter falls short. The database is not used.
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError, CommandParser

from apps.blog.course_import.counts import chapter_shortfalls
from apps.blog.course_import.files import read_course
from apps.blog.course_import.pool import read_pool


class Command(BaseCommand):
    help = (
        "Count what a finished course needs in each chapter: cards per lesson, the skills "
        "the chapter quiz asks and pool items per skill. Exits 1 on any shortfall."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("course_dir", type=Path, help="e.g. content/courses/sample-html")
        parser.add_argument("--chapter", help="count only the chapter with this key")

    def handle(self, *args: Any, **options: Any) -> None:
        course_dir = options["course_dir"]
        course, lessons, problems = read_course(course_dir)
        pool, pool_problems = read_pool(course_dir, course.chapters if course is not None else None)
        problems += pool_problems
        if course is None or problems:
            listed = "\n".join(str(problem) for problem in problems)
            raise CommandError(
                f"{listed}\nNothing was counted: get the dry run clean first "
                "(import_course --dry-run)."
            )

        chapters = course.chapters
        key = options["chapter"]
        if key is not None:
            chapters = [chapter for chapter in chapters if chapter.key == key]
            if not chapters:
                known = ", ".join(sorted(chapter.key for chapter in course.chapters)) or "none"
                raise CommandError(f"{key!r} is not a chapter key of the course (keys: {known})")

        pools = {spec.chapter: spec for spec in pool}
        short = False
        for chapter in chapters:
            shortfalls = chapter_shortfalls(chapter, lessons, pools.get(chapter.key))
            if shortfalls:
                short = True
                self.stdout.write(f"{chapter.key}:")
                for line in shortfalls:
                    self.stdout.write(f"  {line}")
        if short:
            sys.exit(1)
        self.stdout.write("Every count is met.")
