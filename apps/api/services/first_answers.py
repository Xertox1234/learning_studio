"""Saving how a learner's first try at a lesson's quiz or puzzle went."""

from __future__ import annotations

from apps.api.services.lesson_points import scoring_keys
from apps.blog.models import CoursePage, LessonPage
from apps.learning.models import FirstAnswer, PuzzleHintUse, TutorExchange
from apps.users.models import User


def had_help(user: User, lesson: LessonPage, card_key: str) -> bool:
    """The learner has used a hint or asked the tutor on this card.

    Scripted tutor hints count, unlike for points: they are free, but they are
    still help. A question whose answer failed is not.
    """
    return (
        PuzzleHintUse.objects.filter(user=user, page=lesson, puzzle_key=card_key).exists()
        or TutorExchange.objects.filter(user=user, page=lesson, card_key=card_key)
        .exclude(status=TutorExchange.Status.FAILED)
        .exists()
    )


def record(
    user: User,
    course: CoursePage,
    lesson: LessonPage,
    card_key: str,
    *,
    correct: bool,
    hinted: bool,
) -> bool | None:
    """Save the try. False if an earlier one is already saved, None if there is no such card.

    `hinted` is the browser's word that a hint was used: the hint's own request
    may still be on its way.
    """
    if card_key not in scoring_keys(lesson):
        return None
    block = next(block for block in lesson.content if block.id == card_key)
    _, created = FirstAnswer.objects.get_or_create(
        user=user,
        page=lesson,
        card_key=card_key,
        defaults={
            "course": course,
            "skill": (block.value.get("skill") or "").strip(),
            "correct": correct,
            "helped": hinted or had_help(user, lesson, card_key),
        },
    )
    return created
