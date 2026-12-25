"""Keep pages that aren't ready out of Wagtail's bulk Publish.

The page editor's form checks a page before it publishes it: a puzzle the React
app can't show, a lesson with no quiz at its end, a chapter's lessons out of order,
a field left empty. Choosing pages in the explorer and publishing them together
publishes each one's latest revision without a form, so the same checks run here.
"""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any

from django.core.exceptions import NON_FIELD_ERRORS, FieldDoesNotExist, ValidationError
from django.http import HttpRequest, HttpResponse
from django.shortcuts import redirect
from wagtail import hooks
from wagtail.admin import messages
from wagtail.admin.views.pages.bulk_actions.publish import PublishBulkAction
from wagtail.models import Page

from apps.blog.chapters import (
    LessonSlot,
    allowed_skills,
    content_problems,
    course_lesson_slots,
    order_problems,
)
from apps.blog.models import (
    CoursePage,
    ExercisePage,
    LessonPage,
    StepBasedExercisePage,
    lesson_puzzle_problems,
    puzzle_problems,
    step_puzzle_problems,
)


def _field_problems(page: Page) -> list[str]:
    """What saving the page as a live one would refuse, which was a server error."""
    page.live = True
    try:
        page.full_clean()
    except ValidationError as error:
        problems: list[str] = []
        for name, texts in error.message_dict.items():
            try:
                label = f"{str(page._meta.get_field(name).verbose_name).capitalize()}: "
            except FieldDoesNotExist:
                label = "" if name == NON_FIELD_ERRORS else f"{name}: "
            problems.extend(f"{label}{text}" for text in texts)
        return problems
    return []


def _page_problems(page: Page, courses: dict[int, CoursePage]) -> list[str]:
    problems: list[str] = []
    if isinstance(page, LessonPage):
        problems = _lesson_problems(page, courses)
    elif isinstance(page, StepBasedExercisePage):
        problems = step_puzzle_problems(page.exercise_steps)
    elif isinstance(page, ExercisePage) and page.exercise_type == "fill_blank":
        problems = puzzle_problems(
            "fill_blank_code", {"template": page.template_code, "solutions": page.solutions}
        )
    # An exercise's own clean() repeats its puzzle's problems.
    return problems or _field_problems(page)


def _lesson_problems(lesson: LessonPage, courses: dict[int, CoursePage]) -> list[str]:
    """As LessonPageForm.clean, but for the order, which depends on the other lessons."""
    problems: list[str] = []
    allowed: set[str] | None = None
    course = courses.get(lesson.get_parent().pk)
    if course is not None and lesson.chapter_id is not None:
        chapter = next((c for c in course.chapters.all() if c.pk == lesson.chapter_id), None)
        if chapter is None:
            problems.append("Pick a chapter of this lesson's own course.")
        else:
            allowed = allowed_skills(chapter)
    return [
        *problems,
        *content_problems(lesson.content, allowed),
        *lesson_puzzle_problems(lesson.content),
    ]


def _new_order_problems(course: CoursePage, lessons: list[LessonPage]) -> list[str]:
    """Order problems of the course that publishing it with these lessons would add."""
    going_live = {lesson.pk for lesson in lessons}
    others = [slot for slot in course_lesson_slots(course) if slot.pk not in going_live]
    slots = [
        LessonSlot(
            lesson.title,
            lesson.lesson_number,
            lesson.chapter_id,
            lesson.is_chapter_quiz,
            lesson.pk,
        )
        for lesson in lessons
    ]
    order_now = list(CoursePage.objects.get(pk=course.pk).chapters.values_list("pk", flat=True))
    order_then = [chapter.pk for chapter in course.chapters.all() if chapter.pk]
    already = set(order_problems(others, order_now))
    return [
        problem
        for problem in order_problems([*others, *slots], order_then)
        if problem not in already
    ]


def _pages_to_publish(
    request: HttpRequest, pages: list[Page], include_descendants: bool
) -> Iterator[Page]:
    """The pages PublishBulkAction.execute_action would publish."""
    for page in pages:
        yield page
        if include_descendants:
            for descendant in page.get_descendants().not_live():
                if descendant.permissions_for_user(request.user).can_publish():
                    yield descendant


def _as_published(page: Page) -> Page:
    # Not get_latest_revision_as_object(): that may give the live page, and
    # the action always publishes the revision.
    revision = page.get_latest_revision()
    latest: Page = revision.as_object() if revision else page.specific
    return latest


@hooks.register("before_bulk_action")
def refuse_unready_pages(
    request: HttpRequest, action_type: str, objects: list[Any], action: Any
) -> HttpResponse | None:
    """One broken page stops the whole batch, so an editor never has to work out what went live."""
    # The hook runs for every bulk action, on snippets and users too.
    if not isinstance(action, PublishBulkAction):
        return None
    include_descendants = action.cleaned_form.cleaned_data["include_descendants"]
    pages = {page.pk: page for page in _pages_to_publish(request, objects, include_descendants)}
    latest = {pk: _as_published(page) for pk, page in pages.items()}

    # Each course as it will be: its draft if that is published too, else as it is.
    courses = {pk: page for pk, page in latest.items() if isinstance(page, CoursePage)}
    lessons: dict[int, list[LessonPage]] = {pk: [] for pk in courses}
    for page in latest.values():
        if not isinstance(page, LessonPage):
            continue
        parent = page.get_parent()
        if parent.pk not in courses:
            course = CoursePage.objects.filter(pk=parent.pk).first()
            if course is None:
                continue
            courses[parent.pk] = course
        lessons.setdefault(parent.pk, []).append(page)

    refusals = [
        f"{page.title}: {' '.join(problems)}"
        for page in latest.values()
        if (problems := _page_problems(page, courses))
    ]
    for pk, course in courses.items():
        # These name the lesson themselves.
        refusals.extend(_new_order_problems(course, lessons[pk]))
    if not refusals:
        return None
    messages.error(
        request,
        "Nothing was published, because some of the pages are not ready. "
        "Fix these pages, or leave them out, and publish again.",
    )
    for refusal in refusals:
        messages.error(request, refusal)
    return redirect(action.next_url)
