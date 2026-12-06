"""Two routes that answered 500: the course list for a visitor, and HEAD on `users/me/`."""

from typing import Any

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from apps.learning.models import Category, Course, CourseEnrollment

User = get_user_model()


class CourseListVisitorTests(APITestCase):
    @classmethod
    def setUpTestData(cls) -> None:
        cls.instructor = User.objects.create_user(
            username="teacher",
            email="teacher@test.com",
            password="testpass123",
        )
        category = Category.objects.create(name="Python", slug="python")
        cls.course = Course.objects.create(
            title="Basics",
            slug="basics",
            description="d",
            short_description="s",
            category=category,
            instructor=cls.instructor,
            is_published=True,
            estimated_duration=1,
        )

    def listed_course(self) -> dict[str, Any]:
        response = self.client.get("/api/v1/courses/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        body = response.json()
        courses = body["results"] if isinstance(body, dict) else body
        self.assertEqual(len(courses), 1)
        course: dict[str, Any] = courses[0]
        return course

    def test_visitor_sees_the_course_as_not_enrolled(self) -> None:
        self.assertFalse(self.listed_course()["user_enrolled"])

    def test_signed_in_user_sees_own_enrollment(self) -> None:
        self.client.force_authenticate(self.instructor)
        self.assertFalse(self.listed_course()["user_enrolled"])
        CourseEnrollment.objects.create(user=self.instructor, course=self.course)
        self.assertTrue(self.listed_course()["user_enrolled"])


class CurrentUserHeadTests(APITestCase):
    def test_head_answers_like_get(self) -> None:
        user = User.objects.create_user(
            username="learner",
            email="learner@test.com",
            password="testpass123",
        )
        self.client.force_authenticate(user)
        response = self.client.head("/api/v1/users/me/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
