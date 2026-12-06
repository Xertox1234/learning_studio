"""Course.get_user_progress: None only when the user has no progress to show."""

from unittest import mock

from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.db import DatabaseError
from django.db.models.query import QuerySet
from django.test import TestCase

from apps.learning.models import Category, Course, CourseEnrollment

User = get_user_model()


class CourseUserProgressTests(TestCase):
    def setUp(self) -> None:
        category = Category.objects.create(name="Basics", slug="basics")
        instructor = User.objects.create_user(username="teacher", email="teacher@test.com")
        self.course = Course.objects.create(
            title="Intro",
            slug="intro",
            description="Intro",
            short_description="Intro",
            category=category,
            instructor=instructor,
            estimated_duration=10,
        )
        self.learner = User.objects.create_user(username="learner", email="learner@test.com")

    def test_enrolled_user_gets_their_percentage(self) -> None:
        CourseEnrollment.objects.create(
            user=self.learner, course=self.course, progress_percentage=40
        )
        self.assertEqual(self.course.get_user_progress(self.learner), 40)

    def test_user_who_is_not_enrolled_gets_none(self) -> None:
        self.assertIsNone(self.course.get_user_progress(self.learner))

    def test_visitor_gets_none(self) -> None:
        self.assertIsNone(self.course.get_user_progress(AnonymousUser()))

    def test_a_database_error_is_raised_not_hidden(self) -> None:
        with mock.patch.object(QuerySet, "get", side_effect=DatabaseError("connection lost")):
            with self.assertRaises(DatabaseError):
                self.course.get_user_progress(self.learner)
