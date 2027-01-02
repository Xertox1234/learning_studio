"""``manage.py check_sessions``: whether the practice sessions in git can be played.

Exits 1 when one can't. The database is not used.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError, CommandParser

from apps.blog.practice_sessions import read_script


class Command(BaseCommand):
    help = "Check the script and pictures of every practice session, and list each problem."

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument(
            "folder",
            type=Path,
            nargs="?",
            default=Path(settings.BASE_DIR) / "content" / "practice",
            help="the folder of sessions; content/practice unless given",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        root: Path = options["folder"]
        folders = sorted(path for path in root.glob("*") if path.is_dir())
        if not folders:
            raise CommandError(f"There are no sessions in {root}.")
        problems = [problem for folder in folders for problem in read_script(folder)[1]]
        if problems:
            raise CommandError("\n".join(str(problem) for problem in problems))
        count = len(folders)
        self.stdout.write("1 session is fine." if count == 1 else f"{count} sessions are fine.")
