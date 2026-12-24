"""Keep broken puzzles out of Wagtail's bulk Publish.

The page editor refuses to publish a puzzle the React app can't show, but it does
so in the page's form. Choosing pages in the explorer and publishing them together
publishes each one's latest revision without a form, so the same check runs here.
"""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any

from django.http import HttpRequest, HttpResponse
from django.shortcuts import redirect
from wagtail import hooks
from wagtail.admin import messages
from wagtail.admin.views.pages.bulk_actions.publish import PublishBulkAction
from wagtail.models import Page

from apps.blog.models import (
    ExercisePage,
    LessonPage,
    StepBasedExercisePage,
    lesson_puzzle_problems,
    puzzle_problems,
    step_puzzle_problems,
)

PUZZLE_PAGES = (LessonPage, ExercisePage, StepBasedExercisePage)


def _page_puzzle_problems(page: Page) -> list[str]:
    if isinstance(page, LessonPage):
        return lesson_puzzle_problems(page.content)
    if isinstance(page, StepBasedExercisePage):
        return step_puzzle_problems(page.exercise_steps)
    if isinstance(page, ExercisePage) and page.exercise_type == "fill_blank":
        return puzzle_problems(
            "fill_blank_code", {"template": page.template_code, "solutions": page.solutions}
        )
    return []


def _pages_to_publish(
    request: HttpRequest, pages: list[Page], include_descendants: bool
) -> Iterator[Page]:
    """The pages PublishBulkAction.execute_action would publish, without the types that hold no puzzle."""
    for page in pages:
        if issubclass(page.specific_class or Page, PUZZLE_PAGES):
            yield page
        if include_descendants:
            for descendant in page.get_descendants().not_live().type(*PUZZLE_PAGES):
                if descendant.permissions_for_user(request.user).can_publish():
                    yield descendant


@hooks.register("before_bulk_action")
def refuse_broken_puzzles(
    request: HttpRequest, action_type: str, objects: list[Any], action: Any
) -> HttpResponse | None:
    """One broken page stops the whole batch, so an editor never has to work out what went live."""
    # The hook runs for every bulk action, on snippets and users too.
    if not isinstance(action, PublishBulkAction):
        return None
    include_descendants = action.cleaned_form.cleaned_data["include_descendants"]
    refusals: dict[int, str] = {}
    for page in _pages_to_publish(request, objects, include_descendants):
        if page.pk in refusals:
            continue
        # Not get_latest_revision_as_object(): that may give the live page, and
        # the action always publishes the revision.
        revision = page.get_latest_revision()
        latest = revision.as_object() if revision else page.specific
        problems = _page_puzzle_problems(latest)
        if problems:
            refusals[page.pk] = f"{latest.title}: {' '.join(problems)}"
    if not refusals:
        return None
    messages.error(
        request,
        "Nothing was published, because learners could not be shown some of the puzzles. "
        "Fix these pages, or leave them out, and publish again.",
    )
    for refusal in refusals.values():
        messages.error(request, refusal)
    return redirect(action.next_url)
