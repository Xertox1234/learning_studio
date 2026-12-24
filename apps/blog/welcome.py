"""A course's welcome: the screens a learner sees, and who is led to them."""

from __future__ import annotations

from copy import deepcopy
from typing import Any

from wagtail.rich_text import expand_db_html

from apps.api.content_serializers.common import sanitize_rich_text
from apps.blog.models import (
    CoursePage,
    WagtailCourseEnrollment,
    WagtailLessonPosition,
    WagtailLessonProgress,
)


def welcome_json(course: CoursePage) -> list[dict[str, Any]]:
    """The course's welcome screens, with their one rich text safe to draw as HTML."""
    screens: list[dict[str, Any]] = deepcopy(course.welcome)
    for screen in screens:
        if "example" in screen:
            example = screen["example"]
            example["after"] = sanitize_rich_text(expand_db_html(example["after"]))
    return screens


def welcome_due(user: Any, course: CoursePage, lesson_ids: list[int]) -> bool:
    """Whether the learner should be led to the welcome.

    lesson_ids are the course's live lessons. A learner who has left the welcome,
    or has finished or saved a place in any of them, is not led there again.
    """
    if not course.welcome or not user.is_authenticated:
        return False
    return not (
        WagtailCourseEnrollment.objects.filter(user=user, course=course, welcomed=True).exists()
        or WagtailLessonProgress.objects.filter(user=user, lesson_id__in=lesson_ids).exists()
        or WagtailLessonPosition.objects.filter(user=user, lesson_id__in=lesson_ids).exists()
    )
