"""Chapters and skills on a course: models, ordering and the course form."""

from __future__ import annotations

from typing import Any

from django.contrib.auth import get_user_model
from django.test import TestCase
from wagtail.models import Page
from wagtail.test.utils.form_data import inline_formset, nested_form_data, rich_text, streamfield

from apps.blog.chapters import SkillInfo, skills_of
from apps.blog.models import CourseChapter, CoursePage, CourseSkill, LessonPage, SkillLevel

User = get_user_model()


class ChapterTests(TestCase):
    def setUp(self) -> None:
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        self.editor = User.objects.create_superuser(
            username="editor", email="editor@example.com", password="testpass123"
        )
        level = SkillLevel.objects.create(name="Beginner", slug="beginner-chapters", order=1)
        self.course = root.add_child(
            instance=CoursePage(
                title="Course",
                slug="course",
                course_code="C1",
                short_description="s",
                detailed_description="d",
                difficulty_level="beginner",
                estimated_duration=1,
                is_free=True,
                instructor=self.editor,
                skill_level=level,
                live=True,
            )
        )

    def chapter(self, title: str, sort_order: int) -> CourseChapter:
        chapter: CourseChapter = CourseChapter.objects.create(
            page=self.course, title=title, sort_order=sort_order
        )
        return chapter

    def lesson(self, chapter: CourseChapter | None = None) -> LessonPage:
        lesson: LessonPage = self.course.add_child(
            instance=LessonPage(
                title="Links",
                slug="links",
                lesson_number=1,
                intro="<p>Intro</p>",
                chapter=chapter,
            )
        )
        return lesson

    def test_chapters_keep_their_order(self) -> None:
        self.chapter("B", 1)
        self.chapter("A", 0)
        self.assertEqual([c.title for c in self.course.chapters.all()], ["A", "B"])

    def test_skills_of_lists_a_chapters_skills_in_order(self) -> None:
        chapter = self.chapter("Links", 0)
        CourseSkill.objects.create(
            chapter=chapter, slug="link-text", name="Write link text", sort_order=1
        )
        CourseSkill.objects.create(
            chapter=chapter, slug="write-a-link", name="Write a link", sort_order=0
        )
        self.assertEqual(
            skills_of(chapter),
            [SkillInfo("write-a-link", "Write a link"), SkillInfo("link-text", "Write link text")],
        )

    def test_deleting_a_chapter_leaves_its_lessons_chapterless(self) -> None:
        chapter = self.chapter("Links", 0)
        lesson = self.lesson(chapter)
        chapter.delete()
        lesson.refresh_from_db()
        self.assertIsNone(lesson.chapter)

    def course_form(self, chapters: list[list[str]]) -> Any:
        form_class = CoursePage.get_edit_handler().get_form_class()
        data = nested_form_data(
            {
                "title": "Course",
                "slug": "course",
                "course_code": "C1",
                "short_description": "s",
                "detailed_description": rich_text("<p>d</p>"),
                "difficulty_level": "beginner",
                "estimated_duration": "1",
                "is_free": "on",
                "skill_level": str(self.course.skill_level_id),
                "instructor": str(self.editor.pk),
                "features": streamfield([]),
                "chapters": inline_formset(
                    [
                        {
                            "title": f"Chapter {number}",
                            "description": "",
                            "skills": inline_formset(
                                [{"slug": slug, "name": slug, "description": ""} for slug in slugs]
                            ),
                        }
                        for number, slugs in enumerate(chapters, start=1)
                    ]
                ),
            }
        )
        return form_class(data, instance=self.course, for_user=self.editor)

    def test_course_form_accepts_distinct_skill_slugs(self) -> None:
        form = self.course_form([["write-a-link"], ["link-text"]])
        self.assertTrue(form.is_valid(), form.errors)

    def test_course_form_refuses_a_skill_slug_used_twice(self) -> None:
        form = self.course_form([["write-a-link"], ["write-a-link"]])
        self.assertFalse(form.is_valid())
        self.assertIn(
            'Skill "write-a-link" is used more than once', " ".join(form.non_field_errors())
        )

    def test_the_scored_blocks_carry_a_skill(self) -> None:
        blocks: dict[str, dict[str, Any]] = {
            "quiz": {
                "question": "Which keyword defines a function?",
                "options": ["function", "def"],
                "correct_answer": 1,
            },
            "fill_blank_code": {"template": "print({{BLANK_1}})", "solutions": '{"1": "3"}'},
            "multiple_choice_code": {
                "template": "print({{CHOICE_1}})",
                "solutions": '{"1": "3"}',
                "choices": '{"1": ["3", "4"]}',
            },
            "tap_build_code": {"template": "print({{SLOT_1}})", "solutions": '{"1": ["3"]}'},
        }
        stream_block = LessonPage._meta.get_field("content").stream_block
        for block_type, value in blocks.items():
            with self.subTest(block=block_type):
                lesson = self.lesson()
                lesson.content = stream_block.to_python(
                    [{"type": block_type, "value": {**value, "skill": "write-a-link"}}]
                )
                lesson.save()
                lesson.refresh_from_db()
                self.assertEqual(lesson.content[0].value["skill"], "write-a-link")
                lesson.delete()

    def test_course_has_no_syllabus(self) -> None:
        self.assertFalse(hasattr(CoursePage, "syllabus"))
