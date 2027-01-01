"""Join a voice's words, a file in git, with their recordings and save them.

A lesson's words are ``<course>/voice/<name>.json`` beside ``<course>/lessons/<name>.json``;
those of another tutor than Alto are in a folder of their own, ``<course>/voice/<tutor>/``.
The recordings are a folder of ``<any name>.mp3`` files, each with a ``.json`` of the same
name holding its ``text``, ``starts``, ``duration`` and ``mouth``; a line finds its recording
by its words. Everything is checked before anything is saved.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, cast

from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db import transaction

from apps.blog.chapters import SCORED_CARD
from apps.blog.course_import.files import Fields, FileProblems, Problem, load, read_course
from apps.blog.course_import.importer import ImportProblems, printed_cards
from apps.blog.lesson_voices import (
    ALTO,
    CARD_MOMENTS,
    SHARED_MOMENTS,
    SHARED_VOICE,
    TALKERS,
    Card,
    Said,
    read_words,
    target_problem,
)
from apps.blog.models import LessonVoice, VoiceLine

FOLDER = "lesson_voices"


@dataclass
class _Line:
    where: str
    card: int | None
    when: str
    said: Said


def _cards(path: Path, course: Path, slug: str, problems: list[Problem]) -> list[Card]:
    """The cards of the lesson these words are for: the lesson file of the same name."""
    source = f"lessons/{path.name}"
    _course, lessons, found = read_course(course)
    spec = next((lesson for lesson in lessons if lesson.source == source), None)
    if spec is None:
        problems.extend(problem for problem in found if problem.path == source)
        if not problems:
            problems.append(Problem(source, "", "there is no such lesson file for these words"))
        return []
    if spec.voice != slug:
        # Or a slug left over from a copied file would replace another lesson's voice.
        problems.append(Problem(source, "voice", f"must be {slug!r}, the slug of these words"))
        return []
    try:
        return printed_cards(spec)
    except ImportProblems as error:
        problems.extend(error.problems)
        return []


def _read_line(raw: Any, where: str, shared: bool, errors: FileProblems) -> _Line | None:
    if not isinstance(raw, dict):
        errors.add("a line must be an object", where)
        return None
    before = errors.count
    fields = Fields(raw, {"when", "say"} if shared else {"card", "when", "say"}, errors, where)
    card = None if shared else fields.data.get("card")
    if not shared and (type(card) is not int or card < 1):
        errors.add("'card' must be the number of a card, from 1", where)
    when = fields.text("when")
    moments = SHARED_MOMENTS if shared else CARD_MOMENTS
    if when and when not in moments:
        errors.add(f"'when' must be one of {', '.join(moments)}", where)
    written = fields.text("say")
    said = Said("", [])
    if written:
        try:
            said = read_words(written)
        except ValueError as error:
            errors.add(f"'say': {error}", where)
    return _Line(where, card, when, said) if errors.count == before else None


def _check_against_cards(lines: list[_Line], cards: list[Card], errors: FileProblems) -> None:
    taken: set[tuple[int | None, str]] = set()
    for line in lines:
        assert line.card is not None  # nosec B101 - only a shared voice has lines without one
        if line.card > len(cards):
            errors.add(f"the lesson has only {len(cards)} cards", line.where)
            continue
        if (line.card, line.when) in taken:
            errors.add(f"card {line.card} already has words for {line.when!r}", line.where)
        taken.add((line.card, line.when))
        card = cards[line.card - 1]
        if line.when == "right" and card.kind not in SCORED_CARD:
            errors.add(f"a {card.kind} card has no right answer", line.where)
        for mark in line.said.marks:
            problem = target_problem(mark["target"], card)
            if problem:
                errors.add(problem, line.where)


def recordings(folder: Path, problems: list[Problem]) -> dict[str, tuple[Path, dict[str, Any]]]:
    """Each recording of the folder by the words said in it."""
    found: dict[str, tuple[Path, dict[str, Any]]] = {}
    if not folder.is_dir():
        problems.append(Problem(str(folder), "", "folder not found"))
        return found
    for sound in sorted(folder.glob("*.mp3")):
        try:
            timings = json.loads(sound.with_suffix(".json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            problems.append(Problem(sound.name, "", "its .json is missing or can't be read"))
            continue
        if not isinstance(timings, dict) or not isinstance(timings.get("text"), str):
            problems.append(Problem(sound.name, "", "its .json has no 'text'"))
        elif timings["text"] in found:
            problems.append(Problem(sound.name, "", "another recording says the same words"))
        else:
            found[timings["text"]] = (sound, timings)
    return found


def store_file(path: Path, folder: str) -> str:
    """The file's name in this folder of the site's storage, put there unless it is already.

    Named by what is in it, so the same file is kept once and a changed one has a new address.
    """
    data = path.read_bytes()
    name = f"{folder}/{hashlib.sha256(data).hexdigest()[:20]}{path.suffix.lower()}"
    if default_storage.exists(name):
        return name
    return default_storage.save(name, ContentFile(data))


def load_voice(path: Path, recorded: Path, *, dry_run: bool = False) -> tuple[LessonVoice, int]:
    """Save one tutor's words, replacing the lines that tutor had. Returns the voice and
    the number of lines.

    Raises ``ImportProblems``, with nothing saved, when anything is wrong. Safe to repeat.
    """
    path = path.resolve()
    problems: list[Problem] = []
    errors = FileProblems(path.name, problems)
    data, _digest = load(path, path.name, errors)
    if data is None:
        raise ImportProblems(problems)
    fields = Fields(data, {"slug", "title", "tutor", "lines"}, errors)
    slug = fields.text("slug", slug=True, max_length=50)
    title = fields.text("title", max_length=120)
    # The folder has the last word: a file copied from Alto's must not replace his lines.
    tutor = path.parent.name if path.parent.name in TALKERS else ALTO
    if data.get("tutor", ALTO) != tutor:
        errors.add(f"'tutor' must be {tutor!r}, whose words this folder holds")
    shared = slug == SHARED_VOICE
    raw_lines = fields.items("lines")
    if not raw_lines and not problems:
        errors.add("'lines' is empty")
    read = [
        _read_line(raw, f"line {number}", shared, errors)
        for number, raw in enumerate(raw_lines, start=1)
    ]
    lines = [line for line in read if line is not None]
    cards: list[Card] = []
    if not shared and not problems:
        cards = _cards(path, path.parents[1 if tutor == ALTO else 2], slug, problems)
        if cards:
            _check_against_cards(lines, cards, errors)
    by_text = recordings(recorded, problems)

    rows: list[tuple[VoiceLine, Path]] = []
    for position, line in enumerate(lines, start=1):
        if line.said.text not in by_text:
            errors.add(f"there is no recording of {line.said.text!r}", line.where)
            continue
        sound, timings = by_text[line.said.text]
        row = VoiceLine(
            position=position,
            tutor=tutor,
            when=line.when,
            card=line.card,
            printed=cards[line.card - 1].printed if line.card and line.card <= len(cards) else "",
            text=line.said.text,
            marks=line.said.marks,
            audio=ContentFile(sound.read_bytes(), name=sound.name),
            duration=cast(float, timings.get("duration")),
            starts=timings.get("starts"),
            mouth=timings.get("mouth"),
        )
        try:
            row.full_clean(exclude=["voice"])
        except ValidationError as error:
            for message in error.messages:
                errors.add(f"{sound.name}: {message}", line.where)
        rows.append((row, sound))
    if problems:
        raise ImportProblems(problems)
    if dry_run:
        return LessonVoice(slug=slug, title=title), len(rows)

    with transaction.atomic():
        # The voice is called what Alto's file calls it, whoever is loaded last.
        named = {"title": title}
        voice, _created = LessonVoice.objects.update_or_create(
            slug=slug, defaults=named if tutor == ALTO else {}, create_defaults=named
        )
        voice.lines.filter(tutor=tutor).delete()
        for row, sound in rows:
            row.voice = voice
            row.audio = store_file(sound, FOLDER)
            row.save()
    return voice, len(rows)
