"""The counts a finished course must meet, which the importer does not check.

Lesson length, chapter-quiz coverage and question-pool size. Falling short is
not an importer problem: the course still imports.
"""

from __future__ import annotations

from typing import Any

from apps.blog.chapters import SCORED_CARD
from apps.blog.course_import.files import ChapterSpec, LessonSpec

MIN_CARDS = 8
MAX_CARDS = 15
MIN_POOL_ITEMS = 3


def _plural(count: int, noun: str) -> str:
    return f"{count} {noun}" if count == 1 else f"{count} {noun}s"


def _card_skills(cards: list[dict[str, Any]]) -> list[Any]:
    """The skill of each scored card, without the spaces round it, which the importer ignores.

    Reading the files does not check a skill, so it may be anything.
    """
    skills = [card["value"].get("skill") for card in cards if card["type"] in SCORED_CARD]
    return [skill.strip() if isinstance(skill, str) else skill for skill in skills]


def chapter_shortfalls(
    chapter: ChapterSpec, lessons: list[LessonSpec], pool: LessonSpec | None
) -> list[str]:
    """One sentence per count the chapter misses; empty when it meets them all.

    ``lessons`` may hold other chapters' lessons too. ``pool`` is the chapter's
    pool file, or None when it has none.
    """
    shortfalls: list[str] = []
    own = [lesson for lesson in lessons if lesson.chapter == chapter.key]
    for lesson in own:
        if not MIN_CARDS <= len(lesson.cards) <= MAX_CARDS:
            shortfalls.append(
                f"{lesson.source}: {_plural(len(lesson.cards), 'card')}, "
                f"wanted {MIN_CARDS} to {MAX_CARDS}"
            )

    quizzes = [lesson for lesson in own if lesson.is_chapter_quiz]
    if not quizzes:
        shortfalls.append(
            f"{chapter.key}: no chapter quiz; "
            'the chapter\'s last lesson needs "is_chapter_quiz": true'
        )
    else:
        asked = [skill for lesson in quizzes for skill in _card_skills(lesson.cards)]
        for skill in chapter.skills:
            if skill.slug not in asked:
                shortfalls.append(
                    f"{quizzes[-1].source}: 0 scored cards on {skill.slug}, wanted 1 or more"
                )

    if pool is None:
        shortfalls.append(f"pool/{chapter.key}.json: no pool file yet")
    else:
        pooled = _card_skills(pool.cards)
        for skill in chapter.skills:
            count = pooled.count(skill.slug)
            if count < MIN_POOL_ITEMS:
                shortfalls.append(
                    f"{pool.source}: {skill.slug} has {_plural(count, 'item')}, "
                    f"wanted {MIN_POOL_ITEMS} or more"
                )
    return shortfalls
