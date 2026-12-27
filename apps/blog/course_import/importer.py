"""Save checked course specs to the database.

``import_outline`` creates or updates the course page with its chapters and
skills, publishes it behind a view restriction to the editors' groups, and
records what it saved so a later import can tell an untouched course from one
edited in Wagtail. Chapters are matched to their rows through the record's
``chapter_keys`` and skills by slug across the whole course (a skill may move
between chapters), so their ids, and every lesson's link to a chapter, survive
renames and reordering.

``import_course`` is the entry point: it checks the whole course folder before
writing anything, then in one transaction saves the outline and every lesson
as a Wagtail draft. ``import_outline`` opens no transaction of its own.
"""

from __future__ import annotations

import copy
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any, cast

from django.conf import settings
from django.contrib.auth.models import Group
from django.core.exceptions import ValidationError
from django.db import transaction
from wagtail import blocks
from wagtail.blocks import StreamValue
from wagtail.models import Page, PageViewRestriction

from apps.blog.chapters import SCORED_CARD, LessonSlot, content_problems, order_problems
from apps.blog.course_import.files import ChapterSpec, CourseSpec, LessonSpec, Problem, read_course
from apps.blog.course_import.pool import read_pool
from apps.blog.lesson_videos import recap_problem
from apps.blog.lesson_voices import Card, lesson_cards
from apps.blog.models import (
    ConceptLesson,
    CourseChapter,
    CourseImportRecord,
    CoursePage,
    CourseSkill,
    LearningIndexPage,
    LessonPage,
    LessonVideo,
    LessonVoice,
)

COURSE_SOURCE = "course.json"
RESTRICTED_TO_GROUPS = ("Editors", "Moderators")


@dataclass
class ImportReport:
    """Human-readable lines for each outcome of an import."""

    database: str
    created: list[str]
    updated: list[str]
    unchanged: list[str]
    refused: list[str]
    orphaned: list[str]
    kept: list[str]


class ImportProblems(Exception):
    """The import cannot go ahead; ``problems`` says why."""

    def __init__(self, problems: list[Problem]) -> None:
        super().__init__("\n".join(str(problem) for problem in problems))
        self.problems = problems


def _learning_index() -> LearningIndexPage:
    indexes = list(LearningIndexPage.objects.all()[:2])
    if len(indexes) != 1:
        found = "no" if not indexes else "more than one"
        raise ImportProblems(
            [Problem(COURSE_SOURCE, "", f"there is {found} learning index page to put it under")]
        )
    return cast(LearningIndexPage, indexes[0])


def _restriction_groups() -> list[Group]:
    groups = list(Group.objects.filter(name__in=RESTRICTED_TO_GROUPS))
    missing = sorted(set(RESTRICTED_TO_GROUPS) - {group.name for group in groups})
    if missing:
        raise ImportProblems(
            [
                Problem(
                    COURSE_SOURCE,
                    "",
                    f"the {' and '.join(missing)} group is missing, so the course "
                    "cannot be kept private",
                )
            ]
        )
    return groups


def _check_course_code(spec: CourseSpec, existing: CoursePage | None) -> None:
    others = CoursePage.objects.filter(course_code=spec.course_code)
    if existing is not None:
        others = others.exclude(pk=existing.pk)
    other = others.first()
    if other is not None:
        raise ImportProblems(
            [
                Problem(
                    COURSE_SOURCE,
                    "course_code",
                    f"{spec.course_code!r} is already used by the course {other.slug!r}",
                )
            ]
        )


def _refusal(course: CoursePage) -> str | None:
    """Why the importer must leave this existing course alone, if it must."""
    if not course.get_view_restrictions().exists():
        return "public"
    record = CourseImportRecord.objects.filter(page=course).first()
    if record is None:
        return "not made by the importer"
    if record.edited_since_import():
        return "edited in Wagtail since the last import"
    return None


def _set_fields(course: CoursePage, spec: CourseSpec) -> None:
    course.title = spec.title
    course.slug = spec.slug
    course.course_code = spec.course_code
    course.short_description = spec.short_description
    course.detailed_description = spec.detailed_description
    course.difficulty_level = spec.difficulty_level
    course.estimated_duration = spec.estimated_duration
    course.is_free = spec.is_free
    course.welcome = spec.welcome


def _video(slug: str) -> LessonVideo | None:
    """The video a file names, or None when it names none; ``_video_problems`` ran first."""
    return LessonVideo.objects.get(slug=slug) if slug else None


def _video_problems(
    spec: CourseSpec | None, lessons: list[LessonSpec], problems: list[Problem]
) -> None:
    """A video is uploaded in Wagtail, not imported, so the files may only name one that is there."""
    named = [
        (COURSE_SOURCE, f"chapter {position}", chapter.end_video)
        for position, chapter in enumerate(spec.chapters if spec is not None else [], start=1)
    ]
    named += [(lesson.source, "intro_video", lesson.intro_video) for lesson in lessons]
    named += [(lesson.source, "recap_video", lesson.recap_video) for lesson in lessons]
    wanted = {slug for _source, _where, slug in named if slug}
    known = {video.slug: video for video in LessonVideo.objects.filter(slug__in=wanted)}
    for source, where, slug in named:
        if slug and slug not in known:
            problems.append(
                Problem(source, where, f"there is no lesson video with the slug {slug!r}")
            )
    for lesson in lessons:
        recap = known.get(lesson.recap_video)
        if recap is None:
            continue
        last: dict[str, Any] = lesson.cards[-1] if lesson.cards else {}
        why = recap_problem(recap, last.get("type", ""), last.get("value"))
        if why is not None:
            problems.append(
                Problem(lesson.source, "recap_video", f"the video {recap.slug!r} {why}")
            )


def _build_chapter(
    chapter_spec: ChapterSpec, chapter: CourseChapter, report: ImportReport
) -> CourseChapter:
    """The chapter as the files describe it, reusing its row's skill rows by slug."""
    existing_skills: list[CourseSkill] = []
    if chapter.pk is not None:
        existing_skills = list(CourseSkill.objects.filter(chapter=chapter).order_by("sort_order"))
    chapter.title = chapter_spec.title
    chapter.description = chapter_spec.description
    chapter.end_video = _video(chapter_spec.end_video)

    by_slug = {skill.slug: skill for skill in existing_skills}
    skills: list[CourseSkill] = []
    for skill_spec in chapter_spec.skills:
        skill = by_slug.pop(skill_spec.slug, None) or CourseSkill(slug=skill_spec.slug)
        skill.name = skill_spec.name
        skill.description = skill_spec.description
        skills.append(skill)
    for skill in existing_skills:
        if skill.slug in by_slug:
            skills.append(skill)
            report.kept.append(
                f"skill {skill.slug} in chapter {chapter.title!r}: not in the files, kept"
            )
    for order, skill in enumerate(skills):
        skill.sort_order = order
    chapter.skills = skills
    return chapter


def _move_skills(course: CoursePage, spec: CourseSpec, rows: list[CourseChapter]) -> None:
    """Move each existing skill to the chapter the files now put it in, keeping its row.

    A skill slug is used once in the whole course, so skills are matched by slug
    across all its chapters, not only within one.
    """
    skills = {skill.slug: skill for skill in CourseSkill.objects.filter(chapter__page=course)}
    for chapter_spec, row in zip(spec.chapters, rows):
        for skill_spec in chapter_spec.skills:
            skill = skills.get(skill_spec.slug)
            if skill is not None and skill.chapter_id != row.pk:
                CourseSkill.objects.filter(pk=skill.pk).update(chapter=row)


def _set_chapters(
    course: CoursePage, spec: CourseSpec, chapter_keys: dict[str, int], report: ImportReport
) -> list[CourseChapter]:
    """Put the files' chapters first, in their order, then any others the course has.

    Every existing row stays in the list, so modelcluster deletes none of them.
    On a re-import a chapter new to the files gets its row at once, so a skill
    can be moved into it. Returns the files' chapters, in the files' order.
    """
    existing: dict[int, CourseChapter] = {}
    if course.pk is not None:
        existing = {
            c.pk: c for c in CourseChapter.objects.filter(page=course).order_by("sort_order")
        }
    rows: list[CourseChapter] = []
    for chapter_spec in spec.chapters:
        chapter_id = chapter_keys.get(chapter_spec.key)
        chapter = existing.pop(chapter_id, None) if chapter_id is not None else None
        if chapter is None:
            chapter = CourseChapter(title=chapter_spec.title)
            if course.pk is not None:
                chapter.page = course
                chapter.sort_order = len(spec.chapters) + len(existing) + len(rows)
                chapter.save()
        rows.append(chapter)
    if course.pk is not None:
        _move_skills(course, spec, rows)

    chapters = [
        _build_chapter(chapter_spec, row, report) for chapter_spec, row in zip(spec.chapters, rows)
    ]
    for chapter in existing.values():
        chapters.append(chapter)
        report.kept.append(f"chapter {chapter.title!r} (id {chapter.pk}): not in the files, kept")
    for order, chapter in enumerate(chapters):
        chapter.sort_order = order
    course.chapters = chapters
    return chapters[: len(spec.chapters)]


def _new_chapter_keys(
    course: CoursePage,
    spec: CourseSpec,
    old_keys: dict[str, int],
    file_chapters: list[CourseChapter],
) -> dict[str, int]:
    """The files' chapter keys, plus old keys of chapters the course still has.

    Keeping the key of a chapter dropped from the files means restoring it
    later finds its row again rather than making a second one.
    """
    still_there = set(CourseChapter.objects.filter(page=course).values_list("pk", flat=True))
    keys = {key: pk for key, pk in old_keys.items() if pk in still_there}
    keys.update(
        {
            chapter_spec.key: chapter.pk
            for chapter_spec, chapter in zip(spec.chapters, file_chapters)
        }
    )
    return keys


def import_outline(spec: CourseSpec, report: ImportReport) -> CoursePage:
    """Create or update the course page, publish it and keep it private to editors.

    A course that is public, or edited in Wagtail since the last import, is
    refused and left as it is; one whose files match the last import is left
    unchanged. Raises ``ImportProblems`` when the course cannot be placed.
    """
    index = _learning_index()
    course = cast(
        CoursePage | None, CoursePage.objects.child_of(index).filter(slug=spec.slug).first()
    )
    _check_course_code(spec, course)
    label = f"course {spec.slug} ({COURSE_SOURCE})"
    chapter_keys: dict[str, int] = {}

    if course is not None:
        reason = _refusal(course)
        if reason is not None:
            report.refused.append(f"{label}: {reason}, not touched")
            return course
        record = CourseImportRecord.objects.get(page=course)
        if record.source_hash == spec.source_hash:
            report.unchanged.append(f"{label}: unchanged")
            return course
        chapter_keys = {key: int(pk) for key, pk in record.chapter_keys.items()}
        _set_fields(course, spec)
        file_chapters = _set_chapters(course, spec, chapter_keys, report)
        report.updated.append(f"{label}: updated and published, still private")
    else:
        groups = _restriction_groups()
        course = CoursePage(live=False)
        _set_fields(course, spec)
        file_chapters = _set_chapters(course, spec, chapter_keys, report)
        index.add_child(instance=course)
        restriction = PageViewRestriction.objects.create(
            page=course, restriction_type=PageViewRestriction.GROUPS
        )
        restriction.groups.set(groups)
        report.created.append(f"{label}: created, published and private to editors")

    # Save the rows first so every chapter and skill, new ones included, has its
    # id in the revision; a revision holding a row without one would recreate
    # that row (and unlink its lessons) when it is later published or reverted to.
    course.save()
    revision = course.save_revision()
    revision.publish()
    CourseImportRecord.objects.update_or_create(
        page=course,
        defaults={
            "source": COURSE_SOURCE,
            "source_hash": spec.source_hash,
            "revision": revision,
            "chapter_keys": _new_chapter_keys(course, spec, chapter_keys, file_chapters),
        },
    )
    return cast(CoursePage, CoursePage.objects.get(pk=course.pk))


# --- the whole course -------------------------------------------------------

CREATE, UPDATE, UNCHANGED, REFUSED = "create", "update", "unchanged", "refused"


def _voice(slug: str) -> LessonVoice | None:
    """The voice a file names, or None when it names none; ``_voice_problems`` ran first."""
    return LessonVoice.objects.get(slug=slug) if slug else None


def _voice_problems(lessons: list[LessonSpec], problems: list[Problem]) -> None:
    """A voice is loaded by its own command, so a file may only name one that is there."""
    wanted = {lesson.voice for lesson in lessons if lesson.voice}
    known = set(LessonVoice.objects.filter(slug__in=wanted).values_list("slug", flat=True))
    for lesson in lessons:
        if lesson.voice and lesson.voice not in known:
            problems.append(
                Problem(
                    lesson.source,
                    "voice",
                    f"there is no lesson voice with the slug {lesson.voice!r} "
                    "(manage.py load_voice)",
                )
            )


@dataclass
class _LessonPlan:
    """What the import will do with one lesson file, decided before any write."""

    spec: LessonSpec
    content: StreamValue | None
    page: LessonPage | None
    record: CourseImportRecord | None
    action: str
    reason: str = ""


@dataclass
class _CourseState:
    """The course as it is before the import, and what the import will do to it."""

    course: CoursePage | None
    record: CourseImportRecord | None
    outline_changes: bool  # created or updated, so every chapter key gets a row
    refusal: str | None
    chapter_ids: list[int]  # the course's chapter rows, in their order


def _stream_block() -> blocks.StreamBlock:
    return cast(blocks.StreamBlock, LessonPage.content.field.stream_block)


def _lesson_label(spec: LessonSpec) -> str:
    return f"lesson {spec.slug} ({spec.source})"


def _concept_ids(lessons: list[LessonSpec]) -> dict[str, int]:
    values = [
        card["value"].get("lesson")
        for lesson in lessons
        for card in lesson.cards
        if card["type"] == "concept_card" and isinstance(card["value"], dict)
    ]
    wanted = {slug for slug in values if isinstance(slug, str)}
    return dict(ConceptLesson.objects.filter(slug__in=wanted).values_list("slug", "pk"))


def _prepare_cards(
    spec: LessonSpec, concept_ids: dict[str, int], problems: list[Problem]
) -> tuple[list[dict[str, Any]], set[int]]:
    """The cards with concept slugs swapped for ids and bad skill values blanked.

    Also returns the positions of the cards already reported, so their
    follow-on errors are not reported again.
    """
    cards = copy.deepcopy(spec.cards)
    failed: set[int] = set()
    for index, card in enumerate(cards):
        if not isinstance(card["value"], dict):
            continue
        skill = card["value"].get("skill")
        if card["type"] in SCORED_CARD and skill is not None and not isinstance(skill, str):
            where = f"card {index + 1} ({card['type']})"
            problems.append(Problem(spec.source, where, "'skill' must be a skill slug"))
            card["value"]["skill"] = ""
            failed.add(index)
        if card["type"] != "concept_card":
            continue
        slug = card["value"].get("lesson")
        if slug is None:
            continue  # the block's own clean() reports the missing lesson
        where = f"card {index + 1} (concept_card)"
        if not isinstance(slug, str):
            problems.append(Problem(spec.source, where, "'lesson' must be a concept lesson slug"))
        elif slug not in concept_ids:
            problems.append(
                Problem(spec.source, where, f"there is no concept lesson with the slug {slug!r}")
            )
        else:
            card["value"]["lesson"] = concept_ids[slug]
            continue
        card["value"]["lesson"] = None
        failed.add(index)
    return cards, failed


def printed_cards(spec: LessonSpec) -> list[Card]:
    """The file's cards as a lesson made from it shows them, for a voice to be matched with.

    Raises ``ImportProblems`` when the cards could not be imported.
    """
    problems: list[Problem] = []
    content = _check_content(spec, None, _concept_ids([spec]), problems)
    if content is None:
        raise ImportProblems(problems)
    return lesson_cards(content)


def _error_messages(error: ValidationError, label: str = "") -> list[str]:
    """Flatten a block's validation error into messages naming the field at fault."""
    prefix = f"{label}: " if label else ""
    block_errors = getattr(error, "block_errors", None)
    if block_errors is None:
        return [prefix + message for message in error.messages]
    messages: list[str] = []
    for child in error.non_block_errors.as_data():  # type: ignore[attr-defined]
        messages.extend(_error_messages(child, label))
    for key, child in block_errors.items():
        if isinstance(key, int):
            name = f"{label}[{key}]"
        else:
            name = f"{label}.{key}" if label else str(key)
        messages.extend(_error_messages(child, name))
    return messages


def _check_content(
    spec: LessonSpec,
    allowed: set[str] | None,
    concept_ids: dict[str, int],
    problems: list[Problem],
    *,
    needs_final_quiz: bool = True,
) -> StreamValue | None:
    """The lesson's content, cleaned, or None when it breaks a rule."""
    before = len(problems)
    cards, failed = _prepare_cards(spec, concept_ids, problems)
    stream_block = _stream_block()
    value = stream_block.to_python(cards)
    cleaned: StreamValue | None = None
    try:
        cleaned = stream_block.clean(value)
    except ValidationError as error:
        # The stream's own errors, then each card's, named by its position.
        non_block = getattr(error, "non_block_errors", None)
        whole = non_block.as_data() if non_block is not None else [error]
        for stream_error in whole:
            for message in stream_error.messages:
                problems.append(Problem(spec.source, "content", message))
        for index, card_error in getattr(error, "block_errors", {}).items():
            if index in failed:
                continue
            where = f"card {index + 1} ({cards[index]['type']})"
            for message in _error_messages(card_error):
                problems.append(Problem(spec.source, where, message))
    try:
        messages = content_problems(
            cleaned if cleaned is not None else value,
            allowed,
            needs_final_quiz=needs_final_quiz,
        )
    except (TypeError, ValueError, AttributeError):
        if cleaned is not None:
            raise
        # Only an uncleaned value can be this far off, and its errors are above.
        rules = "skills, quizzes, the final quiz" if needs_final_quiz else "skills, quizzes"
        messages = [f"the lesson rules ({rules}) are checked once the errors above are fixed"]
    for message in messages:
        if not any(message.startswith(f"Card {index + 1} ") for index in failed):
            problems.append(Problem(spec.source, "content", message))
    return cleaned if len(problems) == before else None


def _allowed_skills(spec: CourseSpec) -> dict[str, set[str]]:
    """Per chapter key: its skills and those of every chapter before it in the files."""
    allowed: dict[str, set[str]] = {}
    so_far: set[str] = set()
    for chapter in spec.chapters:
        so_far = so_far | {skill.slug for skill in chapter.skills}
        allowed[chapter.key] = so_far
    return allowed


def _allowed_skills_of_rows(state: _CourseState) -> dict[str, set[str]]:
    """Per chapter key: the skills of its row and of every row before it, as saved.

    Used when the import leaves the outline as it is, so the course's own
    chapters and skills, not the files', are what a lesson may use.
    """
    keys = state.record.chapter_keys if state.record is not None else {}
    key_of = {int(pk): key for key, pk in keys.items()}
    allowed: dict[str, set[str]] = {}
    so_far: set[str] = set()
    for chapter in CourseChapter.objects.filter(page=state.course).order_by("sort_order"):
        so_far = so_far | {skill.slug for skill in chapter.skills.all()}
        if chapter.pk in key_of:
            allowed[key_of[chapter.pk]] = so_far
    return allowed


def _course_state(spec: CourseSpec, problems: list[Problem]) -> _CourseState | None:
    """Find the course and foresee what ``import_outline`` will do with it."""
    try:
        index = _learning_index()
        course = cast(
            CoursePage | None, CoursePage.objects.child_of(index).filter(slug=spec.slug).first()
        )
        _check_course_code(spec, course)
        if course is None:
            _restriction_groups()
    except ImportProblems as error:
        problems.extend(error.problems)
        return None
    if course is None:
        return _CourseState(None, None, True, None, [])
    record = CourseImportRecord.objects.filter(page=course).first()
    refusal = _refusal(course)
    outline_changes = refusal is None and (record is None or record.source_hash != spec.source_hash)
    chapter_ids = list(
        CourseChapter.objects.filter(page=course)
        .order_by("sort_order")
        .values_list("pk", flat=True)
    )
    return _CourseState(course, record, outline_changes, refusal, chapter_ids)


def _plan_lessons(
    state: _CourseState, lessons: list[LessonSpec], contents: dict[str, StreamValue | None]
) -> tuple[list[_LessonPlan], list[LessonPage]]:
    """Match each file to a page (by its record's source, then by slug) and decide.

    Returns the plans and the course's lesson pages no file matched.
    """
    pages: list[LessonPage] = []
    if state.course is not None:
        pages = list(LessonPage.objects.child_of(state.course).order_by("lesson_number", "path"))
    records = {
        record.page_id: record
        for record in CourseImportRecord.objects.filter(page__in=[page.pk for page in pages])
    }
    by_source = {records[page.pk].source: page for page in pages if page.pk in records}
    claimed: dict[str, LessonPage] = {}
    for spec in lessons:
        page = by_source.get(spec.source)
        if page is not None:
            claimed[spec.source] = page
    taken = {page.pk for page in claimed.values()}
    by_slug = {page.slug: page for page in pages if page.pk not in taken}
    for spec in lessons:
        if spec.source not in claimed and spec.slug in by_slug:
            page = by_slug.pop(spec.slug)
            claimed[spec.source] = page
            taken.add(page.pk)

    plans: list[_LessonPlan] = []
    for spec in lessons:
        content = contents.get(spec.source)
        page = claimed.get(spec.source)
        if page is None:
            plans.append(_LessonPlan(spec, content, None, None, CREATE))
            continue
        record = records.get(page.pk)
        if record is None:
            plans.append(
                _LessonPlan(spec, content, page, None, REFUSED, "not made by the importer")
            )
        elif page.live:
            plans.append(_LessonPlan(spec, content, page, record, REFUSED, "live"))
        elif record.edited_since_import():
            plans.append(
                _LessonPlan(
                    spec, content, page, record, REFUSED, "edited in Wagtail since the last import"
                )
            )
        elif record.source == spec.source and record.source_hash == spec.source_hash:
            plans.append(_LessonPlan(spec, content, page, record, UNCHANGED))
        else:
            plans.append(_LessonPlan(spec, content, page, record, UPDATE))
    return plans, [page for page in pages if page.pk not in taken]


def _chapter_problems(
    state: _CourseState, plans: list[_LessonPlan], problems: list[Problem]
) -> None:
    """A lesson needs a chapter row, which a course the importer leaves alone may lack."""
    if state.outline_changes:
        return
    keys = state.record.chapter_keys if state.record is not None else {}
    with_rows = {key for key, pk in keys.items() if int(pk) in state.chapter_ids}
    reason = state.refusal or "unchanged"
    for plan in plans:
        if plan.action in (CREATE, UPDATE) and plan.spec.chapter not in with_rows:
            problems.append(
                Problem(
                    plan.spec.source,
                    "chapter",
                    f"the course has no chapter {plan.spec.chapter!r} yet, and the import "
                    f"leaves the course as it is ({reason})",
                )
            )


def _order_check(
    spec: CourseSpec,
    state: _CourseState,
    plans: list[_LessonPlan],
    others: list[LessonPage],
    problems: list[Problem],
) -> None:
    """Run the chapter-order rules over every lesson the course will have.

    Chapter rows may not exist yet, so chapters get stand-in ids: the files'
    chapters their position in the files, any other chapter minus its row id.
    """
    position = {chapter.key: number for number, chapter in enumerate(spec.chapters)}
    keys = state.record.chapter_keys if state.record is not None else {}
    stand_in = {int(pk): position[key] for key, pk in keys.items() if key in position}

    def of_row(chapter_id: int | None) -> int | None:
        if chapter_id is None:
            return None
        return stand_in.get(chapter_id, -chapter_id)

    if state.outline_changes:
        order = list(range(len(spec.chapters)))
        order += [of_row(pk) for pk in state.chapter_ids if of_row(pk) not in order]  # type: ignore[misc]
    else:
        order = [cast(int, of_row(pk)) for pk in state.chapter_ids]

    slots: list[LessonSlot] = []
    for plan in plans:
        if plan.action == REFUSED and plan.page is not None:
            others = [*others, plan.page]
            continue
        lesson = plan.spec
        slots.append(
            LessonSlot(
                lesson.title, lesson.number, position[lesson.chapter], lesson.is_chapter_quiz
            )
        )
    for page in others:
        slots.append(
            LessonSlot(
                page.title, page.lesson_number, of_row(page.chapter_id), page.is_chapter_quiz
            )
        )
    for message in order_problems(slots, order):
        problems.append(Problem("lessons", "chapter order", message))


def _slug_problems(state: _CourseState, plans: list[_LessonPlan], problems: list[Problem]) -> None:
    """Two pages of the course may not end up with the same slug."""
    final: dict[int, str] = {}
    if state.course is not None:
        final = dict(Page.objects.child_of(state.course).values_list("pk", "slug"))
    for plan in plans:
        if plan.action == UPDATE and plan.page is not None:
            final[plan.page.pk] = plan.spec.slug
    claimed: set[str] = set()
    for plan in plans:
        if plan.action not in (CREATE, UPDATE):
            continue
        own = plan.page.pk if plan.page is not None else None
        taken = any(slug == plan.spec.slug for pk, slug in final.items() if pk != own)
        if plan.action == CREATE:
            taken = taken or plan.spec.slug in claimed
            claimed.add(plan.spec.slug)
        if taken:
            problems.append(
                Problem(
                    plan.spec.source,
                    "slug",
                    f"another page of the course already has the slug {plan.spec.slug!r}",
                )
            )


def _set_lesson_fields(page: LessonPage, spec: LessonSpec, content: StreamValue) -> None:
    page.title = spec.title
    page.slug = spec.slug
    page.lesson_number = spec.number
    page.is_chapter_quiz = spec.is_chapter_quiz
    page.estimated_duration = spec.estimated_duration
    page.intro = spec.intro
    page.intro_video = _video(spec.intro_video)
    page.recap_video = _video(spec.recap_video)
    page.voice = _voice(spec.voice)
    page.content = content


def _create_lesson(
    course: CoursePage, spec: LessonSpec, content: StreamValue, chapter_id: int
) -> LessonPage:
    page = LessonPage(live=False, chapter_id=chapter_id)
    _set_lesson_fields(page, spec, content)
    course.add_child(instance=page)
    revision = page.save_revision()
    CourseImportRecord.objects.create(
        page=page, source=spec.source, source_hash=spec.source_hash, revision=revision
    )
    return page


def _free_slugs(plans: list[_LessonPlan]) -> None:
    """Give every lesson about to be renamed a temporary slug first.

    Two lessons swapping slugs, or a chain of renames, would otherwise clash
    with a sibling's old slug when the first of them is saved.
    """
    for plan in plans:
        page = plan.page
        if plan.action == UPDATE and page is not None and page.slug != plan.spec.slug:
            page.slug = f"import-renaming-{page.pk}-{uuid.uuid4().hex[:8]}"
            page.save()


def _update_lesson(plan: _LessonPlan, content: StreamValue, chapter_id: int) -> None:
    page = cast(LessonPage, plan.page)
    record = cast(CourseImportRecord, plan.record)
    _set_lesson_fields(page, plan.spec, content)
    page.chapter_id = chapter_id
    page.save()
    record.revision = page.save_revision()
    record.source = plan.spec.source
    record.source_hash = plan.spec.source_hash
    record.save()


def _course_line(spec: CourseSpec, state: _CourseState) -> tuple[str, str]:
    """Which report list a dry run puts the course in, and the line."""
    label = f"course {spec.slug} ({COURSE_SOURCE})"
    if state.course is None:
        return "created", f"{label}: would be created, published and private to editors"
    if state.refusal is not None:
        return "refused", f"{label}: {state.refusal}, would not be touched"
    if state.outline_changes:
        return "updated", f"{label}: would be updated and published, still private"
    return "unchanged", f"{label}: unchanged"


def _report_plan(report: ImportReport, plan: _LessonPlan, dry_run: bool) -> None:
    label = _lesson_label(plan.spec)
    would = "would be " if dry_run else ""
    if plan.action == REFUSED:
        not_touched = "would not be touched" if dry_run else "not touched"
        report.refused.append(f"{label}: {plan.reason}, {not_touched}")
    elif plan.action == UNCHANGED:
        report.unchanged.append(f"{label}: unchanged")
    elif plan.action == CREATE:
        report.created.append(f"{label}: {would}created as a draft")
    else:
        report.updated.append(f"{label}: {would}updated, still a draft")


def _orphan_lines(others: list[LessonPage]) -> list[str]:
    records = CourseImportRecord.objects.filter(page__in=[page.pk for page in others])
    return [
        f"lesson {record.page.slug}: its file {record.source} is gone, kept"
        for record in records.select_related("page").order_by("source")
    ]


def _new_report() -> ImportReport:
    return ImportReport(
        database=str(settings.DATABASES["default"]["NAME"]),
        created=[],
        updated=[],
        unchanged=[],
        refused=[],
        orphaned=[],
        kept=[],
    )


def import_course(course_dir: Path, *, dry_run: bool = False) -> ImportReport:
    """Check the course folder, then save its outline and lessons in one transaction.

    Every problem in the whole course is found before anything is written and
    raised together as ``ImportProblems``. Lessons are saved as drafts; a lesson
    that is live, edited in Wagtail or not made by the importer is refused and
    left as it is. ``dry_run`` checks everything and writes nothing.
    """
    report = _new_report()
    spec, lessons, problems = read_course(course_dir)
    files_ok = not problems

    state = _course_state(spec, problems) if spec is not None else None
    allowed: dict[str, set[str]] = {}
    if spec is not None:
        if state is not None and not state.outline_changes:
            allowed = _allowed_skills_of_rows(state)
        else:
            allowed = _allowed_skills(spec)
    concept_ids = _concept_ids(lessons)
    _video_problems(spec, lessons, problems)
    _voice_problems(lessons, problems)
    contents = {
        lesson.source: _check_content(
            lesson, allowed.get(lesson.chapter) if spec is not None else None, concept_ids, problems
        )
        for lesson in lessons
    }
    # The pool is only checked: it never joins `lessons`, so no page is planned for it.
    pool, pool_problems = read_pool(course_dir, spec.chapters if spec is not None else None)
    problems.extend(pool_problems)
    # A chapter the course has no row for yet is checked against the files' skills.
    pool_allowed = {**_allowed_skills(spec), **allowed} if spec is not None else {}
    for item in pool:
        _check_content(item, pool_allowed.get(item.chapter), {}, problems, needs_final_quiz=False)

    plans: list[_LessonPlan] = []
    others: list[LessonPage] = []
    if spec is not None and state is not None:
        plans, others = _plan_lessons(state, lessons, contents)
        _chapter_problems(state, plans, problems)
        _slug_problems(state, plans, problems)
        if files_ok:
            _order_check(spec, state, plans, others, problems)

    if problems:
        raise ImportProblems(problems)
    assert spec is not None and state is not None  # nosec B101 - no problems means both exist
    orphans = _orphan_lines(others)
    if dry_run:
        kind, line = _course_line(spec, state)
        getattr(report, kind).append(line)
        for plan in plans:
            _report_plan(report, plan, dry_run=True)
        report.orphaned.extend(orphans)
        return report

    with transaction.atomic():
        course = import_outline(spec, report)
        record = CourseImportRecord.objects.filter(page=course).first()
        chapter_keys = {key: int(pk) for key, pk in (record.chapter_keys if record else {}).items()}
        _free_slugs(plans)
        # Updates first, so a slug a renamed lesson gives up is free for a new one.
        for plan in sorted(plans, key=lambda plan: plan.action != UPDATE):
            if plan.action in (CREATE, UPDATE):
                chapter_id = chapter_keys.get(plan.spec.chapter)
                if chapter_id is None or plan.content is None:
                    raise ImportProblems(
                        [Problem(plan.spec.source, "chapter", "the course has no such chapter")]
                    )
                if plan.action == CREATE:
                    _create_lesson(course, plan.spec, plan.content, chapter_id)
                else:
                    _update_lesson(plan, plan.content, chapter_id)
            _report_plan(report, plan, dry_run=False)
        report.orphaned.extend(orphans)
    return report
