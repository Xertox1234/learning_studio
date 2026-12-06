"""Two routes that answered 500: the course list for a visitor, and HEAD on `users/me/`."""

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from apps.learning.models import Category, Course

User = get_user_model()


class CourseListVisitorTests(APITestCase):
    @classmethod
    def setUpTestData(cls) -> None:
        cls.instructor = User.objects.create_user(
            username='teacher', email='teacher@test.com', password='testpass123',
        )
        category = Category.objects.create(name='Python', slug='python')
        Course.objects.create(
            title='Basics', slug='basics', description='d', short_description='s',
            category=category, instructor=cls.instructor, is_published=True,
            estimated_duration=1,
        )

    def test_visitor_can_list_courses(self) -> None:
        response = self.client.get('/api/v1/courses/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_signed_in_user_can_list_courses(self) -> None:
        self.client.force_authenticate(self.instructor)
        response = self.client.get('/api/v1/courses/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)


class CurrentUserHeadTests(APITestCase):
    def test_head_answers_like_get(self) -> None:
        user = User.objects.create_user(
            username='learner', email='learner@test.com', password='testpass123',
        )
        self.client.force_authenticate(user)
        response = self.client.head('/api/v1/users/me/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
