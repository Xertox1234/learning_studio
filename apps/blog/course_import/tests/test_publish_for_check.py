"""Tests for ``manage.py publish_course_for_check``, the check script's publishing step."""

from __future__ import annotations

import io
from pathlib import Path
from unittest import mock

from django.conf import settings
from django.core.management import CommandError, call_command
from django.test import TestCase
from wagtail.models import Page

from apps.blog.management.commands import publish_course_for_check
from apps.blog.models import CoursePage, LearningIndexPage, LessonPage

SAMPLE = Path(settings.BASE_DIR) / "content" / "courses" / "sample-html"


class PublishCourseForCheckTests(TestCase):
    def setUp(self) -> None:
        root = Page.objects.get(depth=1)
        root.add_child(instance=LearningIndexPage(title="Learn", slug="learn"))
        call_command("loaddata", str(SAMPLE / "check-fixtures" / "concepts.json"), verbosity=0)
        call_command("import_course", str(SAMPLE), stdout=io.StringIO(), stderr=io.StringIO())
        self.course = CoursePage.objects.get(slug="sample-html")
        self.out = io.StringIO()

    def lessons(self) -> list[LessonPage]:
        return list(LessonPage.objects.child_of(self.course).order_by("lesson_number"))

    def test_refuses_on_any_other_database(self) -> None:
        # The test database is not the check database, so nothing may change.
        self.assertNotEqual(
            settings.DATABASES["default"]["NAME"], publish_course_for_check.COURSE_CHECK_DB
        )

        with self.assertRaisesMessage(CommandError, publish_course_for_check.COURSE_CHECK_DB):
            call_command("publish_course_for_check", "sample-html", stdout=self.out)

        self.assertFalse(any(page.live for page in self.lessons()))
        self.assertTrue(self.course.get_view_restrictions().exists())

    def test_refuses_a_name_that_only_contains_the_check_database(self) -> None:
        name = publish_course_for_check.COURSE_CHECK_DB + "_x"
        with mock.patch.object(publish_course_for_check, "database_name", return_value=name):
            with self.assertRaises(CommandError):
                call_command("publish_course_for_check", "sample-html", stdout=self.out)

        self.assertFalse(any(page.live for page in self.lessons()))

    def test_publishes_lessons_and_removes_restriction(self) -> None:
        with mock.patch.object(
            publish_course_for_check,
            "database_name",
            return_value=publish_course_for_check.COURSE_CHECK_DB,
        ):
            call_command("publish_course_for_check", "sample-html", stdout=self.out)

        lessons = self.lessons()
        self.assertEqual(len(lessons), 3)
        self.assertTrue(all(page.live for page in lessons))
        self.assertFalse(any(page.has_unpublished_changes for page in lessons))
        self.course.refresh_from_db()
        self.assertTrue(self.course.live)
        self.assertFalse(self.course.get_view_restrictions().exists())
        self.assertIn("3 lessons published", self.out.getvalue())

    def test_unknown_course_is_an_error(self) -> None:
        with mock.patch.object(
            publish_course_for_check,
            "database_name",
            return_value=publish_course_for_check.COURSE_CHECK_DB,
        ):
            with self.assertRaisesMessage(CommandError, "no-such-course"):
                call_command("publish_course_for_check", "no-such-course", stdout=self.out)
