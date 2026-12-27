"""The scripted tutor: replies read from a card's own stored hints, no model.

It raises `UnknownCard` exactly where `tutor.card_context` does, so the view
can treat both tutors alike.

Puzzle cards (fill in, tap to build, multiple choice) have no stored hints
here: the browser walks the puzzle's own generated hints, so the panel and the
card's Hint button give one sequence.

An exercise page's and a step's stored hints are served only when such a page
gets a tutor without a puzzle; today the tutor appears only beside a puzzle
there, so those paths answer just a question asked when the trial ends mid-visit.
"""

from __future__ import annotations

import json
from typing import Any

from apps.api.services.tutor import (
    STEP_KEY,
    TutorPage,
    UnknownCard,
    _plain,
    _sorted_steps,
    lesson_card_blocks,
)
from apps.blog.models import CoursePage, ExercisePage, LessonPage, StepBasedExercisePage

# One closing line for free and lapsed learners alike: for a lapsed learner the
# panel's upgrade note already says how the AI comes back. The client has the
# same words in frontend/src/components/step-player/tutorMode.ts.
SCRIPTED_END = "That's all the hints I have for this one."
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


def _lesson_hints(page: LessonPage, card_key: str) -> list[str]:
    """The hints of the first `interactive_exercise` in the card that has any,
    or a concept card's transcript lines.

    A reading card is keyed by its first block, often a heading, so the
    exercise can sit further down the card. Only an interactive exercise has
    stored hints: puzzle blocks have none here (their hints are generated in
    the browser), and nor have reading, quiz or code-example blocks.
    frontend/src/components/step-player/lessonCards.ts `hasStoredHints` keeps
    the same rule, so the panel knows before anyone presses.
    """
    if not card_key:
        return []
    for block in lesson_card_blocks(page, card_key):
        if block.block_type == "concept_card":
            # A concept card's hints are its narration, step by step.
            lesson = block.value.get("lesson")
            return lesson.transcript_lines() if lesson else []
        if block.block_type == "interactive_exercise":
            hints = [text for text in (_plain(h) for h in block.value.get("hints") or []) if text]
            if hints:
                return hints
    return []


def scripted_hints(page: TutorPage, card_key: str) -> list[str]:
    """The card's stored hints as plain text, in the order they are given."""
    if isinstance(page, ExercisePage):
        return _exercise_hints(page, card_key)
    if isinstance(page, StepBasedExercisePage):
        return _step_hints(page, card_key)
    if isinstance(page, CoursePage):
        return []  # practice is quizzes and puzzles, which have no stored hints
    return _lesson_hints(page, card_key)


def scripted_reply(page: TutorPage, card_key: str, already: int) -> tuple[str, bool, int]:
    """The next hint after `already` have been given, else the closing line.

    Returns the text, whether it is a hint (False for the closing line), and how
    many hints are left after it, so the panel can close the card's sequence
    itself after the last one instead of spending another message on it.
    """
    hints = scripted_hints(page, card_key)
    if 0 <= already < len(hints):
        return hints[already], True, len(hints) - already - 1
    return SCRIPTED_END, False, 0
