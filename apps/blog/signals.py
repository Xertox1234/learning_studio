"""Keep stored course progress in step with the course's live lessons."""

from __future__ import annotations

from typing import Any

from django.db.models import Count, OuterRef, Subquery
from django.db.models.functions import Coalesce
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.utils import timezone
from wagtail.models import Page
from wagtail.signals import page_published, page_unpublished

from .models import LessonPage, WagtailCourseEnrollment, WagtailLessonProgress, course_lessons


def recount_course_progress(lesson: LessonPage) -> None:
    """Recount every learner's progress in the course this lesson belongs to.

    One UPDATE however many learners are enrolled, because it runs while the
    editor waits. The sum is the one in WagtailCourseEnrollment.update_progress.
    """
    try:
        course = lesson.get_parent()
    except Page.DoesNotExist:
        return  # the course itself is being deleted, and its enrolments with it
    if course is None:
        return
    lessons = course_lessons(course)
    total = lessons.count()
    percentage: Any = 0
    if total:
        done = (
            WagtailLessonProgress.objects.filter(user=OuterRef("user"), lesson__in=lessons)
            .order_by()
            .values("user")
            .annotate(finished=Count("pk"))
            .values("finished")
        )
        percentage = Coalesce(Subquery(done), 0) * 100 / total
    # update() skips auto_now, so last_activity is set here.
    WagtailCourseEnrollment.objects.filter(course_id=course.id).update(
        progress_percentage=percentage, last_activity=timezone.now()
    )


@receiver(page_published, sender=LessonPage)
@receiver(page_unpublished, sender=LessonPage)
@receiver(post_delete, sender=LessonPage)
def lesson_changed(sender: type[LessonPage], instance: LessonPage, **kwargs: Any) -> None:
    recount_course_progress(instance)
