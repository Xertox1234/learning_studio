"""The Wagtail course detail route that the React course page reads."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient
from wagtail.models import Page

from apps.blog.models import CoursePage, LessonPage, SkillLevel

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
