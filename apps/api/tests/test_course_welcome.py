"""Who is due a course's welcome, and how leaving it is remembered."""

from __future__ import annotations

from datetime import timedelta
from typing import Any
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from wagtail.models import Page

from apps.api.tests.test_course_chapters import make_course, make_lesson
from apps.blog.models import (
    CoursePage,
    LessonPage,
    SkillLevel,
    WagtailCourseEnrollment,
    WagtailLessonPosition,
    WagtailLessonProgress,
)

User = get_user_model()

AFTER = "<p>After</p><script>alert(1)</script>"
WELCOME: list[dict[str, Any]] = [
    {"title": "Hello", "text": ["A <b>plain</b> line."], "chapters": True},
    {"title": "Try", "example": {"before": "<p>Before</p>", "after": AFTER, "label": "Look"}},
]


class CourseWelcomeTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        self.level = SkillLevel.objects.create(name="Beginner", slug="beginner-wl", order=1)
        self.owner = User.objects.create_user(
            username="author", email="author@example.com", password="testpass123"
        )
        self.learner = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        self.other = User.objects.create_user(
            username="other", email="other@example.com", password="testpass123"
        )
        self.course = self._course("html", WELCOME)
        self.first = make_lesson(self.course, 1)
        self.second = make_lesson(self.course, 2)
        self.client = APIClient()
        self.client.force_authenticate(user=self.learner)

    def _course(self, slug: str, welcome: list[dict[str, Any]] | None = None) -> CoursePage:
        course = make_course(self.root, slug, self.owner, self.level)
        CoursePage.objects.filter(pk=course.pk).update(welcome=welcome or [])
        course.refresh_from_db()
        return course

    def _get(self, path: str, client: APIClient | None = None) -> dict[str, Any]:
        response = (client or self.client).get(f"/api/v1/learning/courses/{path}/")
        self.assertEqual(response.status_code, 200)
        return dict(response.json())

    def _due(self, slug: str = "html", client: APIClient | None = None) -> tuple[bool, bool]:
        """welcome_due as the course route and the first lesson's route give it."""
        return (
            self._get(slug, client)["welcome_due"],
            self._get(f"{slug}/lessons/l1", client)["welcome_due"],
        )

    def _enrol(self, body: Any = None) -> Any:
        return self.client.post("/api/v1/learning/courses/html/enroll/", body, format="json")

    def _welcomed(self) -> bool:
        return WagtailCourseEnrollment.objects.get(user=self.learner, course=self.course).welcomed

    def test_a_new_learner_is_due_on_the_course_and_its_first_lesson_only(self) -> None:
        self.assertEqual(self._due(), (True, True))
        self.assertFalse(self._get("html/lessons/l2")["welcome_due"])

    def test_the_first_lesson_is_the_first_live_one(self) -> None:
        LessonPage.objects.filter(pk=self.first.pk).update(live=False)
        self.assertTrue(self._get("html/lessons/l2")["welcome_due"])

    def test_the_course_route_sends_the_screens_with_the_rich_text_sanitised(self) -> None:
        screens = self._get("html")["welcome"]
        after = screens[1]["example"]["after"]
        self.assertIn("<p>After</p>", after)
        self.assertNotIn("<script", after)
        # Everything else goes out as stored, and the stored page is untouched.
        screens[1]["example"]["after"] = AFTER
        self.assertEqual(screens, WELCOME)
        self.course.refresh_from_db()
        self.assertEqual(self.course.welcome, WELCOME)

    def test_a_visitor_is_not_due(self) -> None:
        self.assertEqual(self._due(client=APIClient()), (False, False))

    def test_a_course_without_a_welcome_has_no_one_due(self) -> None:
        make_lesson(self._course("css"), 1)
        self.assertEqual(self._due("css"), (False, False))
        self.assertEqual(self._get("css")["welcome"], [])

    def test_a_finished_lesson_means_not_due(self) -> None:
        WagtailLessonProgress.objects.create(user=self.learner, lesson=self.second)
        self.assertEqual(self._due(), (False, False))

    def test_a_saved_place_in_any_lesson_means_not_due(self) -> None:
        WagtailLessonPosition.objects.create(user=self.learner, lesson=self.second, card_index=1)
        self.assertEqual(self._due(), (False, False))

    def test_another_learners_progress_does_not_matter(self) -> None:
        WagtailCourseEnrollment.objects.create(user=self.other, course=self.course, welcomed=True)
        WagtailLessonProgress.objects.create(user=self.other, lesson=self.first)
        WagtailLessonPosition.objects.create(user=self.other, lesson=self.second, card_index=1)
        self.assertEqual(self._due(), (True, True))

    def test_progress_in_another_course_leaves_the_welcome_due(self) -> None:
        css = self._course("css", WELCOME)
        WagtailLessonProgress.objects.create(user=self.learner, lesson=make_lesson(css, 1))
        WagtailLessonPosition.objects.create(
            user=self.learner, lesson=make_lesson(css, 2), card_index=1
        )
        self.assertEqual(self._due(), (True, True))

    def test_enrolling_without_saying_so_leaves_the_learner_due(self) -> None:
        self.assertEqual(self._enrol().status_code, 201)
        self.assertEqual(self._enrol({"welcomed": False}).status_code, 200)
        self.assertFalse(self._welcomed())
        self.assertEqual(self._due(), (True, True))

    def test_a_welcomed_learner_stays_not_due_on_a_later_day(self) -> None:
        self.assertEqual(self._enrol({"welcomed": True}).status_code, 201)
        self.assertTrue(self._welcomed())
        tomorrow = timezone.now() + timedelta(days=1)
        with patch("django.utils.timezone.now", return_value=tomorrow):
            self.assertEqual(self._due(), (False, False))

    def test_an_existing_enrolment_is_marked_and_never_unmarked(self) -> None:
        self._enrol()
        response = self._enrol({"welcomed": True})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(self._welcomed())
        self._enrol()
        self._enrol({"welcomed": False})
        self.assertTrue(self._welcomed())

    def test_a_welcomed_that_is_not_a_boolean_is_refused(self) -> None:
        for value in ("yes", "true", 1, None):
            with self.subTest(value=value):
                response = self._enrol({"welcomed": value})
                self.assertEqual(response.status_code, 400)
                self.assertIn("error", response.json())
        self.assertFalse(WagtailCourseEnrollment.objects.exists())

    def test_a_body_that_is_not_an_object_enrols_as_before(self) -> None:
        self.assertEqual(self._enrol([1]).status_code, 201)
        self.assertFalse(self._welcomed())

    def test_a_course_without_a_welcome_costs_no_query(self) -> None:
        make_lesson(self._course("css"), 1)

        def queries(path: str) -> int:
            self._get(path)  # warm the site caches
            with CaptureQueriesContext(connection) as context:
                self._get(path)
            return len(context.captured_queries)

        for path in ("css", "css/lessons/l1"):
            with self.subTest(path=path):
                asked = queries(path)
                with patch("apps.api.views.wagtail.welcome_due", return_value=False):
                    self.assertEqual(queries(path), asked)
