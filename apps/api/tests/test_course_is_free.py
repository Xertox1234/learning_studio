"""Lesson and exercise pages say whether their course is free."""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from wagtail.models import Page

from apps.blog.models import CoursePage, ExercisePage, LessonPage, SkillLevel, StepBasedExercisePage

User = get_user_model()


class CourseIsFreeTests(TestCase):
    def setUp(self) -> None:
        self.root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        self.skill = SkillLevel.objects.create(name="Beginner", slug="beginner-free", order=1)
        self.owner = User.objects.create_user(
            username="author", email="author@example.com", password="testpass123"
        )
        self.client = APIClient()

    def course(self, slug: str, is_free: bool) -> CoursePage:
        page: CoursePage = self.root.add_child(
            instance=CoursePage(
                title=slug,
                slug=slug,
                course_code=slug,
                short_description="s",
                detailed_description="d",
                difficulty_level="beginner",
                estimated_duration=1,
                is_free=is_free,
                instructor=self.owner,
                skill_level=self.skill,
                live=True,
            )
        )
        return page

    def lesson(self, course: CoursePage) -> LessonPage:
        page: LessonPage = course.add_child(
            instance=LessonPage(
                title="Loops",
                slug="loops",
                lesson_number=1,
                estimated_duration="5 minutes",
                intro="<p>Intro.</p>",
                live=True,
            )
        )
        return page

    def exercise(self, parent: Page, slug: str) -> ExercisePage:
        page: ExercisePage = parent.add_child(
            instance=ExercisePage(
                title=slug,
                slug=slug,
                description="<p>Do it.</p>",
                starter_code="# start",
                live=True,
            )
        )
        return page

    def step_exercise(self, parent: Page, slug: str) -> StepBasedExercisePage:
        page: StepBasedExercisePage = parent.add_child(
            instance=StepBasedExercisePage(title=slug, slug=slug, live=True)
        )
        return page

    def get(self, path: str) -> dict[str, Any]:
        response = self.client.get(path)
        self.assertEqual(response.status_code, 200, path)
        data: dict[str, Any] = response.json()
        return data

    def test_lesson_detail(self) -> None:
        for slug, is_free in (("free-c", True), ("paid-c", False)):
            with self.subTest(course=slug):
                lesson = self.lesson(self.course(slug, is_free))
                data = self.get(f"/api/v1/learning/courses/{slug}/lessons/{lesson.slug}/")
                self.assertIs(data["course_is_free"], is_free)

    def test_lesson_detail_priced_course_ticked_free_is_paid(self) -> None:
        course = self.course("priced-c", True)
        CoursePage.objects.filter(pk=course.pk).update(price=Decimal("19.00"))
        lesson = self.lesson(course)
        data = self.get(f"/api/v1/learning/courses/priced-c/lessons/{lesson.slug}/")
        self.assertIs(data["course_is_free"], False)

    def test_exercise_detail_under_a_lesson(self) -> None:
        for slug, is_free in (("free-c", True), ("paid-c", False)):
            with self.subTest(course=slug):
                lesson = self.lesson(self.course(slug, is_free))
                self.exercise(lesson, f"ex-{slug}")
                data = self.get(f"/api/v1/wagtail/exercises/ex-{slug}/")
                self.assertIs(data["course_is_free"], is_free)

    def test_exercise_directly_under_a_free_course(self) -> None:
        course = self.course("free-c", True)
        self.exercise(course, "direct-ex")
        data = self.get("/api/v1/wagtail/exercises/direct-ex/")
        self.assertIs(data["course_is_free"], True)

    def test_exercise_outside_any_course_is_not_free(self) -> None:
        self.exercise(self.root, "loose-ex")
        data = self.get("/api/v1/wagtail/exercises/loose-ex/")
        self.assertIs(data["course_is_free"], False)

    def test_step_exercise_detail(self) -> None:
        for slug, is_free in (("free-c", True), ("paid-c", False)):
            with self.subTest(course=slug):
                lesson = self.lesson(self.course(slug, is_free))
                self.step_exercise(lesson, f"steps-{slug}")
                data = self.get(f"/api/v1/wagtail/step-exercises/steps-{slug}/")
                self.assertIs(data["course_is_free"], is_free)

    def test_step_exercise_directly_under_a_free_course(self) -> None:
        course = self.course("free-c", True)
        self.step_exercise(course, "direct-steps")
        data = self.get("/api/v1/wagtail/step-exercises/direct-steps/")
        self.assertIs(data["course_is_free"], True)
