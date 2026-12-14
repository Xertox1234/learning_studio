"""The users routes: only the signed-in user's own account, and HEAD on `users/me/`.

The router once listed every active account, email included, to visitors,
and let any learner create courses and lessons. Those routes are gone.
"""

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

User = get_user_model()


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


class NoUserListTests(APITestCase):
    @classmethod
    def setUpTestData(cls) -> None:
        cls.other = User.objects.create_user(
            username="other", email="other@test.com", password="testpass123"
        )
        cls.learner = User.objects.create_user(
            username="learner", email="learner@test.com", password="testpass123"
        )

    def test_visitor_cannot_list_or_read_accounts(self) -> None:
        for path in ("/api/v1/users/", f"/api/v1/users/{self.other.pk}/"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
                self.assertNotIn(b"other@test.com", response.content)

    def test_learner_cannot_list_or_read_other_accounts(self) -> None:
        self.client.force_authenticate(self.learner)
        self.test_visitor_cannot_list_or_read_accounts()

    def test_me_cannot_change_email_username_or_active(self) -> None:
        self.client.force_authenticate(self.learner)
        response = self.client.patch(
            "/api/v1/users/me/",
            {
                "email": "new@test.com",
                "username": "renamed",
                "is_active": False,
                "first_name": "Lee",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.learner.refresh_from_db()
        self.assertEqual(self.learner.email, "learner@test.com")
        self.assertEqual(self.learner.username, "learner")
        self.assertTrue(self.learner.is_active)
        self.assertEqual(self.learner.first_name, "Lee")


class NestedUsersCarryNoEmailTests(APITestCase):
    def test_public_user_serializer_has_no_email(self) -> None:
        from apps.api.serializers import PublicUserSerializer

        user = User.objects.create_user(
            username="teacher", email="teacher@test.com", password="testpass123"
        )
        data = PublicUserSerializer(user).data
        self.assertNotIn("email", data)
        self.assertNotIn("is_active", data)
        self.assertEqual(data["username"], "teacher")

    def test_nested_serializers_use_the_public_one(self) -> None:
        from apps.api import serializers as api_serializers

        for name in ("CourseSerializer", "SubmissionSerializer", "DiscussionSerializer"):
            with self.subTest(serializer=name):
                field = getattr(api_serializers, name)().fields
                nested = [
                    f for f in field.values() if isinstance(f, api_serializers.UserSerializer)
                ]
                self.assertEqual(nested, [])


class OldCourseRoutesGoneTests(APITestCase):
    def test_learner_cannot_create_courses_or_lessons(self) -> None:
        learner = User.objects.create_user(
            username="learner", email="learner@test.com", password="testpass123"
        )
        self.client.force_authenticate(learner)
        for path in ("/api/v1/courses/", "/api/v1/lessons/", "/api/v1/study-group-posts/"):
            with self.subTest(path=path):
                response = self.client.post(path, {}, format="json")
                self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class ProfileCountersReadOnlyTests(APITestCase):
    def test_a_learner_cannot_set_their_own_counters(self) -> None:
        from apps.users.models import UserProfile

        learner = User.objects.create_user(
            username="counter", email="counter@test.com", password="testpass123"
        )
        profile, _ = UserProfile.objects.get_or_create(user=learner)
        self.client.force_authenticate(learner)
        response = self.client.patch(
            f"/api/v1/user-profiles/{profile.pk}/",
            {"total_courses_completed": 999, "followers_count": 10000, "bio": "hi"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.content)
        profile.refresh_from_db()
        self.assertEqual(profile.total_courses_completed, 0)
        self.assertEqual(profile.followers_count, 0)
