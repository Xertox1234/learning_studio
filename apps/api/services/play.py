"""Practice at any time: rounds of five puzzles or a session of
three jobs, ten of them free.

The server chooses what a round holds and counts it. A round counts from its start
when no subscription covers it, so finished and unfinished free rounds together never
pass FREE_ROUNDS; what a learner is told is left counts the finished ones only. An
unfinished round comes back until it is finished.

Nothing here writes a PracticeAnswer, so play never changes what Alto picks.
"""

from __future__ import annotations

import datetime
import uuid
from collections.abc import Iterable
from dataclasses import dataclass
from typing import NamedTuple

from django.db import transaction
from django.utils import timezone

from apps.blog.models import (
    CourseChapter,
    CoursePage,
    LessonPage,
    PracticeSession,
    WagtailLessonProgress,
)
from apps.learning.models import PracticeQuestion, PracticeRound
from apps.users.models import User

FREE_ROUNDS = 10
MIX = "mix"
ROUND_SIZE = 5
QUIZZES_WANTED = 3
CODE_WANTED = 2
QUIZ = "quiz"
# What can be answered by tapping. Typing is for the website.
KINDS = (QUIZ, "tap_build_code", "multiple_choice_code")


class Subject(NamedTuple):
    id: str
    title: str
    puzzles: bool


class Started(NamedTuple):
    round: PracticeRound | None  # None: no free rounds left, or nothing to play
    finish_first: bool  # the round is another one, which must be finished first


@dataclass
class Content:
    """What can be played now, in the author's order: courses, chapters, then position."""

    chapters: list[CourseChapter]
    questions: dict[int, list[PracticeQuestion]]  # by chapter id
    sessions: list[int]  # by position

    def holds(self, played: PracticeRound) -> bool:
        """Whether nothing in the round has been withdrawn since it started."""
        if played.activity == PracticeRound.SESSION:
            return played.session_id in self.sessions
        there = {question.pk for group in self.questions.values() for question in group}
        return there.issuperset(played.questions)


def _content() -> Content:
    courses = [
        course
        for course in CoursePage.objects.live().public().order_by("path")
        if course.tutor_is_free
    ]
    order = {course.pk: number for number, course in enumerate(courses)}
    chapters = sorted(
        CourseChapter.objects.filter(page__in=order)
        .prefetch_related("skills")
        .order_by("sort_order", "pk"),
        key=lambda chapter: order[chapter.page_id],
    )
    of_skill = {
        (chapter.page_id, skill.slug): chapter.pk
        for chapter in chapters
        for skill in chapter.skills.all()
    }
    content = Content(
        chapters,
        {c.pk: [] for c in chapters},
        list(PracticeSession.objects.filter(in_use=True).values_list("pk", flat=True)),
    )
    questions = PracticeQuestion.objects.filter(
        course__in=order, retired=False, card_type__in=KINDS
    )
    for question in questions.defer("value").order_by("position", "pk"):
        chapter_id = of_skill.get((question.course_id, question.skill))
        if chapter_id is not None:
            content.questions[chapter_id].append(question)
    return content


def has_unlimited_rounds(user: User) -> bool:
    """Staff and subscribers. The three trial days are for the AI only."""
    if user.is_staff:
        return True
    return user.subscribed_until is not None and user.subscribed_until > timezone.now()


def free_rounds_left(user: User) -> int | None:
    """How many free rounds are not finished yet; None when there is no limit."""
    if has_unlimited_rounds(user):
        return None
    done = PracticeRound.objects.filter(user=user, counts=True, finished_at__isnull=False)
    return max(FREE_ROUNDS - done.count(), 0)


def has_finished_lesson(user: User) -> bool:
    return bool(WagtailLessonProgress.objects.filter(user=user).exists())


def has_sessions() -> bool:
    return PracticeSession.objects.filter(in_use=True).exists()


def subjects(user: User) -> list[Subject]:
    """Mix, then each chapter with puzzles; empty when no chapter has any."""
    content = _content()
    found = [
        Subject(str(chapter.pk), chapter.short_title or chapter.title, True)
        for chapter in content.chapters
        if content.questions[chapter.pk]
    ]
    return [Subject(MIX, "Mix", True), *found] if found else []


def pick_five(fresh: list[PracticeQuestion], old: list[PracticeQuestion]) -> list[PracticeQuestion]:
    """Up to five, unplayed ones first: two of them code puzzles, spread out, if there are enough.

    Both lists are in the order their questions should be met.
    """
    quizzes = [question for question in fresh if question.card_type == QUIZ][:QUIZZES_WANTED]
    code = [question for question in fresh if question.card_type != QUIZ][:CODE_WANTED]
    wanted = [*quizzes, *code]
    rest = [question for question in fresh if question not in wanted]
    chosen = [*wanted, *rest, *old][:ROUND_SIZE]
    lanes = (
        [question for question in chosen if question.card_type == QUIZ],
        [question for question in chosen if question.card_type != QUIZ],
    )
    return [lane[turn] for turn in range(ROUND_SIZE) for lane in lanes if turn < len(lane)]


def _new_puzzles(user: User, subject: str, content: Content) -> list[PracticeQuestion]:
    seen: dict[int, datetime.datetime] = {}
    rounds = PracticeRound.objects.filter(user=user, activity=PracticeRound.PUZZLES)
    # Oldest first, so the latest round of each question is the one kept.
    for ids, at in rounds.order_by("created_at").values_list("questions", "created_at"):
        seen.update(dict.fromkeys(ids, at))

    if subject == MIX:
        pool = _mixed_puzzles(user, content, seen)
    else:
        pool = [
            question
            for chapter in content.chapters
            if str(chapter.pk) == subject
            for question in content.questions[chapter.pk]
        ]
    fresh = [question for question in pool if question.pk not in seen]
    old = sorted(
        (question for question in pool if question.pk in seen),
        key=lambda question: seen[question.pk],
    )
    return pick_five(fresh, old)


def _mixed_puzzles(user: User, content: Content, seen: Iterable[int]) -> list[PracticeQuestion]:
    """The first chapter's and those the learner has begun; once played, the next one's too."""
    begun = set(
        LessonPage.objects.filter(progress_records__user=user).values_list("chapter_id", flat=True)
    )
    first = {chapter.page_id: chapter.pk for chapter in reversed(content.chapters)}
    known = begun | set(first.values())
    waiting = [chapter.pk for chapter in content.chapters if chapter.pk not in known]
    played = set(seen)
    while waiting and not any(
        question.pk not in played
        for chapter_id, group in content.questions.items()
        if chapter_id in known
        for question in group
    ):
        known.add(waiting.pop(0))
    return [
        question
        for chapter in content.chapters
        if chapter.pk in known
        for question in content.questions[chapter.pk]
    ]


def _next_session(user: User, content: Content) -> int | None:
    """The first one not played yet, else the one played longest ago."""
    rounds = PracticeRound.objects.filter(user=user, activity=PracticeRound.SESSION)
    seen = dict(rounds.order_by("created_at").values_list("session_id", "created_at"))
    fresh = [pk for pk in content.sessions if pk not in seen]
    return fresh[0] if fresh else min(content.sessions, key=seen.__getitem__, default=None)


def start(user: User, activity: str, subject: str) -> Started:
    """The round to play now: the unfinished one of this kind, else a new one."""
    if activity == PracticeRound.SESSION:
        subject = MIX  # Sessions belong to no chapter.
    with transaction.atomic():
        # Two phones starting at once must not both find the last free round.
        user = User.objects.select_for_update().get(pk=user.pk)
        content = _content()
        opened: list[PracticeRound] = []
        # Locked, so that a finish being saved right now is waited for, and left out.
        rounds = PracticeRound.objects.select_for_update()
        for unfinished in rounds.filter(user=user, finished_at__isnull=True):
            if content.holds(unfinished):
                opened.append(unfinished)
            else:
                unfinished.delete()
        for unfinished in opened:
            if (unfinished.activity, unfinished.subject) == (activity, subject):
                return Started(unfinished, False)

        unlimited = has_unlimited_rounds(user)
        free = PracticeRound.objects.filter(user=user, counts=True)
        if not unlimited and free.count() >= FREE_ROUNDS:
            oldest = next((unfinished for unfinished in opened if unfinished.counts), None)
            return Started(oldest, oldest is not None)

        new = PracticeRound(user=user, activity=activity, subject=subject, counts=not unlimited)
        if activity == PracticeRound.SESSION:
            new.session_id = _next_session(user, content)
            if new.session_id is None:
                return Started(None, False)
        else:
            new.questions = [question.pk for question in _new_puzzles(user, subject, content)]
            if not new.questions:
                return Started(None, False)
        new.save()
        return Started(new, False)


def questions_of(played: PracticeRound) -> list[PracticeQuestion]:
    """The round's questions, in its order."""
    found = PracticeQuestion.objects.in_bulk(played.questions)
    return [found[pk] for pk in played.questions if pk in found]


def progress(user: User, round_id: uuid.UUID, solved: int, first_time: int) -> PracticeRound | None:
    """Save how far a round is; None when this user has no such round.

    Reports can arrive late or twice, so the numbers only go up.
    """
    with transaction.atomic():
        played = PracticeRound.objects.select_for_update().filter(pk=round_id, user=user).first()
        if played is None:
            return None
        played.solved = max(played.solved, min(solved, played.length))
        played.first_time = max(played.first_time, min(first_time, played.solved))
        if played.solved == played.length and played.finished_at is None:
            played.finished_at = timezone.now()
        played.save(update_fields=["solved", "first_time", "finished_at"])
        return played
