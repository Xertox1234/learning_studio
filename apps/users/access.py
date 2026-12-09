"""Who may use the AI features.

Owner rule: anything related to AI is subscription only, unless the learner is
in the free trial. The server is the check: a learner without access, and anyone
on a free course, gets the scripted hint tutor instead of the AI; pages only word
that mode.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Literal

from django.utils import timezone
from wagtail.models import Page

from apps.blog.models import CoursePage
from apps.users.models import User

TRIAL_DAYS = 3
TutorMode = Literal["ai", "scripted"]


def can_use_ai(user: User, now: datetime | None = None) -> bool:
    """True for staff, for accounts younger than TRIAL_DAYS, and while subscribed."""
    if user.is_staff:
        return True
    now = now or timezone.now()
    if user.date_joined > now - timedelta(days=TRIAL_DAYS):
        return True
    return user.subscribed_until is not None and user.subscribed_until > now


def course_of(page: Page) -> CoursePage | None:
    """The nearest course at or above the page, or None when it sits in none."""
    course: CoursePage | None = CoursePage.objects.ancestor_of(page, inclusive=True).last()
    return course


def is_free_course_page(page: Page) -> bool:
    course = course_of(page)
    return course is not None and course.tutor_is_free


def tutor_mode(user: User, page: Page, now: datetime | None = None) -> TutorMode:
    """Free courses get the hint tutor for everyone; paid ones follow can_use_ai."""
    if is_free_course_page(page):
        return "scripted"
    return "ai" if can_use_ai(user, now) else "scripted"
