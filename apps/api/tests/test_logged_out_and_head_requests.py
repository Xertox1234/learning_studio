"""
Two requests that used to end in a server error; both were found by mypy.
"""

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.learning.models import Category, Course, CourseEnrollment

User = get_user_model()


class CourseListTests(TestCase):
    """The course list marks each course as enrolled or not for the reader."""

    def setUp(self) -> None:
        self.client: APIClient = APIClient()
        self.user = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        category = Category.objects.create(name="Basics", slug="basics")
        self.course = Course.objects.create(
            title="Python",
            slug="python",
            description="d",
            short_description="s",
            category=category,
            instructor=self.user,
            is_published=True,
            estimated_duration=1,
        )

    def courses(self) -> list[dict]:
        response = self.client.get("/api/v1/courses/")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        rows: list[dict] = data["results"] if isinstance(data, dict) else data
        return rows

    def test_logged_out_visitor_can_list_courses(self) -> None:
        # An AnonymousUser in the enrolment filter raised TypeError.
        self.assertEqual([c["slug"] for c in self.courses()], ["python"])

    def test_enrolled_user_can_list_courses(self) -> None:
        CourseEnrollment.objects.create(user=self.user, course=self.course)
        self.client.force_authenticate(self.user)
        self.assertEqual([c["slug"] for c in self.courses()], ["python"])


class CurrentUserHeadTests(TestCase):
    def test_head_request_is_answered_like_get(self) -> None:
        # The view handled GET and PATCH only and returned nothing for HEAD.
        client = APIClient()
        user = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        client.force_authenticate(user)
        self.assertEqual(client.head("/api/v1/users/me/").status_code, 200)
        self.assertEqual(client.get("/api/v1/users/me/").json()["email"], "learner@example.com")
