"""Which questions a learner should practise now, and saving how it went.

Each skill comes back on a date worked out from the learner's answers to it, in
lessons and in practice. A wrong answer, or a right one with help, is a miss and
brings the skill back the same day. Right answers since the last miss send it
further away, counted in days: a lesson asks about one skill many times in a few
minutes, and that is one success, not many.

Nothing is stored but the answers, so another rule can replace this one later.
"""

from __future__ import annotations

import datetime
import uuid
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any, NamedTuple, cast

from django.utils import timezone
from wagtail.blocks import StreamBlock, StreamValue

from apps.blog.chapters import SCORED_CARD
from apps.blog.models import CoursePage, CourseSkill, LessonPage
from apps.learning.models import FirstAnswer, PracticeAnswer, PracticeQuestion
from apps.users.models import User

SET_SIZE = 5
PER_SKILL = 2
# Days until a skill comes back after 1, 2, 3 and 4 or more days of right answers.
INTERVALS = (1, 3, 7, 21)
# How many of the latest answers say how weak a skill is, between skills due the same day.
RECENT = 10


class Skill(NamedTuple):
    course_id: int
    slug: str


class Answer(NamedTuple):
    at: datetime.datetime
    good: bool  # right, without help


@dataclass
class PracticeSet:
    set_id: uuid.UUID
    course: CoursePage | None  # None when nothing is due
    questions: list[PracticeQuestion]


def due_date(answers: Iterable[Answer]) -> datetime.date:
    """The day a skill comes back. ``answers`` holds at least one, oldest first."""
    good_days: set[datetime.date] = set()
    last = datetime.date.min
    for answer in answers:
        last = timezone.localdate(answer.at)
        if answer.good:
            good_days.add(last)
        else:
            good_days.clear()
    if not good_days:
        return last
    return last + datetime.timedelta(days=INTERVALS[min(len(good_days), len(INTERVALS)) - 1])


def _learnt_skills(user: User, course_slug: str | None) -> set[Skill]:
    """The skills asked about in the lessons this learner has finished.

    Only open lessons of open courses count, as for reading a lesson.
    """
    courses = CoursePage.objects.live().public()
    if course_slug is not None:
        courses = courses.filter(slug=course_slug)
    course_ids = dict(courses.values_list("path", "pk"))
    if not course_ids:
        return set()
    lessons = (
        LessonPage.objects.live()
        .public()
        .filter(progress_records__user=user)
        .only("path", "content")
    )
    skills: set[Skill] = set()
    for lesson in lessons:
        course_id = course_ids.get(lesson.path[: -LessonPage.steplen])
        if course_id is None:
            continue
        for card in lesson.content.raw_data:
            if card["type"] in SCORED_CARD:
                slug = (card["value"].get("skill") or "").strip()
                if slug:
                    skills.add(Skill(course_id, slug))
    return skills


def _answers(user: User) -> dict[Skill, list[Answer]]:
    """Everything the learner has answered, by skill, oldest first."""
    result = ("skill", "correct", "helped", "created_at")
    rows = [
        *FirstAnswer.objects.filter(user=user).values_list("course_id", *result),
        *PracticeAnswer.objects.filter(user=user).values_list("question__course_id", *result),
    ]
    by_skill: dict[Skill, list[Answer]] = defaultdict(list)
    for course_id, slug, correct, helped, at in sorted(rows, key=lambda row: row[4]):
        by_skill[Skill(course_id, slug)].append(Answer(at, correct and not helped))
    return by_skill


def _due_skills(skills: Iterable[Skill], answers: dict[Skill, list[Answer]]) -> list[Skill]:
    """The skills due by today, the most overdue first, then the weakest.

    A skill with no answers was learnt before answers were saved. It is due
    once, after all the others, so an old learner's skills come a few a day.
    """
    today = timezone.localdate()
    ranked: list[tuple[datetime.date, float, Skill]] = []
    for skill in skills:
        history = answers.get(skill)
        if not history:
            ranked.append((datetime.date.max, 0, skill))
            continue
        due = due_date(history)
        if due <= today:
            recent = history[-RECENT:]
            ranked.append((due, sum(answer.good for answer in recent) / len(recent), skill))
    return [skill for _due, _strength, skill in sorted(ranked)]


def choose_set(user: User, course_slug: str | None = None) -> PracticeSet:
    """The questions to practise now; none when nothing is due.

    A set keeps to one course: the one named, else the one with the most overdue skill.
    """
    skills = _learnt_skills(user, course_slug)
    due = _due_skills(skills, _answers(user)) if skills else []
    pool: dict[Skill, list[PracticeQuestion]] = defaultdict(list)
    seen: dict[int, datetime.datetime] = {}
    if due:
        questions = PracticeQuestion.objects.filter(
            course_id__in={skill.course_id for skill in due}, retired=False
        )
        for question in questions.order_by("position"):
            pool[Skill(question.course_id, question.skill)].append(question)
        # Oldest first, so the latest answer to each question is the one kept.
        seen = dict(
            PracticeAnswer.objects.filter(user=user)
            .order_by("created_at")
            .values_list("question_id", "created_at")
        )

    # The first due skill that has questions says which course this set is for.
    course_id = next((skill.course_id for skill in due if pool[skill]), None)
    picked: list[list[PracticeQuestion]] = []
    left = SET_SIZE
    for skill in due:
        if skill.course_id != course_id:
            continue
        # Unseen ones in the author's order, then the one seen longest ago.
        fresh = [question for question in pool[skill] if question.pk not in seen]
        old = sorted(
            (question for question in pool[skill] if question.pk in seen),
            key=lambda question: seen[question.pk],
        )
        chosen = (fresh + old)[: min(PER_SKILL, left)]
        if chosen:
            picked.append(chosen)
            left -= len(chosen)
        if not left:
            break
    # One question of each skill, then the second ones: mixed skills are remembered better.
    mixed = [row[turn] for turn in range(PER_SKILL) for row in picked if turn < len(row)]
    course = CoursePage.objects.filter(pk=course_id).first() if course_id else None
    return PracticeSet(uuid.uuid4(), course, mixed)


def skill_names(chosen: PracticeSet) -> list[dict[str, str]]:
    """The skills the set covers, each once, in the order they come up."""
    names = dict(
        CourseSkill.objects.filter(chapter__page=chosen.course).values_list("slug", "name")
    )
    return [
        {"slug": slug, "name": names[slug]}
        for slug in dict.fromkeys(question.skill for question in chosen.questions)
        if slug in names  # one deleted from the course since its questions were loaded
    ]


def as_stream(questions: Iterable[PracticeQuestion]) -> StreamValue:
    """The questions as a lesson's content, each block's id being its question's."""
    block = cast(StreamBlock, LessonPage.content.field.stream_block)
    cards: list[dict[str, Any]] = [
        {"type": question.card_type, "value": question.value, "id": str(question.pk)}
        for question in questions
    ]
    return cast(StreamValue, block.to_python(cards))


def record(
    user: User, set_id: uuid.UUID, question_id: int, *, correct: bool, helped: bool
) -> bool | None:
    """Save a try. False if this set's is already saved, None if there is no such question.

    `helped` is the client's word. Only it knows whether the help came before this try:
    a learner may ask the tutor after it, or have asked in an earlier set.
    """
    question = PracticeQuestion.objects.filter(
        pk=question_id, course__in=CoursePage.objects.live().public()
    ).first()
    if question is None:
        return None
    _, created = PracticeAnswer.objects.get_or_create(
        user=user,
        set_id=set_id,
        question=question,
        defaults={"skill": question.skill, "correct": correct, "helped": helped},
    )
    return created
