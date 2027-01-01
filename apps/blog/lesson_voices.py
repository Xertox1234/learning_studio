"""Lesson voices: what the talking tutor says in a lesson, and the recordings of it.

The words are files in git (`voice/` in a course's folder, content/courses/README.md).
`manage.py load_voice` joins them with their recordings. Each line remembers a hash of
the card it was written for: once that card changes, the line is no longer sent, and
`manage.py check_voices` lists it. The recordings are served under /media/, so a file
must be what its name says, as for lesson videos.
Design: docs/superpowers/specs/2026-12-25-alto-in-lessons-design.md.
"""

from __future__ import annotations

import hashlib
import json
import math
import re
from collections.abc import Iterable, Mapping, Sequence
from html import unescape
from typing import TYPE_CHECKING, Any, NamedTuple

from django.core.exceptions import ValidationError
from django.core.files.base import File
from django.core.validators import FileExtensionValidator
from django.db.models import Model
from django.utils.html import strip_tags
from wagtail.rich_text import RichText

from apps.blog.chapters import SCORED_CARD
from apps.blog.lesson_videos import check_size, content_type

if TYPE_CHECKING:
    from apps.blog.models import LessonPage, LessonVoice, VoiceLine

MAX_RECORDING_BYTES = 2 * 1024 * 1024
MAX_WORDS = 400

# The voice whose lines (a wrong answer, a hint) are used in every lesson.
SHARED_VOICE = "every-lesson"

# The tutors who can talk, named as `UserProfile.tutor` names them, and the folder of
# `voice/` their words are in: Alto's are in `voice/` itself.
ALTO = "robot"
TALKERS = (ALTO, "joe")

CARD_MOMENTS = ("opens", "right")
SHARED_MOMENTS = ("wrong", "hint")

# Blocks that are a card of their own in the step player; `lessonCards.ts` groups every
# other block. A concept card gives no points: its try-it check runs in an untrusted frame.
OWN_CARD = SCORED_CARD | {"concept_card"}
_PUZZLES = SCORED_CARD - {"quiz"}

# The parts of a card a line can light up. Each is a whole part, never one answer.
TARGETS = ("answers", "gap", "code", "page")

# How many times a second the mouth's shape is given.
MOUTH_FPS = 30

_MARK = re.compile(r"\{([^{}|]*)\|([^{}|]*)\}")

recording_extension = FileExtensionValidator(["mp3"])


def validate_recording(upload: File) -> None:
    check_size(upload, MAX_RECORDING_BYTES)
    if content_type(upload) != "audio/mpeg":
        raise ValidationError("This is not an MP3 recording.")


class Said(NamedTuple):
    """A line's plain words, and which of them light up which part of the card."""

    text: str
    marks: list[dict[str, Any]]


def read_words(written: str) -> Said:
    """Read `Type it in {gap|this gap}.` Raises ValueError when it is not well formed."""
    text = ""
    marks: list[dict[str, Any]] = []
    at = 0
    for match in _MARK.finditer(written):
        text += written[at : match.start()]
        target, words = match.groups()
        if target not in TARGETS:
            raise ValueError(f"{target!r} is not a part of a card ({', '.join(TARGETS)})")
        if not words.strip():
            raise ValueError("a highlight needs words")
        marks.append({"target": target, "start": len(text), "end": len(text) + len(words)})
        text += words
        at = match.end()
    text += written[at:]
    if any(sign in text for sign in "{}|"):
        raise ValueError("a highlight is written {part|words}")
    if not text.strip() or text != text.strip():
        raise ValueError("the words are empty, or start or end with a space")
    if len(text) > MAX_WORDS:
        raise ValueError(f"the words are over {MAX_WORDS} characters")
    # JavaScript counts these as two characters, so every highlight after one would slip.
    if any(ord(sign) > 0xFFFF for sign in text):
        raise ValueError("emoji and other rare characters are not allowed")
    return Said(text, marks)


class Card(NamedTuple):
    """One card of a lesson, as the step player shows it."""

    key: str  # the id of its first block
    kind: str  # the type of its first block
    printed: str  # a hash of everything on it
    language: str


def _printed(value: Any) -> Any:
    """What the learner reads of a block's value, however it happens to be stored.

    Wagtail's editor stores the same card differently from the importer: it marks each
    paragraph with a key, sends line breaks as CRLF, gives list items an id and fills in
    empty fields.
    """
    if isinstance(value, RichText):
        # A tag's place is a space, so that two paragraphs don't become one word.
        return " ".join(unescape(strip_tags(value.source.replace("<", " <"))).split())
    if isinstance(value, str):
        return value.replace("\r\n", "\n").strip()
    if isinstance(value, Mapping):
        # Which skill a card practises is not shown on it.
        fields = {name: _printed(item) for name, item in value.items() if name != "skill"}
        return {name: item for name, item in fields.items() if item not in (None, "", [], {})}
    if isinstance(value, Sequence):
        return [_printed(item) for item in value]
    return value.pk if isinstance(value, Model) else value


def lesson_cards(content: Iterable[Any]) -> list[Card]:
    """The cards of a lesson's content, grouped as `lessonCards.ts` groups them."""
    groups: list[list[Any]] = []
    reading = False
    for block in content:
        alone = block.block_type in OWN_CARD
        if alone or block.block_type == "heading" or not reading:
            groups.append([])
        groups[-1].append(block)
        reading = not alone
    cards = []
    for blocks in groups:
        printed = json.dumps(
            [[block.block_type, _printed(block.value)] for block in blocks],
            sort_keys=True,
            default=str,
        )
        value = blocks[0].value
        cards.append(
            Card(
                key=str(blocks[0].id or ""),
                kind=blocks[0].block_type,
                printed=hashlib.sha256(printed.encode()).hexdigest(),
                language=str(value.get("language") or "") if hasattr(value, "get") else "",
            )
        )
    return cards


def target_problem(target: str, card: Card) -> str | None:
    """Why this card has no such part to light up, or None when it has."""
    has = {
        "answers": card.kind in {"quiz", "multiple_choice_code"},
        "gap": card.kind in _PUZZLES,
        "code": card.kind in _PUZZLES,
        "page": card.kind in _PUZZLES and card.language == "html",
    }
    return None if has[target] else f"a {card.kind} card has no {target!r} to light up"


def _numbers(value: Any) -> bool:
    return isinstance(value, list) and all(
        type(item) in (int, float) and math.isfinite(item) for item in value
    )


def sound_problem(duration: Any, mouth: Any) -> str | None:
    """What is wrong with a recording's length or its mouth shapes, or None.

    `mouth` is how open and how round the mouth is, 0 to 100 each, in turn, MOUTH_FPS
    times a second.
    """
    if not _numbers([duration]) or duration <= 0:
        return "its length is not a number of seconds"
    if not _numbers(mouth) or len(mouth) % 2 or not all(0 <= item <= 100 for item in mouth):
        return "its mouth shapes are not pairs of numbers from 0 to 100"
    if abs(len(mouth) / 2 / MOUTH_FPS - duration) > 0.25:
        return "its mouth shapes are not as long as the recording"
    return None


def timing_problem(text: str, starts: Any, duration: Any, mouth: Any) -> str | None:
    """What is wrong with a recording's timings, or None.

    `starts` is when each character is said, in seconds; the others as in `sound_problem`.
    """
    problem = sound_problem(duration, mouth)
    if problem:
        return problem
    if not _numbers(starts) or len(starts) != len(text):
        return "it needs one start time for each character of the words"
    if any(late < early for early, late in zip(starts, starts[1:])):
        return "its start times go backwards"
    if starts[0] < 0 or starts[-1] > duration:
        return "a character starts outside the recording"
    return None


def _line_as_json(line: Any) -> dict[str, Any]:
    return {
        "when": line.when,
        "text": line.text,
        "marks": line.marks,
        "audio": line.audio.url,
        "starts": line.starts,
        "duration": line.duration,
        "mouth": line.mouth,
    }


def lines_of(voice: LessonVoice, tutor: str) -> list[VoiceLine]:
    """This tutor's lines, in order. Uses lines that were prefetched."""
    return [line for line in voice.lines.all() if line.tutor == tutor]


def lines_by_card(lines: Iterable[VoiceLine], content: Iterable[Any]) -> dict[int, Card]:
    """Each card number one tutor has lines for, with that card as it is in `content`.

    Matched by what is printed on it, so a card may move. One that has changed is
    left out. Cards that are the same are handed out one each, in order; when one was
    added or taken away, those still in their place first.
    """
    cards = lesson_cards(content)
    written: dict[str, set[int]] = {}
    for line in lines:
        if line.card is not None:
            written.setdefault(line.printed, set()).add(line.card)
    found: dict[int, Card] = {}
    for printed, numbers in written.items():
        same = {i: card for i, card in enumerate(cards, start=1) if card.printed == printed}
        if len(same) != len(numbers):
            for number in sorted(numbers & set(same)):
                found[number] = same.pop(number)
        found.update(zip(sorted(numbers - set(found)), same.values()))
    return found


def talking_tutors(page: LessonPage) -> list[str]:
    """The tutors who have words for this lesson."""
    from apps.blog.models import VoiceLine

    if page.voice_id is None:
        return []
    lines = VoiceLine.objects.filter(voice_id=page.voice_id)
    return list(lines.order_by("tutor").values_list("tutor", flat=True).distinct())


def voice_as_json(page: LessonPage, tutor: str = ALTO) -> dict[str, Any]:
    """What the player needs to let this tutor talk through this lesson."""
    from apps.blog.models import LessonVoice

    if page.voice_id is None:
        return {"lines": [], "shared": []}
    voices = LessonVoice.objects.prefetch_related("lines")
    own = voices.get(pk=page.voice_id)
    shared = voices.filter(slug=SHARED_VOICE).first()
    lines = lines_of(own, tutor)
    cards = lines_by_card(lines, page.content)
    return {
        "lines": [
            {"card": cards[line.card].key, **_line_as_json(line)}
            for line in lines
            if line.card in cards
        ],
        "shared": [_line_as_json(line) for line in lines_of(shared, tutor)] if shared else [],
    }
