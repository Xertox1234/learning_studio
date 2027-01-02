"""``manage.py reshape_lesson <lesson file> --keep 1,2,4,7``: a lesson's cards in a new order.

Keeps the cards named, in the order given, and gives both tutors' voice files the new
card numbers, dropping the lines of cards that have gone. No card is reworded. The
database is not used; check the result with ``check_reshape``.

A card is counted as the learner and the voice files count it: a heading with the
reading under it is one card, and moves or goes as a whole.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError, CommandParser

from apps.blog.course_import.reshape import (
    as_text,
    cards_of,
    joined,
    keep_problems,
    renumber,
    reorder,
    screens,
    voice_files,
)


def read(path: Path) -> tuple[dict[str, Any], str]:
    """A course file's data and its text. Raises ``CommandError`` if it cannot be read."""
    try:
        raw = path.read_text(encoding="utf-8")
        data = json.loads(raw)
    except (OSError, ValueError) as error:
        raise CommandError(f"{path}: {error}") from error
    if not isinstance(data, dict):
        raise CommandError(f"{path}: not a course file")
    return data, raw


class Command(BaseCommand):
    help = (
        "Keep the named cards of a lesson file, in the order given, and renumber what the "
        "tutors say on them. The first and last cards stay where they are. A heading with "
        "the reading under it counts as one card."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("lesson", type=Path, help="a file in <course>/lessons/")
        parser.add_argument("--keep", required=True, help="old card numbers, e.g. 1,2,4,7")
        parser.add_argument("--dry-run", action="store_true", help="show it, write nothing")

    def handle(self, *args: Any, **options: Any) -> None:
        lesson: Path = options["lesson"].resolve()
        data, raw = read(lesson)
        cards = data.get("cards")
        if lesson.parent.name != "lessons" or not isinstance(cards, list):
            raise CommandError(f"{lesson}: not a lesson file")
        try:
            keep = [int(number) for number in options["keep"].split(",")]
        except ValueError as error:
            raise CommandError(f"--keep takes card numbers with commas between: {error}") from error
        shown = screens(cards)
        problems = keep_problems(len(shown), keep)
        if problems:
            raise CommandError("; ".join(problems))

        kept = reorder(shown, keep)
        merged = joined(kept)
        if merged:
            raise CommandError(
                "; ".join(
                    f"cards {place - 1} and {place} would become one card: the second is "
                    "reading with no heading, and the first is reading too"
                    for place in merged
                )
            )
        to_write = [(lesson, as_text({**data, "cards": cards_of(kept)}, like=raw))]
        self.stdout.write(f"{lesson.name}: {len(shown)} → {len(keep)} cards")
        for tutor, path in voice_files(lesson):
            if not path.is_file():
                self.stdout.write(f"{tutor}: no voice file at {path}")
                continue
            voice, voice_raw = read(path)
            lines = voice.get("lines")
            if not isinstance(lines, list):
                raise CommandError(f"{path}: it has no lines")
            kept, dropped = renumber(lines, keep)
            for line in dropped:
                self.stdout.write(
                    f"{tutor}: dropped card {line.get('card')} {line.get('when')}: "
                    f"{line.get('say')}"
                )
            to_write.append((path, as_text({**voice, "lines": kept}, like=voice_raw)))

        if options["dry_run"]:
            self.stdout.write("Dry run: nothing was written.")
            return
        for path, text in to_write:
            path.write_text(text, encoding="utf-8")
