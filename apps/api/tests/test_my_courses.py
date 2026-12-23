"""The Dashboard's route: the signed-in learner's own courses and progress."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient
from wagtail.models import Page, PageViewRestriction

from apps.api.tests.test_course_chapters import make_course, make_lesson
from apps.blog.models import (
    CourseChapter,
    CoursePage,
    CourseSkill,
    LessonPage,
    SkillLevel,
    WagtailCourseEnrollment,
    WagtailLessonPosition,
    WagtailLessonProgress,
)
from apps.learning.models import LessonScore

User = get_user_model()

URL = "/api/v1/learning/my-courses/"


class MyCoursesTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        self.level = SkillLevel.objects.create(name="Beginner", slug="beginner-mc", order=1)
        self.owner = User.objects.create_user(
            username="author", email="author@example.com", password="testpass123"
        )
        self.learner = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        self.other = User.objects.create_user(
            username="other", email="other@example.com", password="testpass123"
        )

    def _course(self, slug: str, parent: Page | None = None) -> CoursePage:
        return make_course(parent or self.root, slug, self.owner, self.level)

    def _chapter(self, course: CoursePage, title: str, *skills: str) -> CourseChapter:
        chapter: CourseChapter = CourseChapter.objects.create(
            page=course, title=title, sort_order=course.chapters.count()
        )
        for index, name in enumerate(skills):
            CourseSkill.objects.create(
                chapter=chapter, slug=f"{course.slug}-{title}-{index}", name=name, sort_order=index
            )
        return chapter

    def _enrol(self, course: CoursePage, user: Any = None) -> WagtailCourseEnrollment:
        enrollment: WagtailCourseEnrollment = WagtailCourseEnrollment.objects.create(
            user=user or self.learner, course=course
        )
        return enrollment

    def _finish(
        self, lesson: LessonPage, points: int = 10, max_points: int = 10, user: Any = None
    ) -> None:
        user = user or self.learner
        WagtailLessonProgress.objects.create(user=user, lesson=lesson)
        LessonScore.objects.create(user=user, page=lesson, points=points, max_points=max_points)

    def _restrict(self, page: Page) -> None:
        PageViewRestriction.objects.create(page=page, restriction_type=PageViewRestriction.LOGIN)

    def _get(self) -> list[dict[str, Any]]:
        client = APIClient()
        client.force_authenticate(user=self.learner)
        response = client.get(URL)
        self.assertEqual(response.status_code, 200)
        return list(response.json()["courses"])

    def test_visitor_is_refused(self) -> None:
        self.assertEqual(reverse("api:my-courses"), URL)
        self.assertIn(APIClient().get(URL).status_code, (401, 403))

    def test_a_learner_with_no_courses_gets_an_empty_list(self) -> None:
        make_lesson(self._course("not-mine"), 1)
        self.assertEqual(self._get(), [])

    def test_counts_lessons_points_and_chapters(self) -> None:
        course = self._course("html")
        text = self._chapter(course, "Text", "Paragraphs", "Headings")
        links = self._chapter(course, "Links", "Anchors")
        empty = self._chapter(course, "Tables", "Rows")
        l1 = make_lesson(course, 1, text)
        l2 = make_lesson(course, 2, text, quiz=True)
        make_lesson(course, 3, links)
        make_lesson(course, 4, links, quiz=True)
        loose = make_lesson(course, 5)
        self._enrol(course)
        self._finish(l1, points=8, max_points=10)
        self._finish(l2, points=20, max_points=30)
        # Finished before points existed: counted as done, with no points.
        WagtailLessonProgress.objects.create(user=self.learner, lesson=loose)

        self.assertEqual(
            self._get(),
            [
                {
                    "slug": "html",
                    "title": "html",
                    "is_free": True,
                    "lessons_done": 3,
                    "lesson_count": 5,
                    "points": {"earned": 28, "possible": 40},
                    "next_lesson": {"slug": "l3", "title": "Lesson 3"},
                    "more_to_come": True,
                    "chapters": [
                        {
                            "number": 1,
                            "title": "Text",
                            "lessons_done": 2,
                            "lesson_count": 2,
                            "quiz_done": True,
                        },
                        {
                            "number": 2,
                            "title": "Links",
                            "lessons_done": 0,
                            "lesson_count": 2,
                            "quiz_done": False,
                        },
                        {
                            "number": 3,
                            "title": empty.title,
                            "lessons_done": 0,
                            "lesson_count": 0,
                            "quiz_done": False,
                        },
                    ],
                    "skills": ["Paragraphs", "Headings"],
                }
            ],
        )

    def test_lessons_and_chapters_follow_their_numbers_not_their_creation(self) -> None:
        course = self._course("html")
        later = self._chapter(course, "Later", "Second skill")
        earlier = self._chapter(course, "Earlier", "First skill")
        CourseChapter.objects.filter(pk=later.pk).update(sort_order=1)
        CourseChapter.objects.filter(pk=earlier.pk).update(sort_order=0)
        second = make_lesson(course, 2, later, quiz=True)
        first = make_lesson(course, 1, earlier, quiz=True)
        self._enrol(course)

        [entry] = self._get()
        self.assertEqual(entry["next_lesson"], {"slug": first.slug, "title": first.title})

        self._finish(second)
        self._finish(first)
        [entry] = self._get()
        self.assertEqual(
            [(chapter["number"], chapter["title"]) for chapter in entry["chapters"]],
            [(1, "Earlier"), (2, "Later")],
        )
        self.assertEqual(entry["skills"], ["First skill", "Second skill"])

    def test_a_priced_course_is_not_free_and_one_without_chapters_lists_none(self) -> None:
        course = self._course("paid")
        CoursePage.objects.filter(pk=course.pk).update(price=10)
        make_lesson(course, 1)
        self._enrol(course)
        [entry] = self._get()
        self.assertFalse(entry["is_free"])
        self.assertEqual(entry["chapters"], [])
        self.assertEqual(entry["skills"], [])
        self.assertFalse(entry["more_to_come"])

    def test_more_is_to_come_until_every_chapter_has_a_published_quiz(self) -> None:
        course = self._course("html")
        text = self._chapter(course, "Text")
        links = self._chapter(course, "Links")
        make_lesson(course, 1, text, quiz=True)
        make_lesson(course, 2, links)
        quiz = make_lesson(course, 3, links, quiz=True, live=False)
        self._enrol(course)
        self.assertTrue(self._get()[0]["more_to_come"])

        LessonPage.objects.filter(pk=quiz.pk).update(live=True)
        self.assertFalse(self._get()[0]["more_to_come"])

    def test_a_chapter_of_another_course_counts_nowhere(self) -> None:
        course = self._course("mine")
        foreign = self._chapter(self._course("theirs"), "Foreign", "Nope")
        stray = make_lesson(course, 1, foreign, quiz=True)
        self._chapter(course, "Own")
        self._enrol(course)
        self._finish(stray)
        [entry] = self._get()
        self.assertEqual(entry["lesson_count"], 1)
        self.assertEqual(entry["chapters"][0]["lesson_count"], 0)
        self.assertEqual(entry["skills"], [])

    def test_only_my_own_progress(self) -> None:
        course = self._course("html")
        chapter = self._chapter(course, "Text", "Paragraphs")
        l1 = make_lesson(course, 1, chapter)
        l2 = make_lesson(course, 2, chapter, quiz=True)
        second = self._course("css")
        css_lesson = make_lesson(second, 1)
        self._enrol(course)
        self._enrol(second)
        self._finish(l1, points=5)
        before = self._get()

        theirs = self._course("theirs-only")
        self._enrol(course, user=self.other)
        self._enrol(theirs, user=self.other)
        self._finish(l1, user=self.other)
        self._finish(l2, user=self.other)
        # On a lesson of my second course, later than anything of mine: counted
        # as mine, it would put that course first.
        position = WagtailLessonPosition.objects.create(
            user=self.other, lesson=css_lesson, card_index=1
        )
        WagtailLessonPosition.objects.filter(pk=position.pk).update(
            updated_at=timezone.now() + timedelta(days=1)
        )

        self.assertEqual(self._get(), before)
        self.assertEqual([entry["slug"] for entry in before], ["html", "css"])

    def test_unpublished_and_private_lessons_count_nowhere(self) -> None:
        course = self._course("html")
        chapter = self._chapter(course, "Text", "Paragraphs")
        draft = make_lesson(course, 1, chapter, live=False)
        private = make_lesson(course, 2, chapter, quiz=True)
        self._restrict(private)
        shown = make_lesson(course, 3, chapter)
        self._enrol(course)
        self._finish(draft)
        self._finish(private)

        [entry] = self._get()

        self.assertEqual(entry["lessons_done"], 0)
        self.assertEqual(entry["lesson_count"], 1)
        self.assertEqual(entry["points"], {"earned": 0, "possible": 0})
        self.assertEqual(entry["next_lesson"], {"slug": shown.slug, "title": shown.title})
        self.assertEqual(entry["chapters"][0]["lesson_count"], 1)
        self.assertFalse(entry["chapters"][0]["quiz_done"])
        self.assertEqual(entry["skills"], [])

    def test_left_course_is_absent_and_returns_with_its_progress(self) -> None:
        course = self._course("html")
        lesson = make_lesson(course, 1)
        enrollment = self._enrol(course)
        self._finish(lesson)
        enrollment.delete()
        self.assertEqual(self._get(), [])
        self._enrol(course)
        [entry] = self._get()
        self.assertEqual(entry["lessons_done"], 1)
        self.assertEqual(entry["points"], {"earned": 10, "possible": 10})

    def test_unpublished_or_private_course_is_absent(self) -> None:
        draft = self._course("draft")
        private = self._course("private")
        section = self.root.add_child(instance=Page(title="Section", slug="section"))
        inside = self._course("inside-private", parent=section)
        for course in (draft, private, inside):
            make_lesson(course, 1)
            self._enrol(course)
        CoursePage.objects.filter(pk=draft.pk).update(live=False)
        self._restrict(private)
        self._restrict(section)
        self.assertEqual(self._get(), [])

    def test_all_done_has_no_next_lesson(self) -> None:
        course = self._course("html")
        lessons = [make_lesson(course, 1), make_lesson(course, 2)]
        self._enrol(course)
        for lesson in lessons:
            self._finish(lesson)
        [entry] = self._get()
        self.assertIsNone(entry["next_lesson"])
        self.assertEqual(entry["lessons_done"], 2)

    def test_course_with_no_lessons(self) -> None:
        course = self._course("bare")
        self._chapter(course, "Soon", "Later")
        self._enrol(course)
        [entry] = self._get()
        self.assertIsNone(entry["next_lesson"])
        self.assertEqual(entry["lesson_count"], 0)
        self.assertEqual(entry["lessons_done"], 0)
        self.assertEqual(entry["points"], {"earned": 0, "possible": 0})
        self.assertEqual(entry["chapters"][0]["lesson_count"], 0)
        self.assertEqual(entry["skills"], [])

    def _two_courses(self) -> tuple[LessonPage, LessonPage]:
        """Two enrolments, "newer" made a day after "older", and a lesson of each."""
        now = timezone.now()
        lessons = []
        for slug, days in (("older", 2), ("newer", 1)):
            course = self._course(slug)
            lessons.append(make_lesson(course, 1))
            self._enrol(course)
            WagtailCourseEnrollment.objects.filter(course=course).update(
                enrolled_at=now - timedelta(days=days)
            )
        return lessons[0], lessons[1]

    def _order(self) -> list[str]:
        return [entry["slug"] for entry in self._get()]

    def test_latest_activity_first(self) -> None:
        lesson, _ = self._two_courses()
        # Not something the learner did, so it does not count.
        WagtailCourseEnrollment.objects.filter(course__slug="older").update(
            last_activity=timezone.now() + timedelta(days=1)
        )
        self.assertEqual(self._order(), ["newer", "older"])
        WagtailLessonPosition.objects.create(user=self.learner, lesson=lesson, card_index=1)
        self.assertEqual(self._order(), ["older", "newer"])

    def test_finishing_a_lesson_puts_its_course_first(self) -> None:
        lesson, _ = self._two_courses()
        self._finish(lesson)
        self.assertEqual(self._order(), ["older", "newer"])

    def test_activity_in_a_lesson_no_longer_shown_leaves_the_order(self) -> None:
        lesson, _ = self._two_courses()
        finished = make_lesson(lesson.get_parent().specific, 2)
        self._finish(finished)
        WagtailLessonPosition.objects.create(user=self.learner, lesson=lesson, card_index=1)
        self.assertEqual(self._order(), ["older", "newer"])
        hidden = [finished, lesson]

        # A queryset update, so that no signal touches the enrolment.
        LessonPage.objects.filter(pk__in=[item.pk for item in hidden]).update(live=False)
        self.assertEqual(self._order(), ["newer", "older"])

        LessonPage.objects.filter(pk__in=[item.pk for item in hidden]).update(live=True)
        for item in hidden:
            self._restrict(item)
        self.assertEqual(self._order(), ["newer", "older"])

    def test_publishing_a_lesson_does_not_change_the_order(self) -> None:
        lesson, _ = self._two_courses()
        before = WagtailCourseEnrollment.objects.get(course__slug="older").last_activity
        lesson.save_revision().publish()
        after = WagtailCourseEnrollment.objects.get(course__slug="older").last_activity
        self.assertGreater(after, before)  # the publish signal did touch the enrolment
        self.assertEqual(self._order(), ["newer", "older"])
