"""``manage.py check_reshape <course_dir>``: what changed in each lesson since a git ref.

For every lesson whose cards or tutor lines differ from ``--base`` (``origin/main``): its
old and new order, each rule of a reshaped lesson that it breaks, and each tutor line
that has new words, which is a line to record again. Exits 1 on a broken rule. New words
break no rule. The database is not used.

Cards are counted as the learner and the voice files count them: a heading with the
reading under it is one card, so reading taken out of its card is a reworded card.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand, CommandError, CommandParser

from apps.blog.course_import import reshape
from apps.blog.course_import.reshape import (
    Line,
    changed_lines,
    order_of,
    screens,
    shape_problems,
    spoken,
    voice_files,
)


def _data(text: str | None) -> dict[str, Any] | None:
    if text is None:
        return None
    try:
        data = json.loads(text)
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


def _lines(data: dict[str, Any]) -> list[Line]:
    lines = data.get("lines")
    return lines if isinstance(lines, list) else []


class Command(BaseCommand):
    help = (
        "Compare a course's lessons and voice files with a git ref: cards removed and "
        "moved, rules broken, and tutor lines with new words. Exits 1 on a broken rule."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("course_dir", type=Path, help="e.g. content/courses/html")
        parser.add_argument("--chapter", help="check only the lessons of this chapter")
        parser.add_argument("--base", default="origin/main", help="the git ref to compare with")

    def handle(self, *args: Any, **options: Any) -> None:
        course: Path = options["course_dir"].resolve()
        base: str = options["base"]
        if base.startswith("-"):
            raise CommandError("--base takes a branch, tag or commit, not an option")
        if not (course / "lessons").is_dir():
            raise CommandError(f"{course}: it has no lessons folder")
        problems = 0
        blocks = 0
        totals: dict[str, list[int]] = {}
        for lesson in sorted((course / "lessons").glob("*.json")):
            new = _data(lesson.read_text(encoding="utf-8"))
            if new is None:
                raise CommandError(f"{lesson}: it cannot be read")
            if options["chapter"] and new.get("chapter") != options["chapter"]:
                continue
            block = self._lesson(lesson, new, base, totals)
            if block:
                blocks += 1
                problems += sum(line.startswith("  problem: ") for line in block)
                self.stdout.write("\n".join(block))

        if not blocks:
            self.stdout.write(f"Nothing has changed since {base}.")
        elif not totals:
            self.stdout.write("No line has new words.")
        else:
            self.stdout.write("Lines with new words, to record again:")
            for tutor, (count, characters) in totals.items():
                noun = "line" if count == 1 else "lines"
                self.stdout.write(f"  {tutor}: {count} {noun}, {characters} characters")
        if problems:
            noun = "problem" if problems == 1 else "problems"
            raise CommandError(f"{problems} {noun}")

    def _lesson(
        self, lesson: Path, new: dict[str, Any], base: str, totals: dict[str, list[int]]
    ) -> list[str]:
        """The lines to print for one lesson: none when nothing in it has changed."""
        number = lesson.name.split("-", 1)[0]
        old = _data(reshape.old_version(base, lesson))
        if old is None:
            return [f"{number}: new"]
        old_cards, new_cards = screens(old.get("cards") or []), screens(new.get("cards") or [])
        found: list[str] = []
        if old_cards != new_cards:
            # A lesson nobody has touched is held to no rule: most were written before them.
            found = [
                f"  problem: {problem}"
                for problem in shape_problems(
                    old_cards, new_cards, is_chapter_quiz=bool(new.get("is_chapter_quiz"))
                )
            ]
        order = order_of(old_cards, new_cards)
        if order is not None:
            found += self._voices(lesson, base, order, totals)
        if old_cards == new_cards and not found:
            return []
        listed = ", ".join(str(n) for n in order) if order is not None else "cannot be told"
        return [f"{number}: {len(old_cards)} → {len(new_cards)} cards, order {listed}", *found]

    def _voices(
        self, lesson: Path, base: str, order: list[int], totals: dict[str, list[int]]
    ) -> list[str]:
        found: list[str] = []
        for tutor, path in voice_files(lesson):
            old = _data(reshape.old_version(base, path))
            if old is None:
                continue
            new = _data(path.read_text(encoding="utf-8")) if path.is_file() else None
            if new is None:
                found.append(f"  problem: {tutor}'s voice file has gone or cannot be read")
                continue
            rewritten, problems = changed_lines(_lines(old), _lines(new), order)
            found += [f"  problem: {tutor}: {problem}" for problem in problems]
            for before, after in rewritten:
                characters = len(spoken(str(after.get("say"))))
                total = totals.setdefault(tutor, [0, 0])
                total[0] += 1
                total[1] += characters
                found += [
                    f"  {tutor}, card {after.get('card')} {after.get('when')}, "
                    f"{characters} characters",
                    f"    was: {before.get('say')}",
                    f"    now: {after.get('say')}",
                ]
        return found
