"""Points for a lesson: what its cards are worth, and what tutor help costs.

Every quiz and puzzle card is worth CARD_POINTS. Each question the learner
asked the tutor on that card takes TUTOR_COST off it, down to CARD_FLOOR.
Reading cards are worth nothing and questions on them are free.

Only the tutor's cost is checked by the server. Quizzes and puzzles are
graded in the browser, so the points say "finished, with this much help",
not "answered correctly".
"""

from __future__ import annotations

from datetime import datetime
from typing import Any

from django.db.models import Count

from apps.blog.models import LessonPage, WagtailLessonProgress
from apps.learning.models import LessonScore, TutorExchange
from apps.users.models import User

CARD_POINTS = 10
TUTOR_COST = 2
CARD_FLOOR = 4

# Blocks that are a card of their own in the step player.
OWN_CARD = {"quiz", "fill_blank_code", "multiple_choice_code", "tap_build_code"}


def _answerable(block: Any) -> bool:
    """The step player shows a quiz with no valid answer as a notice, not a card to solve."""
    if block.block_type != "quiz":
        return True
    answer = block.value.get("correct_answer")
    return isinstance(answer, int) and 0 <= answer < len(block.value.get("options") or [])


def scoring_keys(page: LessonPage) -> list[str]:
    """The block ids of the lesson's quiz and puzzle cards."""
    return [
        block.id
        for block in page.content
        if block.block_type in OWN_CARD and block.id and _answerable(block)
    ]


def card_points(questions: int) -> int:
    """What a card is worth after this many tutor questions on it."""
    return max(CARD_FLOOR, CARD_POINTS - TUTOR_COST * questions)


def questions_by_card(
    user: User, page: LessonPage, until: datetime | None = None
) -> dict[str, int]:
    """How many tutor questions the learner asked on each card, up to `until`."""
    asked = TutorExchange.objects.filter(user=user, page=page)
    if until is not None:
        asked = asked.filter(created_at__lte=until)
    rows = asked.values("card_key").annotate(asked=Count("id"))
    return {row["card_key"]: row["asked"] for row in rows}


def is_settled(user: User, page: LessonPage) -> bool:
    """The learner has finished the lesson, so help on it is free from now on.

    That includes lessons finished before points existed, which have no score.
    """
    return (
        LessonScore.objects.filter(user=user, page=page).exists()
        or WagtailLessonProgress.objects.filter(user=user, lesson=page).exists()
    )


def settle(user: User, page: LessonPage) -> LessonScore:
    """Fix the learner's points for the lesson. The first result is kept."""
    existing = LessonScore.objects.filter(user=user, page=page).first()
    if existing:
        return existing
    keys = scoring_keys(page)
    # Only help from before the lesson was first finished counts: after that
    # the learner was told it is free, even if this score is written later
    # (a lesson finished before points existed, then finished again).
    finished = WagtailLessonProgress.objects.filter(user=user, lesson=page).first()
    asked = questions_by_card(user, page, until=finished.completed_at if finished else None)
    score, _ = LessonScore.objects.get_or_create(
        user=user,
        page=page,
        defaults={
            "points": sum(card_points(asked.get(key, 0)) for key in keys),
            "max_points": CARD_POINTS * len(keys),
        },
    )
    return score


def as_json(score: LessonScore | None) -> dict[str, int] | None:
    return {"earned": score.points, "possible": score.max_points} if score else None
