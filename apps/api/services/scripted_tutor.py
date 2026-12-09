"""The scripted tutor: replies read from a card's own stored hints, no model.

It raises `UnknownCard` exactly where `tutor.card_context` does, so the view
can treat both tutors alike.
"""

from __future__ import annotations

import json
import re
from typing import Any

from apps.api.services.tutor import STEP_KEY, TutorPage, UnknownCard, _plain, _sorted_steps
from apps.blog.models import ExercisePage, LessonPage, StepBasedExercisePage

SCRIPTED_PAID_END = (
    "That's all the help I have for this one. "
    "The AI tutor can go further — it comes with a subscription."
)
SCRIPTED_FREE_END = (
    "That's all the hints I have for this one. Have another read of the card and try again."
)
PUZZLE_POINTER = (
    "Press Hint on the card, or H on your keyboard. "
    "It gives up to three hints, and the last one shows the answer."
)
UPGRADE_NOTE = "Your free AI help has ended. Subscribe to get the AI tutor back."


def _progressive(hints: Any) -> list[str]:
    """`title: content` lines from a list, or from a JSON string holding one."""
    if isinstance(hints, str):
        try:
            hints = json.loads(hints)
        except ValueError:
            return []
    if not isinstance(hints, list):
        return []
    lines = []
    for hint in hints:
        if isinstance(hint, dict):
            text = ": ".join(
                part
                for part in (_plain(hint.get("title", "")), _plain(hint.get("content", "")))
                if part
            )
            if text:
                lines.append(text)
    return lines


def _exercise_hints(page: ExercisePage, card_key: str) -> list[str]:
    if card_key:
        raise UnknownCard(card_key)
    hints = _progressive(page.progressive_hints)
    for block in page.hints:
        text = _plain(block.value.get("hint_text", ""))
        if text:
            hints.append(text)
    return hints


def _step_hints(page: StepBasedExercisePage, card_key: str) -> list[str]:
    match = STEP_KEY.fullmatch(card_key)
    steps = _sorted_steps(page)
    if match is None or int(match.group(1)) >= len(steps):
        raise UnknownCard(card_key)
    step = steps[int(match.group(1))]
    first = _plain(step.get("hint") or "")
    return ([first] if first else []) + _progressive(step.get("progressive_hints", ""))


def _blank_hints(value: Any) -> list[str]:
    """The `ai_hints` of a fill-in-the-blank card in blank-number order, then the pointer."""
    hints: list[str] = []
    raw = value.get("ai_hints", "")
    try:
        data = json.loads(raw) if raw else {}
    except ValueError:
        data = {}
    if isinstance(data, dict):
        numbered = sorted(
            ((int(key), text) for key, text in data.items() if re.fullmatch(r"\d+", str(key))),
            key=lambda pair: pair[0],
        )
        hints = [_plain(text) for _, text in numbered if _plain(text)]
    return hints + [PUZZLE_POINTER]


def _lesson_hints(page: LessonPage, card_key: str) -> list[str]:
    if not card_key:
        return []
    block = next((b for b in page.content if b.id == card_key), None)
    if block is None:
        raise UnknownCard(card_key)
    kind = block.block_type
    if kind == "interactive_exercise":
        return [text for text in (_plain(h) for h in block.value.get("hints") or []) if text]
    if kind == "fill_blank_code":
        return _blank_hints(block.value)
    if kind in ("multiple_choice_code", "tap_build_code"):
        return [PUZZLE_POINTER]
    return []


def scripted_hints(page: TutorPage, card_key: str) -> list[str]:
    """The card's stored hints as plain text, in the order they are given."""
    if isinstance(page, ExercisePage):
        return _exercise_hints(page, card_key)
    if isinstance(page, StepBasedExercisePage):
        return _step_hints(page, card_key)
    return _lesson_hints(page, card_key)


def scripted_reply(
    page: TutorPage, card_key: str, already: int, free_course: bool
) -> tuple[str, bool]:
    """The next hint after `already` have been given, else the closing line.

    Returns the text and whether it is a hint (False for the closing line).
    """
    hints = scripted_hints(page, card_key)
    if 0 <= already < len(hints):
        return hints[already], True
    return (SCRIPTED_FREE_END if free_course else SCRIPTED_PAID_END), False
