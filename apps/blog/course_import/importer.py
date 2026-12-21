"""Save checked course specs to the database.

``import_outline`` creates or updates the course page with its chapters and
skills, publishes it behind a view restriction to the editors' groups, and
records what it saved so a later import can tell an untouched course from one
edited in Wagtail. Chapters are matched to their rows through the record's
``chapter_keys`` and skills by slug within their chapter, so their ids, and
every lesson's link to a chapter, survive renames and reordering.

Nothing here opens a transaction: the caller wraps the whole import in one.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import cast

from django.contrib.auth.models import Group
from wagtail.models import PageViewRestriction

from apps.blog.course_import.files import ChapterSpec, CourseSpec, Problem
from apps.blog.models import (
    CourseChapter,
    CourseImportRecord,
    CoursePage,
    CourseSkill,
    LearningIndexPage,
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


def _build_chapter(
    chapter_spec: ChapterSpec, chapter: CourseChapter, report: ImportReport
) -> CourseChapter:
    """The chapter as the files describe it, reusing its row's skill rows by slug."""
    existing_skills: list[CourseSkill] = []
    if chapter.pk is not None:
        existing_skills = list(CourseSkill.objects.filter(chapter=chapter).order_by("sort_order"))
    chapter.title = chapter_spec.title
    chapter.description = chapter_spec.description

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
