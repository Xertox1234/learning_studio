"""``manage.py publish_course_for_check <slug>``: make an imported course playable, on the check
database only.

``scripts/check-course.sh`` imports a course into a throwaway database and plays it in a browser.
A learner sees only live lessons of a public course, so this publishes every lesson's latest
revision and removes the course page's view restriction. It refuses to run on any database but
the throwaway one, so it can never publish anything in the owner's database.
"""

from __future__ import annotations

from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError, CommandParser
from django.db import transaction
from wagtail.models import PageViewRestriction

from apps.blog.models import CoursePage, LessonPage

COURSE_CHECK_DB = "learning_studio_coursecheck"


def database_name() -> str:
    """The name of the database this process writes to."""
    return str(settings.DATABASES["default"]["NAME"])


class Command(BaseCommand):
    help = (
        f"Publish a course's lessons and remove its view restriction. Runs only on the "
        f"{COURSE_CHECK_DB} database (scripts/check-course.sh)."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("slug", help="the course page's slug, e.g. sample-html")

    def handle(self, *args: Any, **options: Any) -> None:
        name = database_name()
        if name != COURSE_CHECK_DB:
            raise CommandError(
                f"Refusing to publish: the database is {name!r}, not {COURSE_CHECK_DB!r}."
            )
        slug = options["slug"]
        course = CoursePage.objects.filter(slug=slug).first()
        if course is None:
            raise CommandError(f"There is no course page with the slug {slug!r}.")

        with transaction.atomic():
            lessons = LessonPage.objects.child_of(course).order_by("lesson_number")
            published = 0
            for lesson in lessons:
                revision = lesson.get_latest_revision()
                if revision is None:
                    revision = lesson.save_revision()
                revision.publish()
                published += 1
            restrictions = PageViewRestriction.objects.filter(page=course)
            removed = restrictions.count()
            restrictions.delete()

        self.stdout.write(f"Database: {name}")
        noun = "lesson" if published == 1 else "lessons"
        self.stdout.write(f"{published} {noun} published; {removed} view restriction(s) removed.")
