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
    if not groups:
        names = " or ".join(RESTRICTED_TO_GROUPS)
        raise ImportProblems(
            [Problem(COURSE_SOURCE, "", f"no {names} group to keep the course private to")]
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
    chapter_spec: ChapterSpec, chapter: CourseChapter | None, report: ImportReport
) -> CourseChapter:
    """The chapter as the files describe it, reusing its row and its skills' rows."""
    if chapter is None:
        chapter = CourseChapter()
        existing_skills: list[CourseSkill] = []
    else:
        existing_skills = list(chapter.skills.order_by("sort_order"))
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


def _set_chapters(
    course: CoursePage, spec: CourseSpec, chapter_keys: dict[str, int], report: ImportReport
) -> None:
    """Put the files' chapters first, in their order, then any others the course has.

    Every existing row stays in the list, so modelcluster deletes none of them.
    """
    existing: dict[int, CourseChapter] = {}
    if course.pk is not None:
        existing = {
            c.pk: c for c in CourseChapter.objects.filter(page=course).order_by("sort_order")
        }
    chapters: list[CourseChapter] = []
    for chapter_spec in spec.chapters:
        chapter_id = chapter_keys.get(chapter_spec.key)
        chapter = existing.pop(chapter_id, None) if chapter_id is not None else None
        chapters.append(_build_chapter(chapter_spec, chapter, report))
    for chapter in existing.values():
        chapters.append(chapter)
        report.kept.append(f"chapter {chapter.title!r} (id {chapter.pk}): not in the files, kept")
    for order, chapter in enumerate(chapters):
        chapter.sort_order = order
    course.chapters = chapters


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
    groups = _restriction_groups()
    label = f"course {spec.slug} ({COURSE_SOURCE})"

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
        _set_chapters(course, spec, chapter_keys, report)
        report.updated.append(f"{label}: updated and published, still private")
    else:
        course = CoursePage(live=False)
        _set_fields(course, spec)
        _set_chapters(course, spec, {}, report)
        index.add_child(instance=course)
        restriction = PageViewRestriction.objects.create(
            page=course, restriction_type=PageViewRestriction.GROUPS
        )
        restriction.groups.set(groups)
        report.created.append(f"{label}: created, published and private to editors")

    # Save the rows first so every chapter and skill, new ones included, has its
    # id in the revision; a revision holding a row without one would recreate
    # that row (and unlink its lessons) when it is later published or reverted to.
    file_chapters = list(course.chapters.all())[: len(spec.chapters)]
    course.save()
    revision = course.save_revision()
    revision.publish()
    CourseImportRecord.objects.update_or_create(
        page=course,
        defaults={
            "source": COURSE_SOURCE,
            "source_hash": spec.source_hash,
            "revision": revision,
            "chapter_keys": {
                chapter_spec.key: chapter.pk
                for chapter_spec, chapter in zip(spec.chapters, file_chapters)
            },
        },
    )
    return cast(CoursePage, CoursePage.objects.get(pk=course.pk))
