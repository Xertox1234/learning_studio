"""Recording that a learner finished a Wagtail lesson."""

from __future__ import annotations

from typing import Any

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient
from wagtail.models import Page

from apps.blog.models import (
    CoursePage,
    LessonPage,
    SkillLevel,
    WagtailCourseEnrollment,
    WagtailLessonProgress,
)
from apps.blog.signals import recount_course_progress

User = get_user_model()

LESSON = "/api/v1/learning/courses/{course}/lessons/{lesson}/{action}/"
ENROLL = "/api/v1/learning/courses/{course}/{action}/"


class LessonFixtures(TestCase):
    """Two courses and their lessons, and a learner. Holds no tests, so other modules can build on it."""

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        skill = SkillLevel.objects.create(name="Beginner", slug="beginner-progress", order=1)
        owner = User.objects.create_user(
            username="author", email="author@example.com", password="testpass123"
        )

        def course(slug: str) -> CoursePage:
            page: CoursePage = root.add_child(
                instance=CoursePage(
                    title=f"Course {slug}",
                    slug=slug,
                    course_code=slug[:8],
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
            return page

        def lesson(parent: CoursePage, slug: str, number: int, live: bool = True) -> LessonPage:
            page: LessonPage = parent.add_child(
                instance=LessonPage(
                    title=f"Lesson {slug}",
                    slug=slug,
                    lesson_number=number,
                    estimated_duration="5 minutes",
                    intro="<p>Intro</p>",
                    live=live,
                )
            )
            return page

        self.course = course("python-basics")
        other = course("other-course")
        for number, slug in enumerate(("first", "second", "third"), start=1):
            lesson(self.course, slug, number)
        lesson(self.course, "draft", 4, live=False)  # not counted, not completable
        lesson(other, "elsewhere", 1)
        self.learner = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        self.client = APIClient()

    def as_learner(self, user: Any = None) -> None:
        self.client.force_authenticate(user or self.learner)

    def progress(self, lesson: str, course: str = "python-basics") -> Any:
        return self.client.get(LESSON.format(course=course, lesson=lesson, action="progress"))

    def complete(self, lesson: str, course: str = "python-basics") -> Any:
        return self.client.post(LESSON.format(course=course, lesson=lesson, action="complete"))

    def enrolment(self) -> WagtailCourseEnrollment | None:
        return WagtailCourseEnrollment.objects.filter(user=self.learner, course=self.course).first()


class LessonProgressTests(LessonFixtures):

    def test_a_visitor_has_no_progress(self) -> None:
        self.assertIn(self.progress("first").status_code, (401, 403))
        self.assertIn(self.complete("first").status_code, (401, 403))
        self.assertFalse(WagtailLessonProgress.objects.exists())

    def test_a_lesson_starts_unfinished(self) -> None:
        self.as_learner()
        response = self.progress("first")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {"completed": False, "completed_at": None, "points": None, "card_points": {}},
        )

    def test_finishing_a_lesson_records_it_and_enrols_the_learner(self) -> None:
        self.as_learner()
        response = self.complete("first")
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertTrue(body["completed"])
        self.assertIsNotNone(body["completed_at"])
        # The draft lesson is not one of the course's lessons.
        self.assertEqual(
            body["course_progress"],
            {"completed_lessons": 1, "total_lessons": 3, "progress_percentage": 33},
        )
        enrolment = self.enrolment()
        assert enrolment is not None
        self.assertEqual(enrolment.progress_percentage, 33)
        self.assertEqual(self.progress("first").json()["completed"], True)
        self.assertEqual(self.progress("second").json()["completed"], False)

    def test_finishing_twice_keeps_the_first_record(self) -> None:
        self.as_learner()
        first = self.complete("first").json()["completed_at"]
        response = self.complete("first")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["completed_at"], first)
        self.assertEqual(WagtailLessonProgress.objects.count(), 1)
        self.assertEqual(WagtailCourseEnrollment.objects.count(), 1)

    def test_finishing_every_lesson_reaches_one_hundred_percent(self) -> None:
        self.as_learner()
        for lesson in ("first", "second", "third"):
            self.complete(lesson)
        enrolment = self.enrolment()
        assert enrolment is not None
        self.assertEqual(enrolment.progress_percentage, 100)

    def test_publishing_or_unpublishing_a_lesson_recounts_progress(self) -> None:
        self.as_learner()
        for lesson in ("first", "second", "third"):
            self.complete(lesson)
        new = self.course.add_child(
            instance=LessonPage(
                title="Lesson fourth",
                slug="fourth",
                lesson_number=5,
                estimated_duration="5 minutes",
                intro="<p>Intro</p>",
                live=False,
            )
        )
        new.save_revision().publish()
        enrolment = self.enrolment()
        assert enrolment is not None
        self.assertEqual(enrolment.progress_percentage, 75)

        LessonPage.objects.get(slug="fourth").unpublish()
        enrolment.refresh_from_db()
        self.assertEqual(enrolment.progress_percentage, 100)

        LessonPage.objects.get(slug="first").delete()
        enrolment.refresh_from_db()
        self.assertEqual(enrolment.progress_percentage, 100)
        LessonPage.objects.get(slug="draft").save_revision().publish()
        enrolment.refresh_from_db()
        self.assertEqual(enrolment.progress_percentage, 66)

    def test_the_recount_gives_each_learner_their_own_share_in_a_fixed_number_of_queries(
        self,
    ) -> None:
        lessons = [LessonPage.objects.get(slug=slug) for slug in ("first", "second", "third")]

        def enrol(finished: int) -> WagtailCourseEnrollment:
            name = f"learner-{finished}"
            user = User.objects.create_user(username=name, email=f"{name}@example.com")
            for lesson in lessons[:finished]:
                WagtailLessonProgress.objects.create(user=user, lesson=lesson)
            # A lesson of another course must not count.
            WagtailLessonProgress.objects.create(
                user=user, lesson=LessonPage.objects.get(slug="elsewhere")
            )
            enrolment: WagtailCourseEnrollment = WagtailCourseEnrollment.objects.create(
                user=user, course=self.course, progress_percentage=7
            )
            return enrolment

        enrolments = [enrol(0)]
        lessons[0].get_parent()  # a page remembers its parent: ask before counting
        with CaptureQueriesContext(connection) as one:
            recount_course_progress(lessons[0])
        enrolments += [enrol(finished) for finished in (1, 2, 3)]
        with CaptureQueriesContext(connection) as four:
            recount_course_progress(lessons[0])

        self.assertEqual(len(four), len(one))
        for enrolment, expected in zip(enrolments, (0, 33, 66, 100), strict=True):
            enrolment.refresh_from_db()
            self.assertEqual(enrolment.progress_percentage, expected)
            enrolment.update_progress()  # the one-learner sum agrees
            self.assertEqual(enrolment.progress_percentage, expected)

    def test_a_course_left_with_no_lessons_goes_back_to_zero(self) -> None:
        self.as_learner()
        self.complete("first")
        for slug in ("first", "second", "third"):
            LessonPage.objects.get(slug=slug).unpublish()
        enrolment = self.enrolment()
        assert enrolment is not None
        self.assertEqual(enrolment.progress_percentage, 0)

    def test_progress_belongs_to_one_learner(self) -> None:
        self.as_learner()
        self.complete("first")
        other = User.objects.create_user(
            username="other", email="other@example.com", password="testpass123"
        )
        self.as_learner(other)
        self.assertEqual(self.progress("first").json()["completed"], False)

    def test_missing_lessons_are_404(self) -> None:
        self.as_learner()
        for course, lesson in (
            ("python-basics", "no-such-lesson"),
            ("python-basics", "draft"),  # not live
            ("python-basics", "elsewhere"),  # belongs to another course
            ("no-such-course", "first"),
        ):
            with self.subTest(course=course, lesson=lesson):
                self.assertEqual(self.progress(lesson, course).status_code, 404)
                self.assertEqual(self.complete(lesson, course).status_code, 404)
        self.assertFalse(WagtailLessonProgress.objects.exists())

    def test_enrolling_again_keeps_finished_lessons(self) -> None:
        # Unenrolling keeps lesson progress, as the course page promises, and
        # enrolling again counts it.
        self.as_learner()
        self.complete("first")
        self.complete("second")
        self.client.post(ENROLL.format(course="python-basics", action="unenroll"))
        self.assertIsNone(self.enrolment())
        response = self.client.post(ENROLL.format(course="python-basics", action="enroll"))
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["enrollment"]["progress_percentage"], 66)
