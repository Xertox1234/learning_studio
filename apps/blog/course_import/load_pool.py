"""Load a course's question pool into the database, for practice.

The files are the source: a question is matched to its row by its type and its
question or title, so other edits to it keep the learners' history. One that is
no longer in the files is retired, and comes back if it returns.
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from django.db import transaction

from apps.blog.course_import.files import Problem, read_course
from apps.blog.course_import.importer import COURSE_SOURCE, ImportProblems, _check_content
from apps.blog.course_import.pool import read_pool
from apps.blog.models import CoursePage, CourseSkill
from apps.learning.models import PracticeQuestion


@dataclass
class PoolReport:
    """How many questions met each outcome."""

    added: int = 0
    updated: int = 0
    unchanged: int = 0
    retired: int = 0


def question_key(card_type: str, value: dict[str, Any]) -> str:
    """The same for a card whose answers, code or skill were edited; not for a reworded one.

    A puzzle without a title is known by its code.
    """
    asked = value.get("question") or value.get("title") or value.get("template") or ""
    asked = " ".join(str(asked).split())
    return hashlib.sha256(f"{card_type}\n{asked}".encode()).hexdigest()


def _questions(course_dir: Path) -> tuple[CoursePage, list[PracticeQuestion]]:
    """The course and its pool as unsaved rows. Raises ``ImportProblems``."""
    spec, _lessons, course_problems = read_course(course_dir)
    pool, problems = read_pool(course_dir, spec.chapters if spec is not None else None)
    problems = [p for p in course_problems if p.path == COURSE_SOURCE] + problems
    if spec is None:
        raise ImportProblems(problems)
    course = CoursePage.objects.filter(slug=spec.slug, course_code=spec.course_code).first()
    if course is None:
        message = f"the course {spec.slug!r} is not in this database; import it first"
        raise ImportProblems([*problems, Problem(COURSE_SOURCE, "", message)])
    if not pool and not problems:
        # A wrong folder must not retire every question.
        raise ImportProblems([Problem("pool", "", "the course has no question pool")])

    skills = set(CourseSkill.objects.filter(chapter__page=course).values_list("slug", flat=True))
    rows: list[PracticeQuestion] = []
    sources: dict[str, str] = {}
    for item in pool:
        if _check_content(item, skills, {}, problems, needs_final_quiz=False) is None:
            continue
        # The file's own cards: a stream's stored form gives list items new ids on every load.
        for number, card in enumerate(item.cards, start=1):
            key = question_key(card["type"], card["value"])
            where = f"card {number} ({card['type']})"
            if key in sources:
                message = f"asks the same as {sources[key]}; give it other words"
                problems.append(Problem(item.source, where, message))
                continue
            sources[key] = f"{item.source} {where}"
            rows.append(
                PracticeQuestion(
                    course=course,
                    key=key,
                    skill=card["value"]["skill"].strip(),
                    card_type=card["type"],
                    value=card["value"],
                    position=len(rows),
                )
            )
    if problems:
        raise ImportProblems(problems)
    return course, rows


def load_pool(course_dir: Path, *, dry_run: bool = False) -> PoolReport:
    """Make the database's questions for this course match its pool files."""
    course, wanted = _questions(course_dir)
    report = PoolReport()
    with transaction.atomic():
        saved = {row.key: row for row in PracticeQuestion.objects.filter(course=course)}
        for row in wanted:
            old = saved.pop(row.key, None)
            if old is None:
                report.added += 1
                if not dry_run:
                    row.save()
                continue
            fields = ("skill", "value", "position", "retired")
            changed = [name for name in fields if getattr(old, name) != getattr(row, name)]
            if changed in ([], ["position"]):
                report.unchanged += 1
            else:
                report.updated += 1
            if changed and not dry_run:
                for name in changed:
                    setattr(old, name, getattr(row, name))
                old.save(update_fields=changed)
        gone = [row.pk for row in saved.values() if not row.retired]
        report.retired = len(gone)
        if not dry_run:
            PracticeQuestion.objects.filter(pk__in=gone).update(retired=True)
    return report
