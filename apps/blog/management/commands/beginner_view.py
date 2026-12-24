"""``manage.py beginner_view <file>``: a lesson as a beginner meets it, or the marks for one.

``--out`` writes one Markdown part per scored card, none of them holding the answer to
the card it asks. ``--mark`` marks a file of answers. The database is not used.
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError, CommandParser

from apps.blog.course_import.beginner import learner_parts, mark, read_cards_file, read_object


class Command(BaseCommand):
    help = (
        "Write a lesson or question pool file as a beginner meets it, in parts that "
        "hide each answer until the next part, or mark a beginner's answers."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("file", type=Path, help="a lesson or pool file of a course")
        action = parser.add_mutually_exclusive_group(required=True)
        action.add_argument("--out", type=Path, help="write part-01.md and so on into this folder")
        action.add_argument(
            "--mark",
            type=Path,
            help="a JSON file of answers keyed by card position; exits 1 if any is wrong",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        try:
            data = read_cards_file(options["file"])
            if options["mark"] is not None:
                lines = mark(data, read_object(options["mark"]))
            else:
                self._write_parts(learner_parts(data), options["out"])
                return
        except (OSError, ValueError) as error:
            raise CommandError(str(error)) from None
        if lines:
            self.stdout.write("\n".join(lines))
            sys.exit(1)
        self.stdout.write("Every answer is right.")

    def _write_parts(self, parts: list[str], target: Path) -> None:
        if any(target.glob("part-*.md")):
            raise ValueError(f"{target} already has part files; give a new or empty folder")
        target.mkdir(parents=True, exist_ok=True)
        for number, part in enumerate(parts, start=1):
            (target / f"part-{number:02d}.md").write_text(part + "\n", encoding="utf-8")
        noun = "part" if len(parts) == 1 else "parts"
        self.stdout.write(f"{len(parts)} {noun} written to {target}")
