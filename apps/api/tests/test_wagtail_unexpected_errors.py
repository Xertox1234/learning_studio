"""What the Wagtail routes say when something goes wrong, and how often they may be written to."""

from typing import Any
from unittest.mock import patch

from django.test import override_settings
from rest_framework.test import APIClient
from wagtail.query import PageQuerySet

from apps.api.tests.test_code_execution_endpoints import frozen_ratelimit_clock
from apps.api.tests.test_lesson_progress import ENROLL, LESSON, LessonFixtures
from apps.blog.models import (
    BlogCategory,
    SkillLevel,
    WagtailCourseEnrollment,
    WagtailLessonProgress,
)

SECRET = "relation secret_table does not exist"

# Every route that answers an unexpected error itself, with the status it uses.
PUBLIC_ROUTES = (
    "/api/v1/blog/",
    "/api/v1/blog/a-post/",
    "/api/v1/blog/categories/",
    "/api/v1/wagtail/homepage/",
    "/api/v1/learning/",
    "/api/v1/learning/courses/",
    "/api/v1/learning/courses/python-basics/",
    "/api/v1/learning/courses/python-basics/exercises/",
    "/api/v1/wagtail/exercises/",
    "/api/v1/wagtail/exercises/an-exercise/",
    "/api/v1/wagtail/step-exercises/an-exercise/",
)
LEARNER_ROUTES = (("post", "enroll"), ("post", "unenroll"), ("get", "enrollment-status"))

# Each paginated route, with the key its items are under.
LISTS = {
    "/api/v1/blog/": "posts",
    "/api/v1/learning/courses/": "courses",
    "/api/v1/wagtail/exercises/": "exercises",
}


class UnexpectedErrorTests(LessonFixtures):

    def assert_says_nothing(self, method: str, url: str, expected: int) -> None:
        with (
            self.subTest(url=url),
            patch.object(PageQuerySet, "live", side_effect=RuntimeError(SECRET)),
            self.assertLogs("apps.api.views.wagtail", "ERROR") as logs,
        ):
            response = getattr(self.client, method)(url)
            self.assertEqual(response.status_code, expected)
            self.assertEqual(list(response.json()), ["error"])
            self.assertTrue(response.json()["error"].startswith("Failed to "))
            self.assertNotIn("secret_table", response.content.decode())
            # The log is where the reason went.
            self.assertIn(SECRET, "".join(logs.output))

    def test_a_visitor_is_not_told_the_exception(self) -> None:
        for url in PUBLIC_ROUTES:
            self.assert_says_nothing("get", url, 500)

    def test_a_learner_is_not_told_the_exception(self) -> None:
        self.as_learner()
        for method, action in LEARNER_ROUTES:
            url = ENROLL.format(course="python-basics", action=action)
            self.assert_says_nothing(method, url, 400)

    def test_a_missing_page_is_still_a_404(self) -> None:
        response = self.client.get("/api/v1/learning/courses/no-such-course/exercises/")
        self.assertEqual(response.status_code, 404)


class PageNumberTests(LessonFixtures):

    def test_a_malformed_page_is_the_first_page(self) -> None:
        for url in LISTS:
            for value in ("abc", "", "2.5", "0", "-1"):
                with self.subTest(url=url, page=value):
                    response = self.client.get(url, {"page": value})
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.json()["pagination"]["current_page"], 1)

    def test_a_page_past_the_end_is_empty(self) -> None:
        for url, key in LISTS.items():
            for value in ("50", "9" * 30):
                with self.subTest(url=url, page=value):
                    response = self.client.get(url, {"page": value, "page_size": "100"})
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.json()[key], [])
                    self.assertFalse(response.json()["pagination"]["has_next"])


class CourseSearchTests(LessonFixtures):
    """A search may be combined with any filter of the course list."""

    def setUp(self) -> None:
        super().setUp()
        self.course.refresh_from_db()
        self.course.title = "Zinnia"
        self.course.skill_level = SkillLevel.objects.create(name="New", slug="new")
        self.course.difficulty_level = "beginner"
        self.course.is_free = True
        category = BlogCategory.objects.create(name="Web", slug="web")
        self.course.categories.add(category)
        self.course.save_revision().publish()

    def found(self, **params: str) -> list[str]:
        response = self.client.get("/api/v1/learning/courses/", params)
        self.assertEqual(response.status_code, 200)
        courses = response.json()["courses"]
        self.assertEqual(response.json()["pagination"]["total_count"], len(courses))
        return [course["slug"] for course in courses]

    def test_a_search_with_each_filter(self) -> None:
        self.assertEqual(self.found(search="zinnia"), ["python-basics"])
        for name, match, other in (
            ("skill_level", "new", "old"),
            ("category", "web", "data"),
            ("difficulty", "beginner", "advanced"),
            ("is_free", "true", "false"),
        ):
            with self.subTest(filter=name):
                self.assertEqual(self.found(search="zinnia", **{name: match}), ["python-basics"])
                self.assertEqual(self.found(search="zinnia", **{name: other}), [])
                self.assertEqual(self.found(search="zebra", **{name: match}), [])


@override_settings(RATELIMIT_ENABLE=True)
class WriteLimitTests(LessonFixtures):

    def assert_limited(self, url: str) -> None:
        self.as_learner()
        with frozen_ratelimit_clock():
            for _ in range(60):
                self.assertNotEqual(self.client.post(url).status_code, 429)
            self.assertEqual(self.client.post(url).status_code, 429)
            # The limit is the learner's own: somebody else is not held back.
            other: Any = APIClient()
            other.force_authenticate(self.course.instructor)
            self.assertNotEqual(other.post(url).status_code, 429)

    def test_completing_a_lesson(self) -> None:
        self.assert_limited(
            LESSON.format(course="python-basics", lesson="first", action="complete")
        )
        self.assertEqual(WagtailLessonProgress.objects.count(), 2)

    def test_enrolling(self) -> None:
        self.assert_limited(ENROLL.format(course="python-basics", action="enroll"))
        self.assertEqual(WagtailCourseEnrollment.objects.count(), 2)

    def test_unenrolling(self) -> None:
        self.assert_limited(ENROLL.format(course="python-basics", action="unenroll"))
