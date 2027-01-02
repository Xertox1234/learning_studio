"""Giving a lesson's cards a new order, together with what the tutors say on them.

A lesson is reshaped by removing and moving cards, never by rewording one: a tutor's
recorded line is tied to the words on its card, and a voice file names a card by its
number. So the cards and both voice files change in one step (``reorder``, ``renumber``),
and the result is compared with the lesson as it was (``shape_problems``,
``changed_lines``). Nothing here reads the database.

A card here is a screen of the lesson, as the learner and the voice files count them: a
question or a puzzle, or a heading with the reading under it (``screens``). A lesson
file lists the blocks of that reading one by one, so a file is turned into screens
first and back into blocks after (``cards_of``).
"""

from __future__ import annotations

import json
import re
import subprocess  # nosec B404
from collections import Counter
from pathlib import Path
from typing import Any

from apps.blog.lesson_voices import OWN_CARD

Card = dict[str, Any]
Line = dict[str, Any]

TYPED = "fill_blank_code"
# A screen of reading. No block of a lesson has this type.
READING = "reading"
MAX_TYPED = 2
MAX_GAPS = 3

# "Alto" and "Joe", with the folder under the course's voice/ that holds each one's words.
TUTOR_FOLDERS = (("Alto", ""), ("Joe", "joe"))

_MARK = re.compile(r"\{[^|}]+\|([^}]+)\}")


def screens(cards: list[Card]) -> list[Card]:
    """A lesson file's cards as the screens the learner goes through.

    A question or a puzzle is a screen of its own, given as it is. Reading is grouped as
    ``lesson_cards`` groups a saved lesson: a heading starts a screen, and the reading
    after it joins that screen until the next question or puzzle. Such a screen is
    ``{"type": "reading", "blocks": [...]}``.
    """
    shown: list[Card] = []
    reading = False
    for card in cards:
        alone = card.get("type") in OWN_CARD
        if alone:
            shown.append(card)
        elif card.get("type") == "heading" or not reading:
            shown.append({"type": READING, "blocks": [card]})
        else:
            shown[-1]["blocks"].append(card)
        reading = not alone
    return shown


def cards_of(shown: list[Card]) -> list[Card]:
    """The cards of a lesson file whose screens are ``shown``: what ``screens`` undoes."""
    return [
        card
        for screen in shown
        for card in (screen["blocks"] if screen.get("type") == READING else [screen])
    ]


def joined(shown: list[Card]) -> list[int]:
    """The places, from 1, of screens that would join the screen before them in a file.

    Reading with no heading of its own joins the reading before it, so it can stand only
    after a question or a puzzle, or first.
    """
    return [
        place
        for place, (before, screen) in enumerate(zip(shown, shown[1:]), start=2)
        if before.get("type") == READING
        and screen.get("type") == READING
        and screen["blocks"][0].get("type") != "heading"
    ]


def keep_problems(count: int, keep: list[int]) -> list[str]:
    """What is wrong with a list of card numbers to keep, for a lesson of ``count`` cards."""
    if not keep:
        return ["no cards are listed"]
    problems = [
        f"there is no card {number}: the lesson has {count}"
        for number in dict.fromkeys(keep)
        if not 1 <= number <= count
    ]
    problems += [
        f"card {number} is listed twice" for number, times in Counter(keep).items() if times > 1
    ]
    if problems:
        return problems
    if keep[0] != 1:
        problems.append("the first card, 1, must stay first")
    if keep[-1] != count:
        problems.append(f"the last card, {count}, must stay last")
    return problems


def reorder(cards: list[Card], keep: list[int]) -> list[Card]:
    """The cards numbered in ``keep``, counted from 1, in that order."""
    problems = keep_problems(len(cards), keep)
    if problems:
        raise ValueError("; ".join(problems))
    return [cards[number - 1] for number in keep]


def renumber(lines: list[Line], keep: list[int]) -> tuple[list[Line], list[Line]]:
    """A voice file's lines for the new order: those kept, and those whose card has gone.

    A kept line gets its card's new number. Kept lines are sorted by card, and the lines
    of one card stay in the order they were in. A line for no card is kept as it is.
    """
    new_number = {old: new for new, old in enumerate(keep, start=1)}
    kept: list[Line] = []
    dropped: list[Line] = []
    for line in lines:
        if "card" not in line:
            kept.append(line)
        elif line["card"] in new_number:
            kept.append({**line, "card": new_number[line["card"]]})
        else:
            dropped.append(line)
    kept.sort(key=lambda line: line.get("card", 0))
    return kept, dropped


def _matches(old: list[Card], new: list[Card]) -> list[int | None]:
    """For each new card the number of the old card it is, each old card used once."""
    used: set[int] = set()
    found: list[int | None] = []
    for card in new:
        number = next(
            (n for n, before in enumerate(old, start=1) if n not in used and before == card),
            None,
        )
        if number is not None:
            used.add(number)
        found.append(number)
    return found


def order_of(old: list[Card], new: list[Card]) -> list[int] | None:
    """The old number of each new card, or None when a card is new or reworded."""
    matches = _matches(old, new)
    return None if None in matches else [number for number in matches if number is not None]


def shape_problems(old: list[Card], new: list[Card], *, is_chapter_quiz: bool) -> list[str]:
    """The rules of a reshaped lesson that ``new`` breaks, given the lesson as it was."""
    problems = [
        f"card {position} is not one of the lesson's old cards: it is new or reworded"
        for position, number in enumerate(_matches(old, new), start=1)
        if number is None
    ]
    if problems or not new:
        return problems or ["the lesson has no cards"]
    if new[0] != old[0]:
        problems.append("the first card is not the old first card")
    if new[-1] != old[-1]:
        problems.append("the last card is not the old last card")
    if is_chapter_quiz:
        return problems
    typed = [position for position, card in enumerate(new, start=1) if card.get("type") == TYPED]
    if len(typed) > MAX_TYPED:
        problems.append(f"{len(typed)} typed cards, at most {MAX_TYPED}")
    for first, second in zip(typed, typed[1:]):
        if second == first + 1:
            problems.append(f"cards {first} and {second} are both typed, one after the other")
    for position in typed:
        # A gap shown twice in the code is typed once, so the answers are what is counted.
        gaps = len(new[position - 1].get("solutions") or {})
        if gaps > MAX_GAPS:
            problems.append(f"card {position} has {gaps} gaps to type, at most {MAX_GAPS}")
    return problems


def _by_when(lines: list[Line], card: int) -> dict[str, list[Line]]:
    found: dict[str, list[Line]] = {}
    for line in lines:
        if line.get("card") == card:
            found.setdefault(str(line.get("when")), []).append(line)
    return found


def changed_lines(
    old: list[Line], new: list[Line], keep: list[int]
) -> tuple[list[tuple[Line, Line]], list[str]]:
    """The lines said in new words, each with its old self, and what went wrong.

    ``keep`` is the old number of each new card. A kept card must have the lines it had:
    only their words may differ, and new words are never another card's old words. That
    is what catches a voice file renumbered wrongly, which would otherwise play one
    card's line on another.
    """
    rewritten: list[tuple[Line, Line]] = []
    problems: list[str] = []
    # What each kept card said before, to tell new words from another card's line.
    said_by_kept = {
        (line.get("card"), line.get("when"), line.get("say"))
        for line in old
        if line.get("card") in keep
    }
    for line in new:
        number = line.get("card")
        if number is not None and not (isinstance(number, int) and 1 <= number <= len(keep)):
            problems.append(f"a line is numbered for card {number}: the lesson has {len(keep)}")
    for position, was in enumerate(keep, start=1):
        before, after = _by_when(old, was), _by_when(new, position)
        where = f"card {position} (was {was})"
        for when in dict.fromkeys([*before, *after]):
            had, has = before.get(when, []), after.get(when, [])
            if len(has) < len(had):
                problems.append(f"{where}: its {when!r} line is gone")
                continue
            if len(has) > len(had):
                problems.append(f"{where}: it has a {when!r} line that it did not have")
                continue
            for was_said, is_said in zip(had, has):
                if was_said.get("say") == is_said.get("say"):
                    continue
                if any(
                    (other, when, is_said.get("say")) in said_by_kept
                    for other in keep
                    if other != was
                ):
                    # Not new words: another card's line, so the numbers are mixed up.
                    problems.append(f"{where}: its {when!r} line is another card's old line")
                else:
                    rewritten.append((was_said, is_said))
    return rewritten, problems


def spoken(say: str) -> str:
    """A line as it is said: a mark such as ``{gap|the gaps}`` is said as its words."""
    return _MARK.sub(r"\1", say)


def as_text(data: dict[str, Any], *, like: str) -> str:
    """``data`` as the text of a course file, written the way the text ``like`` was.

    Course files are indented by two and end with a new line. Some keep letters such as
    é as they are and some escape them, so the old text decides.
    """

    def written(ascii_only: bool) -> str:
        return json.dumps(data_before, indent=2, ensure_ascii=ascii_only) + "\n"

    try:
        data_before = json.loads(like)
    except ValueError:
        return json.dumps(data, indent=2, ensure_ascii=True) + "\n"
    ascii_only = written(True) == like or written(False) != like
    return json.dumps(data, indent=2, ensure_ascii=ascii_only) + "\n"


def voice_files(lesson: Path) -> list[tuple[str, Path]]:
    """Each tutor's name with where his words for this lesson file would be."""
    voice = lesson.parent.parent / "voice"
    return [(tutor, voice / folder / lesson.name) for tutor, folder in TUTOR_FOLDERS]


def old_version(base: str, path: Path) -> str | None:
    """The file's text at the git ref ``base``, or None if it is not there."""
    if not path.parent.is_dir():
        # A course without a voice folder: git could not even be started there.
        return None
    shown = subprocess.run(  # nosec B603 B607
        ["git", "show", f"{base}:./{path.name}"],
        cwd=path.parent,
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    return shown.stdout if shown.returncode == 0 else None
