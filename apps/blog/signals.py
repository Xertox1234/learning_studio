"""Keep stored course progress in step with the course's live lessons."""

from __future__ import annotations

from typing import Any

from django.db.models.signals import post_delete
from django.dispatch import receiver
from wagtail.models import Page
from wagtail.signals import page_published, page_unpublished

from .models import LessonPage, WagtailCourseEnrollment


def recount_course_progress(lesson: LessonPage) -> None:
    """Recount every learner's progress in the course this lesson belongs to."""
    try:
        course = lesson.get_parent()
    except Page.DoesNotExist:
        return  # the course itself is being deleted, and its enrolments with it
    if course is None:
        return
    for enrollment in WagtailCourseEnrollment.objects.filter(course_id=course.id).select_related(
        "course"
    ):
        enrollment.update_progress()


@receiver(page_published, sender=LessonPage)
@receiver(page_unpublished, sender=LessonPage)
@receiver(post_delete, sender=LessonPage)
def lesson_changed(sender: type[LessonPage], instance: LessonPage, **kwargs: Any) -> None:
    recount_course_progress(instance)
