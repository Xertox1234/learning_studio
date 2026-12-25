"""The course detail route lists the lessons, the chapters and the learner's next lesson."""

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
    CourseChapter,
    CoursePage,
    CourseSkill,
    LessonPage,
    SkillLevel,
    WagtailLessonProgress,
)

User = get_user_model()

URL = "/api/v1/learning/courses/{course}/"


def make_course(root: Page, slug: str, owner: Any, level: SkillLevel) -> CoursePage:
    course: CoursePage = root.add_child(
        instance=CoursePage(
            title=slug,
            slug=slug,
            course_code=slug.upper()[:20],
            short_description="s",
            detailed_description="d",
            difficulty_level="beginner",
            estimated_duration=1,
            is_free=True,
            instructor=owner,
            skill_level=level,
            live=True,
        )
    )
    return course


def make_lesson(
    course: CoursePage,
    number: int,
    chapter: CourseChapter | None = None,
    quiz: bool = False,
    live: bool = True,
) -> LessonPage:
    lesson = LessonPage(
        title=f"Lesson {number}",
        slug=f"l{number}",
        lesson_number=number,
        estimated_duration="5 minutes",
        intro="<p>Intro</p>",
        is_chapter_quiz=quiz,
        live=live,
    )
    lesson.chapter = chapter
    created: LessonPage = course.add_child(instance=lesson)
    return created


class CourseChaptersApiTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        self.level = SkillLevel.objects.create(name="Beginner", slug="beginner-ch", order=1)
        self.owner = User.objects.create_user(
            username="author", email="author@example.com", password="testpass123"
        )
        self.learner = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        self.course = make_course(self.root, "chapter-course", self.owner, self.level)
        self.chapter_a = self._chapter(self.course, "Links", [("write-a-link", "Write a link")])
        self.chapter_b = self._chapter(self.course, "Lists", [("make-a-list", "Make a list")])
        self.l1 = make_lesson(self.course, 1, self.chapter_a)
        self.l2 = make_lesson(self.course, 2, self.chapter_a, quiz=True)
        self.l3 = make_lesson(self.course, 3, self.chapter_b)
        self.l4 = make_lesson(self.course, 4)
        make_lesson(self.course, 5, self.chapter_b, live=False)

    def _chapter(
        self, course: CoursePage, title: str, skills: list[tuple[str, str]]
    ) -> CourseChapter:
        chapter: CourseChapter = CourseChapter.objects.create(page=course, title=title)
        for slug, name in skills:
            CourseSkill.objects.create(chapter=chapter, slug=slug, name=name)
        return chapter

    def _get(self, course: CoursePage | None = None, user: Any = None) -> dict:
        client = APIClient()
        if user is not None:
            client.force_authenticate(user=user)
        response = client.get(URL.format(course=(course or self.course).slug))
        self.assertEqual(response.status_code, 200)
        return dict(response.data)

    def _complete(self, *lessons: LessonPage) -> None:
        for lesson in lessons:
            WagtailLessonProgress.objects.create(user=self.learner, lesson=lesson)

    def test_visitor_gets_lessons_and_chapters(self) -> None:
        data = self._get()
        self.assertNotIn("syllabus", data)
        self.assertEqual([lesson["slug"] for lesson in data["lessons"]], ["l1", "l2", "l3", "l4"])
        self.assertEqual(
            data["lessons"][0],
            {"slug": "l1", "title": "Lesson 1", "lesson_number": 1, "completed": False},
        )
        self.assertFalse(any(lesson["completed"] for lesson in data["lessons"]))
        a, b = data["chapters"]
        self.assertEqual(a["id"], self.chapter_a.pk)
        self.assertEqual(a["title"], "Links")
        self.assertEqual(a["description"], "")
        self.assertEqual(a["skills"], [{"slug": "write-a-link", "name": "Write a link"}])
        self.assertEqual(a["lessons"], ["l1", "l2"])
        self.assertEqual(a["quiz_lesson"], "l2")
        self.assertFalse(a["quiz_done"])
        self.assertEqual(b["lessons"], ["l3"])
        self.assertIsNone(b["quiz_lesson"])
        self.assertIsNone(data["next_lesson"])

    def test_learner_gets_completed_marks_and_next_lesson(self) -> None:
        self._complete(self.l1, self.l2)
        data = self._get(user=self.learner)
        done = {lesson["slug"]: lesson["completed"] for lesson in data["lessons"]}
        self.assertEqual(done, {"l1": True, "l2": True, "l3": False, "l4": False})
        a, b = data["chapters"]
        self.assertTrue(a["quiz_done"])
        self.assertFalse(b["quiz_done"])
        self.assertEqual(data["next_lesson"], "l3")

    def test_next_lesson_is_null_when_everything_is_done(self) -> None:
        self._complete(self.l1, self.l2, self.l3, self.l4)
        data = self._get(user=self.learner)
        self.assertIsNone(data["next_lesson"])

    def test_a_chapter_with_no_live_lessons_is_listed_empty(self) -> None:
        empty = self._chapter(self.course, "Empty", [])
        data = self._get(user=self.learner)
        entry = next(chapter for chapter in data["chapters"] if chapter["id"] == empty.pk)
        self.assertEqual(entry["lessons"], [])
        self.assertIsNone(entry["quiz_lesson"])
        self.assertFalse(entry["quiz_done"])
        self.assertEqual(entry["skills"], [])

    def test_a_lesson_whose_chapter_belongs_to_another_course_is_chapterless(self) -> None:
        other = make_course(self.root, "other-course", self.owner, self.level)
        foreign = self._chapter(other, "Foreign", [])
        stray = make_lesson(self.course, 6, foreign, quiz=True)
        data = self._get()
        self.assertIn(stray.slug, [lesson["slug"] for lesson in data["lessons"]])
        for chapter in data["chapters"]:
            self.assertNotIn(stray.slug, chapter["lessons"])
            self.assertNotEqual(chapter["quiz_lesson"], stray.slug)

    def test_a_quiz_flag_without_a_chapter_is_ignored(self) -> None:
        make_lesson(self.course, 7, None, quiz=True)
        data = self._get()
        for chapter in data["chapters"]:
            self.assertNotIn("l7", chapter["lessons"])
            self.assertNotEqual(chapter["quiz_lesson"], "l7")

    def test_a_course_without_chapters_lists_its_lessons(self) -> None:
        plain = make_course(self.root, "plain-course", self.owner, self.level)
        make_lesson(plain, 1)
        make_lesson(plain, 2)
        data = self._get(plain)
        self.assertEqual(data["chapters"], [])
        self.assertEqual([lesson["slug"] for lesson in data["lessons"]], ["l1", "l2"])

    def test_query_count_does_not_grow_with_chapters(self) -> None:
        small = make_course(self.root, "small-course", self.owner, self.level)
        chapter = self._chapter(small, "One", [("s1", "S1")])
        make_lesson(small, 1, chapter)
        make_lesson(small, 2, chapter)
        big = make_course(self.root, "big-course", self.owner, self.level)
        for index in range(3):
            chapter = self._chapter(big, f"C{index}", [(f"a{index}", "A"), (f"b{index}", "B")])
            make_lesson(big, index * 2 + 1, chapter)
            make_lesson(big, index * 2 + 2, chapter, quiz=True)
        client = APIClient()
        client.force_authenticate(user=self.learner)
        counts = []
        for course in (small, big):
            cache.clear()
            with CaptureQueriesContext(connection) as captured:
                response = client.get(URL.format(course=course.slug))
            self.assertEqual(response.status_code, 200)
            counts.append(len(captured))
        self.assertEqual(counts[0], counts[1], counts)

    def test_a_learner_with_no_progress_starts_at_the_first_lesson(self) -> None:
        data = self._get(user=self.learner)
        self.assertEqual(data["next_lesson"], "l1")


LESSON_URL = "/api/v1/learning/courses/{course}/lessons/{lesson}/"


class LessonChapterTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        self.level = SkillLevel.objects.create(name="Beginner", slug="beginner-lc", order=1)
        self.owner = User.objects.create_user(
            username="author2", email="author2@example.com", password="testpass123"
        )
        self.course = make_course(self.root, "lesson-chapter-course", self.owner, self.level)
        self.links = self._chapter("Links", [("write-a-link", "Write a link")])
        self.forms = self._chapter("Forms", [("make-a-form", "Make a form"), ("label", "Label")])

    def _chapter(self, title: str, skills: list[tuple[str, str]]) -> CourseChapter:
        chapter: CourseChapter = CourseChapter.objects.create(page=self.course, title=title)
        for slug, name in skills:
            CourseSkill.objects.create(chapter=chapter, slug=slug, name=name)
        return chapter

    def _chapter_of(self, slug: str) -> Any:
        response = APIClient().get(LESSON_URL.format(course=self.course.slug, lesson=slug))
        self.assertEqual(response.status_code, 200)
        return response.json()["chapter"]

    def test_a_lesson_names_its_chapter(self) -> None:
        make_lesson(self.course, 1, self.links)
        make_lesson(self.course, 2, self.forms)
        self.assertEqual(
            self._chapter_of("l2"),
            {
                "title": "Forms",
                "description": "",
                "number": 2,
                "is_first": True,
                "is_quiz": False,
                "is_last": False,
                "skills": [
                    {"slug": "make-a-form", "name": "Make a form"},
                    {"slug": "label", "name": "Label"},
                ],
                "end_video": None,
            },
        )

    def test_a_lesson_carries_its_chapters_description(self) -> None:
        self.links.description = "Join one page to another."
        self.links.save()
        make_lesson(self.course, 1, self.links)
        self.assertEqual(self._chapter_of("l1")["description"], "Join one page to another.")

    def test_only_each_chapters_first_lesson_is_first(self) -> None:
        make_lesson(self.course, 1, self.links)
        make_lesson(self.course, 2, self.links, quiz=True)
        make_lesson(self.course, 3, self.forms)
        make_lesson(self.course, 4, self.forms, quiz=True)
        self.assertEqual(
            [self._chapter_of(f"l{n}")["is_first"] for n in (1, 2, 3, 4)],
            [True, False, True, False],
        )

    def test_an_unpublished_lesson_is_not_the_chapters_first(self) -> None:
        make_lesson(self.course, 1, self.links, live=False)
        make_lesson(self.course, 2, self.links)
        make_lesson(self.course, 3, self.links)
        self.assertTrue(self._chapter_of("l2")["is_first"])
        self.assertFalse(self._chapter_of("l3")["is_first"])

    def test_the_last_chapters_quiz_is_last(self) -> None:
        make_lesson(self.course, 1, self.links, quiz=True)
        make_lesson(self.course, 2, self.forms, quiz=True)
        chapter = self._chapter_of("l2")
        self.assertTrue(chapter["is_quiz"])
        self.assertTrue(chapter["is_last"])

    def test_an_earlier_chapters_quiz_is_not_last(self) -> None:
        make_lesson(self.course, 1, self.links, quiz=True)
        make_lesson(self.course, 2, self.forms, quiz=True)
        chapter = self._chapter_of("l1")
        self.assertTrue(chapter["is_quiz"])
        self.assertFalse(chapter["is_last"])

    def test_no_quiz_is_last_while_a_later_chapter_is_empty(self) -> None:
        make_lesson(self.course, 1, self.links, quiz=True)
        self.assertFalse(self._chapter_of("l1")["is_last"])

    def test_no_quiz_is_last_while_a_chapter_is_published_in_part(self) -> None:
        make_lesson(self.course, 1, self.links, quiz=True)
        make_lesson(self.course, 2, self.forms)
        make_lesson(self.course, 3, self.forms, quiz=True, live=False)
        self.assertFalse(self._chapter_of("l1")["is_last"])
        self.assertFalse(self._chapter_of("l2")["is_last"])

    def test_the_last_quiz_is_not_last_while_an_earlier_chapter_has_none(self) -> None:
        make_lesson(self.course, 1, self.links)
        make_lesson(self.course, 2, self.forms, quiz=True)
        self.assertFalse(self._chapter_of("l2")["is_last"])

    def test_a_chapterless_lesson_has_no_chapter(self) -> None:
        make_lesson(self.course, 1, None, quiz=True)
        self.assertIsNone(self._chapter_of("l1"))

    def test_a_chapter_from_another_course_is_ignored(self) -> None:
        other = make_course(self.root, "other-lc-course", self.owner, self.level)
        foreign = CourseChapter.objects.create(page=other, title="Foreign")
        make_lesson(self.course, 1, foreign, quiz=True)
        self.assertIsNone(self._chapter_of("l1"))

    def test_a_deleted_chapter_leaves_its_lessons_chapterless(self) -> None:
        make_lesson(self.course, 1, self.forms, quiz=True)
        self.assertIsNotNone(self._chapter_of("l1"))
        self.forms.delete()
        self.assertIsNone(self._chapter_of("l1"))
