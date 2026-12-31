"""The films used in the phone app's practice, and the command that adds the recaps."""

from __future__ import annotations

import tempfile
from io import StringIO
from typing import Any

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.management import CommandError, call_command
from django.test import SimpleTestCase, TestCase, override_settings
from wagtail.models import Page

from apps.blog.lesson_videos import asks_as_quiz
from apps.blog.models import (
    CourseChapter,
    CoursePage,
    LessonPage,
    LessonVideo,
    PracticeFilm,
    SkillLevel,
)
from apps.blog.test_lesson_videos import make_video, recap_fields

User = get_user_model()


class AsksAsQuizTests(SimpleTestCase):
    def test_a_question_with_one_right_answer(self) -> None:
        self.assertEqual(
            asks_as_quiz("What is missing?\n* href\nsrc\n\nalt"),
            {"question": "What is missing?", "options": ["href", "src", "alt"], "correct": 0},
        )

    def test_line_ends_of_a_form_and_spaces_do_not_matter(self) -> None:
        self.assertEqual(
            asks_as_quiz("Which  tag?\r\n<a>\r\n*  <p>\r\n"),
            {"question": "Which tag?", "options": ["<a>", "<p>"], "correct": 1},
        )

    def test_anything_else_is_no_question(self) -> None:
        for asks in ("", "Only a question", "Q\na\nb", "Q\n* a\n* b", "Q\n* a", "Q\n* \nb\nc"):
            with self.subTest(asks):
                self.assertIsNone(asks_as_quiz(asks))


class PracticeFilmCase(TestCase):
    """A course with a chapter and two lessons in it; only the first has a recap."""

    def setUp(self) -> None:
        media = tempfile.TemporaryDirectory()
        self.addCleanup(media.cleanup)
        settings = override_settings(MEDIA_ROOT=media.name)
        settings.enable()
        self.addCleanup(settings.disable)
        self.root = Page.objects.filter(depth=1).first() or Page.add_root(title="R", slug="root")
        self.level = SkillLevel.objects.create(name="Beginner", slug="films", order=1)
        self.teacher = User.objects.create_user("teacher", "teacher@example.com", "testpass123")
        self.course = self.add_course("html")
        self.chapter = CourseChapter.objects.create(page=self.course, title="Links")
        self.recap = make_video("recap-3", **recap_fields())
        self.lesson = self.add_lesson(self.course, 3, chapter=self.chapter, recap=self.recap)
        self.add_lesson(self.course, 4, chapter=self.chapter)

    def add_course(self, slug: str) -> CoursePage:
        course: CoursePage = self.root.add_child(
            instance=CoursePage(
                title=slug,
                slug=slug,
                course_code=slug,
                short_description="s",
                detailed_description="d",
                difficulty_level="beginner",
                estimated_duration=1,
                is_free=True,
                instructor=self.teacher,
                skill_level=self.level,
                live=True,
            )
        )
        return course

    def add_lesson(
        self,
        course: CoursePage,
        number: int,
        chapter: CourseChapter | None = None,
        recap: LessonVideo | None = None,
    ) -> LessonPage:
        lesson: LessonPage = course.add_child(
            instance=LessonPage(
                title=f"Lesson {number}",
                slug=f"{course.slug}-{number}",
                lesson_number=number,
                estimated_duration="5 minutes",
                intro="<p>Intro</p>",
                content=[],
                chapter=chapter,
                recap_video=recap,
                live=True,
            )
        )
        return lesson


class PracticeFilmTests(PracticeFilmCase):
    def refused(self, **fields: Any) -> list[str]:
        film = PracticeFilm(**{"video": self.recap, "chapter": self.chapter, **fields})
        with self.assertRaises(ValidationError) as caught:
            film.full_clean()
        return sorted(caught.exception.message_dict)

    def test_a_recap_is_accepted(self) -> None:
        PracticeFilm(video=self.recap, chapter=self.chapter, lesson=self.lesson).full_clean()

    def test_a_film_without_a_stop_is_refused(self) -> None:
        self.assertEqual(self.refused(video=make_video("intro-9")), ["video"])

    def test_a_film_whose_question_cannot_be_read_is_refused(self) -> None:
        video = make_video("bad-asks", **recap_fields(asks="Which?\na\nb"))
        self.assertEqual(self.refused(video=video), ["video"])

    def test_a_lesson_of_another_course_is_refused(self) -> None:
        other = self.add_lesson(self.add_course("css"), 1)
        self.assertEqual(self.refused(lesson=other), ["lesson"])

    def test_an_empty_form_says_what_is_missing(self) -> None:
        with self.assertRaises(ValidationError) as caught:
            PracticeFilm(lesson=self.lesson).full_clean()
        self.assertEqual(sorted(caught.exception.message_dict), ["chapter", "video"])


class AddRecapFilmsTests(PracticeFilmCase):
    def run_command(self, slug: str = "html") -> str:
        out = StringIO()
        call_command("add_recap_films", slug, stdout=out)
        return out.getvalue()

    def test_adds_a_film_for_each_recap(self) -> None:
        self.assertIn("1 added", self.run_command())
        film = PracticeFilm.objects.get()
        self.assertEqual(
            (film.video, film.chapter, film.lesson, film.position, film.in_use),
            (self.recap, self.chapter, self.lesson, 3, True),
        )

    def test_a_second_run_leaves_what_was_set_in_wagtail(self) -> None:
        self.run_command()
        PracticeFilm.objects.update(in_use=False, position=40)
        self.assertIn("0 added", self.run_command())
        film = PracticeFilm.objects.get()
        self.assertEqual((film.in_use, film.position), (False, 40))

    def test_names_a_lesson_that_is_in_no_chapter(self) -> None:
        self.add_lesson(self.course, 5, recap=make_video("recap-5", **recap_fields()))
        out = self.run_command()
        self.assertIn("1 added", out)
        self.assertIn("html-5", out)

    def test_names_a_recap_whose_question_cannot_be_read(self) -> None:
        LessonVideo.objects.filter(pk=self.recap.pk).update(stop_at=None)
        self.assertIn("html-3", self.run_command())
        self.assertFalse(PracticeFilm.objects.exists())

    def test_an_unknown_course_is_an_error(self) -> None:
        with self.assertRaises(CommandError):
            self.run_command("nope")
