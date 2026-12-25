"""Chapters and skills of a course: the skill list helper and the course form."""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable
from typing import TYPE_CHECKING, Any, NamedTuple

from wagtail.admin.forms import WagtailAdminPageForm
from wagtail.models import Page

if TYPE_CHECKING:
    from wagtail.blocks import StreamValue

    from apps.blog.models import CourseChapter, LessonPage

# Blocks that are a card of their own and worth points.
SCORED_CARD = {"quiz", "fill_blank_code", "multiple_choice_code", "tap_build_code"}

FINAL_QUIZ_ERROR = (
    "A lesson must end with a quiz. Add a Quiz block as the last block before publishing."
)


class SkillInfo(NamedTuple):
    slug: str
    name: str


def skills_of(chapter: CourseChapter) -> list[SkillInfo]:
    """The chapter's skills, in the order the editor put them."""
    return [SkillInfo(skill.slug, skill.name) for skill in chapter.skills.all()]


def chapter_copy_in(course_id: int, chapter: CourseChapter) -> CourseChapter | None:
    """The chapter of another course that is a copy of this one, or None.

    A copy has the same title and skills. When a course has several such chapters,
    they pair up in order.
    """
    skills = [skill.slug for skill in chapter.skills.all()]

    def alike(page_id: int) -> list[CourseChapter]:
        rows = type(chapter).objects.filter(page=page_id, title=chapter.title)
        return [
            row
            for row in rows.order_by("sort_order", "pk")
            if [skill.slug for skill in row.skills.all()] == skills
        ]

    for original, copy in zip(alike(chapter.page_id), alike(course_id)):
        if original.pk == chapter.pk:
            return copy
    return None


def all_quizzes_live(chapters: Iterable[CourseChapter], lessons: Iterable[LessonPage]) -> bool:
    """Whether every chapter has its quiz among `lessons`, the course's live ones.

    Lessons may be published one at a time, so until this is true the course is
    still being written and no learner has completed it.
    """
    with_quiz = {lesson.chapter_id for lesson in lessons if lesson.is_chapter_quiz}
    return all(chapter.pk in with_quiz for chapter in chapters)


class LessonSlot(NamedTuple):
    title: str
    number: int
    chapter_id: int | None
    is_quiz: bool
    pk: int | None = None


def allowed_skills(chapter: CourseChapter) -> set[str]:
    """Slugs of this chapter's skills and those of every chapter before it in the course."""
    slugs: set[str] = set()
    for sibling in chapter.page.chapters.all():  # ordered by sort_order
        slugs.update(skill.slug for skill in sibling.skills.all())
        if sibling.pk == chapter.pk:
            break
    return slugs


def skill_problems(content: StreamValue, allowed: set[str]) -> list[str]:
    """Scored cards must carry a skill slug that is in `allowed`."""
    problems: list[str] = []
    for number, block in enumerate(content, start=1):
        if block.block_type not in SCORED_CARD:
            continue
        label = f"Card {number} ({block.block_type})"
        slug = (block.value.get("skill") or "").strip()
        if not slug:
            problems.append(f"{label} has no skill.")
        elif slug not in allowed:
            problems.append(f'{label}: "{slug}" isn\'t a skill of this chapter or an earlier one.')
    return problems


def content_problems(
    content: StreamValue, allowed: set[str] | None, *, needs_final_quiz: bool = True
) -> list[str]:
    """Every rule a lesson's content must meet; the editor form and the importer share it.

    `allowed` is the skill slugs the lesson may use; `None` means it has no chapter,
    so skills aren't checked. A question pool is not played as a lesson, so it passes
    `needs_final_quiz=False`.
    """
    problems: list[str] = []
    if allowed is not None:
        problems.extend(skill_problems(content, allowed))
    quizzes = [block.value for block in content if block.block_type == "quiz"]
    for number, quiz in enumerate(quizzes, start=1):
        options = list(quiz.get("options") or [])
        answer = quiz.get("correct_answer")
        if not isinstance(answer, int) or not 0 <= answer < len(options):
            problems.append(
                f"Quiz {number}: the correct answer ({answer}) isn't one of its options. "
                f"Options count from 0, so it must be between 0 and {max(len(options) - 1, 0)}."
            )
    if needs_final_quiz and (not len(content) or content[-1].block_type != "quiz"):
        problems.append(FINAL_QUIZ_ERROR)
    return problems


def order_problems(lessons: list[LessonSlot], chapter_order: list[int]) -> list[str]:
    """What is wrong with the numbering of lessons against the chapters' order."""
    problems: list[str] = []
    ordered = sorted(lessons, key=lambda lesson: lesson.number)
    for lesson in ordered:
        if lesson.is_quiz and lesson.chapter_id is None:
            problems.append(f"{lesson.title}: a chapter quiz needs a chapter.")
    runs: list[list[LessonSlot]] = []
    finished: set[int] = set()
    previous: int | None = None
    for lesson in ordered:
        chapter_id = lesson.chapter_id
        if chapter_id is None:
            continue
        if chapter_id == previous:
            runs[-1].append(lesson)
            continue
        if chapter_id in finished:
            problems.append(
                f"{lesson.title}: lessons of a chapter must be numbered one after another."
            )
            continue
        if previous is not None:
            finished.add(previous)
            if (
                previous in chapter_order
                and chapter_id in chapter_order
                and chapter_order.index(chapter_id) < chapter_order.index(previous)
            ):
                problems.append(
                    f"{lesson.title}: its chapter comes earlier in the course than the lessons before it."
                )
        previous = chapter_id
        runs.append([lesson])
    for run in runs:
        seen_quiz = False
        for index, lesson in enumerate(run):
            if not lesson.is_quiz:
                continue
            if seen_quiz:
                problems.append(f"{lesson.title}: this chapter already has a quiz lesson.")
            seen_quiz = True
            if index != len(run) - 1:
                problems.append(
                    f"{lesson.title}: the chapter quiz must be its chapter's last lesson."
                )
    return problems


def course_lesson_slots(course: Page, exclude_pk: int | None = None) -> list[LessonSlot]:
    """The course's live, public lessons; drafts never count towards the order rules."""
    from apps.blog.models import LessonPage

    queryset = LessonPage.objects.live().public().child_of(course)
    if exclude_pk is not None:
        queryset = queryset.exclude(pk=exclude_pk)
    return [
        LessonSlot(
            lesson.title,
            lesson.lesson_number,
            lesson.chapter_id,
            lesson.is_chapter_quiz,
            lesson.pk,
        )
        for lesson in queryset.order_by("lesson_number", "path")
    ]


class CoursePageForm(WagtailAdminPageForm):
    """Course editor rules: a skill slug is used once in the whole course."""

    def clean(self) -> dict[str, Any]:
        cleaned_data: dict[str, Any] = super().clean()
        chapters = self.formsets.get("chapters")
        if chapters is None:
            return cleaned_data
        # Django cleans a form before its formsets; clean the chapters and their
        # nested skills now so their cleaned_data can be read. Results are cached.
        chapters.is_valid()
        slugs: list[str] = []
        for chapter_form in chapters.forms:
            if _is_deleted(chapter_form):
                continue
            skills = chapter_form.formsets.get("skills")
            if skills is None:
                continue
            for skill_form in skills.forms:
                if _is_deleted(skill_form):
                    continue
                slug = getattr(skill_form, "cleaned_data", {}).get("slug")
                if slug:
                    slugs.append(slug)
        for slug, count in Counter(slugs).items():
            if count > 1:
                self.add_error(None, f'Skill "{slug}" is used more than once in this course.')
        if self.instance.pk and chapters.is_valid():
            # Chapters new in this submission have no id yet, and no lessons either.
            submitted_order = [
                chapter_form.instance.pk
                for chapter_form in chapters.ordered_forms
                if chapter_form.instance.pk
            ]
            slots = course_lesson_slots(self.instance)
            current_order = list(self.instance.chapters.values_list("pk", flat=True))
            already = set(order_problems(slots, current_order))
            for problem in order_problems(slots, submitted_order):
                if problem not in already:
                    self.add_error(None, problem)
        return cleaned_data


def _is_deleted(form: Any) -> bool:
    return bool(getattr(form, "cleaned_data", {}).get("DELETE"))
