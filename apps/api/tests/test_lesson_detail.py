"""The Wagtail lesson detail route that the React lesson page reads."""

from __future__ import annotations

from typing import Any

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient
from wagtail.models import Page, Site

from apps.blog.models import CourseChapter, CoursePage, CourseSkill, LessonPage, SkillLevel

User = get_user_model()

URL = "/api/v1/learning/courses/{course}/lessons/{lesson}/"


class LessonDetailTests(TestCase):

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        skill = SkillLevel.objects.create(name="Beginner", slug="beginner-lessons", order=1)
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

        def lesson(parent: CoursePage, slug: str, number: int, **extra: Any) -> LessonPage:
            fields: dict[str, Any] = {
                "title": f"Lesson {slug}",
                "slug": slug,
                "lesson_number": number,
                "estimated_duration": "5 minutes",
                "intro": "<p>Intro</p>",
                "live": True,
            }
            fields.update(extra)
            page: LessonPage = parent.add_child(instance=LessonPage(**fields))
            return page

        self.course = course("python-basics")
        other = course("other-course")
        # Created out of order: navigation follows lesson_number, not tree order.
        lesson(self.course, "third", 3)
        lesson(self.course, "first", 1)
        lesson(
            self.course,
            "second",
            2,
            intro="<p>Loops <script>alert(1)</script>repeat.</p>",
            content=[
                ("text", "<p>Read this.</p>"),
                (
                    "quiz",
                    {
                        "question": "Which keyword?",
                        "options": ["function", "def"],
                        "correct_answer": 1,
                        "explanation": "<p>def</p>",
                    },
                ),
                (
                    "tap_build_code",
                    {
                        "template": "for {{SLOT_1}}:",
                        "solutions": '{"1": ["i", " in ", "range(3)"]}',
                        "distractors": '[" of "]',
                        "explanation": "Counts to two.",
                    },
                ),
            ],
            lesson_objectives=[("objective", "Write a for loop")],
            resources=[
                (
                    "resource",
                    {
                        "title": "Docs",
                        "url": "https://docs.python.org/3/",
                        "description": "The manual",
                        "type": "documentation",
                    },
                )
            ],
        )
        lesson(self.course, "draft", 4, live=False)
        lesson(other, "elsewhere", 1)
        self.client = APIClient()
        self.learner = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )

    def get(self, course: str, lesson: str) -> Any:
        return self.client.get(URL.format(course=course, lesson=lesson))

    def test_visitor_reads_a_lesson(self) -> None:
        response = self.get("python-basics", "second")
        self.assertEqual(response.status_code, 200)
        body = response.json()

        self.assertEqual(body["title"], "Lesson second")
        self.assertEqual(body["slug"], "second")
        self.assertEqual(body["lesson_number"], 2)
        self.assertEqual(body["estimated_duration"], "5 minutes")
        self.assertEqual(
            body["course"],
            {"id": self.course.id, "slug": "python-basics", "title": "Course python-basics"},
        )
        self.assertEqual(body["objectives"], ["Write a for loop"])
        self.assertEqual(
            body["resources"],
            [
                {
                    "title": "Docs",
                    "url": "https://docs.python.org/3/",
                    "description": "The manual",
                    "type": "documentation",
                }
            ],
        )
        self.assertEqual(
            body["navigation"],
            {
                "previous": {"slug": "first", "title": "Lesson first"},
                "next": {"slug": "third", "title": "Lesson third"},
            },
        )
        self.assertEqual(
            [block["type"] for block in body["content"]], ["text", "quiz", "tap_build_code"]
        )
        # A quiz's options are a ListBlock; they must reach JSON as a plain list.
        self.assertEqual(body["content"][1]["value"]["options"], ["function", "def"])
        self.assertEqual(body["content"][2]["value"]["solutions"], {"1": ["i", " in ", "range(3)"]})

    def test_blocks_carry_their_ids(self) -> None:
        # The lesson player sends a block's id with each hint it records.
        content = self.get("python-basics", "second").json()["content"]
        ids = [block["id"] for block in content]
        self.assertTrue(all(isinstance(i, str) and i for i in ids), ids)
        self.assertEqual(len(set(ids)), len(ids))

    def test_intro_is_sanitised(self) -> None:
        intro = self.get("python-basics", "second").json()["intro"]
        self.assertIn("Loops", intro)
        self.assertNotIn("<script", intro)

    def test_intro_links_are_expanded(self) -> None:
        # Wagtail stores an internal link by page id; the reply must carry its URL.
        home = Site.objects.get(is_default_site=True).root_page
        second = LessonPage.objects.get(slug="second")
        second.intro = f'<p>See <a linktype="page" id="{home.id}">home</a>.</p>'
        second.save_revision().publish()
        intro = self.get("python-basics", "second").json()["intro"]
        self.assertIn('href="/"', intro)
        self.assertNotIn("linktype", intro)

    def test_learner_reads_a_lesson(self) -> None:
        self.client.force_authenticate(self.learner)
        self.assertEqual(self.get("python-basics", "second").status_code, 200)

    def test_first_and_last_lessons_have_one_neighbour(self) -> None:
        self.assertEqual(
            self.get("python-basics", "first").json()["navigation"],
            {"previous": None, "next": {"slug": "second", "title": "Lesson second"}},
        )
        # The draft lesson numbered 4 is not a neighbour.
        self.assertIsNone(self.get("python-basics", "third").json()["navigation"]["next"])

    def test_missing_lessons_are_404(self) -> None:
        for course, lesson in (
            ("python-basics", "no-such-lesson"),
            ("python-basics", "draft"),  # not live
            ("python-basics", "elsewhere"),  # belongs to another course
            ("no-such-course", "first"),
        ):
            with self.subTest(course=course, lesson=lesson):
                self.assertEqual(self.get(course, lesson).status_code, 404)

    def test_query_count(self) -> None:
        # A lesson in a chapter, the case that reads the chapters and their skills.
        course = CoursePage.objects.get(slug="python-basics")
        chapter = CourseChapter.objects.create(page=course, title="Basics")
        CourseSkill.objects.create(chapter=chapter, slug="print", name="Print")
        LessonPage.objects.filter(slug="second").update(chapter=chapter)
        self.get("python-basics", "second")  # warm the site and content-type caches
        # The course, the lesson list and the lesson, the course's chapters and their
        # skills, plus Wagtail's view-restriction check for each of the two .public()
        # querysets.
        with self.assertNumQueries(7):
            self.assertEqual(self.get("python-basics", "second").status_code, 200)
