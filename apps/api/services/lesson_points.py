"""Points for a lesson: what its cards are worth, and what tutor help costs.

Every quiz and puzzle card is worth CARD_POINTS. Each question the learner
asked the tutor on that card takes TUTOR_COST off it, down to CARD_FLOOR.
Reading cards are worth nothing and questions on them are free.

Only the tutor's cost is checked by the server. Quizzes and puzzles are
graded in the browser, so the points say "finished, with this much help",
not "answered correctly".
"""

from __future__ import annotations

from typing import Any

from django.db.models import Count

from apps.blog.models import LessonPage, WagtailLessonProgress
from apps.learning.models import LessonScore, TutorExchange
from apps.users.models import User

CARD_POINTS = 10
TUTOR_COST = 2
CARD_FLOOR = 4

# Blocks that are a card of their own and worth points.
SCORED_CARD = {"quiz", "fill_blank_code", "multiple_choice_code", "tap_build_code"}
# Blocks that are a card of their own in the step player. A concept card is
# one but gives no points: its try-it check runs in an untrusted frame.
OWN_CARD = SCORED_CARD | {"concept_card"}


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
        if block.block_type in SCORED_CARD and block.id and _answerable(block)
    ]


def card_points(questions: int) -> int:
    """What a card is worth after this many tutor questions on it."""
    return max(CARD_FLOOR, CARD_POINTS - TUTOR_COST * questions)


def questions_by_card(user: User, page: LessonPage) -> dict[str, int]:
    """How many tutor questions the learner asked on each card.

    Failed ones and scripted hints (no model, no cost) are left out.

    A question still waiting for its reply counts: a learner who asks and
    then finishes the lesson before the answer arrives still gets the help.
    """
    asked = TutorExchange.objects.filter(
        user=user,
        page=page,
        scripted=False,
        status__in=[TutorExchange.Status.ANSWERED, TutorExchange.Status.PENDING],
    )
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


def settle(user: User, page: LessonPage, first_finish: bool = True) -> LessonScore:
    """Fix the learner's points for the lesson. The first result is kept.

    `first_finish` is False when the lesson was already finished and has no
    score: it was finished before points existed. No help on it was ever
    announced as costing points, so it gets full marks.
    """
    existing = LessonScore.objects.filter(user=user, page=page).first()
    if existing:
        return existing
    keys = scoring_keys(page)
    asked = questions_by_card(user, page) if first_finish else {}
    score, _ = LessonScore.objects.get_or_create(
        user=user,
        page=page,
        defaults={
            "points": sum(card_points(asked.get(key, 0)) for key in keys),
            "max_points": CARD_POINTS * len(keys),
        },
    )
    return score


def card_worth(user: User, page: LessonPage) -> dict[str, int]:
    """What each quiz or puzzle card the learner asked about is worth now.

    Empty once the lesson is settled: from then on help costs nothing.
    """
    if is_settled(user, page):
        return {}
    asked = questions_by_card(user, page)
    return {key: card_points(asked[key]) for key in scoring_keys(page) if asked.get(key)}


def as_json(score: LessonScore | None) -> dict[str, int] | None:
    return {"earned": score.points, "possible": score.max_points} if score else None
