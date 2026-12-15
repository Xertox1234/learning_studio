"""The Wagtail course detail route that the React course page reads."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient
from wagtail.models import Page

from apps.blog.models import CoursePage, LearningIndexPage, LessonPage, SkillLevel

User = get_user_model()

URL = "/api/v1/learning/courses/{course}/"


class CourseDetailLessonCountTests(TestCase):

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        skill = SkillLevel.objects.create(name="Beginner", slug="beginner-count", order=1)
        owner = User.objects.create_user(
            username="author", email="author@example.com", password="testpass123"
        )
        self.course: CoursePage = root.add_child(
            instance=CoursePage(
                title="Course",
                slug="counted-course",
                course_code="COUNT",
                short_description="s",
                detailed_description="d",
                difficulty_level="beginner",
                estimated_duration=1,
                is_free=True,
                instructor=owner,
                skill_level=skill,
                live=True,
            )
        )
        for number, live in ((1, True), (2, True), (3, False)):
            self.course.add_child(
                instance=LessonPage(
                    title=f"Lesson {number}",
                    slug=f"lesson-{number}",
                    lesson_number=number,
                    estimated_duration="5 minutes",
                    intro="<p>Intro</p>",
                    live=live,
                )
            )

    def test_counts_live_lessons_only(self) -> None:
        response = APIClient().get(URL.format(course="counted-course"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["lesson_count"], 2)


class InstructorEmailHiddenTests(TestCase):
    """The course routes are public, so they name the instructor but never
    give out the instructor's email address."""

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        index = root.add_child(instance=LearningIndexPage(title="Learn", slug="learn-email"))
        skill = SkillLevel.objects.create(name="Beginner", slug="beginner-email", order=1)
        self.teacher = teacher = User.objects.create_user(
            username="teacher", email="teacher@example.com", password="testpass123"
        )
        index.add_child(
            instance=CoursePage(
                title="Course",
                slug="email-course",
                course_code="EMAIL",
                short_description="s",
                detailed_description="d",
                difficulty_level="beginner",
                estimated_duration=1,
                is_free=True,
                featured=True,
                instructor=teacher,
                skill_level=skill,
                live=True,
            )
        )
        self.learner = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )

    def _assert_no_email(self, client: APIClient, url: str) -> None:
        response = client.get(url)
        self.assertEqual(response.status_code, 200, url)
        body = response.content.decode()
        self.assertIn("teacher", body, url)
        self.assertNotIn("teacher@example.com", body, url)
        self.assertNotIn('"email"', body, url)

    def test_no_route_gives_out_the_instructors_email(self) -> None:
        signed_in = APIClient()
        signed_in.force_authenticate(self.learner)
        for client in (APIClient(), signed_in):
            for url in (
                "/api/v1/learning/",
                "/api/v1/learning/courses/",
                URL.format(course="email-course"),
            ):
                with self.subTest(url=url, signed_in=client is signed_in):
                    self._assert_no_email(client, url)

    def test_a_deleted_instructor_is_shown_as_no_instructor(self) -> None:
        self.teacher.soft_delete()
        for url, path in (
            ("/api/v1/learning/", ("featured_courses", 0)),
            ("/api/v1/learning/courses/", ("courses", 0)),
            (URL.format(course="email-course"), ()),
        ):
            with self.subTest(url=url):
                cache.clear()
                data = APIClient().get(url).data
                for key in path:
                    data = data[key]
                self.assertIsNone(data["instructor"])
