"""Chapters and skills on a course: models, ordering and the course form."""

from __future__ import annotations

from typing import Any

from django.contrib.auth import get_user_model
from django.test import TestCase
from wagtail.models import Page
from wagtail.test.utils.form_data import inline_formset, nested_form_data, rich_text, streamfield

from apps.blog.chapters import (
    FINAL_QUIZ_ERROR,
    LessonSlot,
    SkillInfo,
    content_problems,
    order_problems,
    skills_of,
)
from apps.blog.models import CourseChapter, CoursePage, CourseSkill, LessonPage, SkillLevel

User = get_user_model()


class ChapterCase(TestCase):
    def setUp(self) -> None:
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        self.editor = User.objects.create_superuser(  # nosec B106 - test fixture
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


class ChapterTests(ChapterCase):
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


def slot(title: str, number: int, chapter_id: int | None, is_quiz: bool = False) -> LessonSlot:
    return LessonSlot(title, number, chapter_id, is_quiz)


class OrderProblemsTests(TestCase):
    def test_order_accepts_consecutive_chapters_with_quiz_last(self) -> None:
        lessons = [
            slot("L1", 1, 1),
            slot("L2", 2, 1, True),
            slot("L3", 3, 2),
            slot("L4", 4, 2, True),
        ]
        self.assertEqual(order_problems(lessons, [1, 2]), [])

    def test_order_accepts_chapterless_lessons_anywhere(self) -> None:
        lessons = [slot("L1", 1, None), slot("L2", 2, 1), slot("L3", 3, None), slot("L4", 4, 1)]
        self.assertEqual(order_problems(lessons, [1]), [])

    def test_order_refuses_a_split_chapter(self) -> None:
        lessons = [slot("L1", 1, 1), slot("L2", 2, 2), slot("L3", 3, 1)]
        self.assertEqual(
            order_problems(lessons, [1, 2]),
            ["L3: lessons of a chapter must be numbered one after another."],
        )

    def test_order_refuses_chapters_out_of_course_order(self) -> None:
        lessons = [slot("L1", 1, 2), slot("L2", 2, 1)]
        self.assertEqual(
            order_problems(lessons, [1, 2]),
            ["L2: its chapter comes earlier in the course than the lessons before it."],
        )

    def test_order_refuses_a_quiz_that_is_not_last(self) -> None:
        lessons = [slot("L1", 1, 1, True), slot("L2", 2, 1)]
        self.assertEqual(
            order_problems(lessons, [1]),
            ["L1: the chapter quiz must be its chapter's last lesson."],
        )

    def test_order_refuses_two_quizzes_in_a_chapter(self) -> None:
        lessons = [slot("L1", 1, 1, True), slot("L2", 2, 1, True)]
        problems = order_problems(lessons, [1])
        self.assertIn("L2: this chapter already has a quiz lesson.", problems)

    def test_order_refuses_a_quiz_without_a_chapter(self) -> None:
        lessons = [slot("L1", 1, None, True)]
        self.assertEqual(order_problems(lessons, []), ["L1: a chapter quiz needs a chapter."])


def skilled(block_type: str, skill: str) -> tuple[str, Any]:
    if block_type == "quiz":
        return (
            "quiz",
            {
                "question": "Which keyword defines a function?",
                "options": streamfield([("item", "function"), ("item", "def")]),
                "correct_answer": "1",
                "explanation": rich_text(""),
                "skill": skill,
            },
        )
    return (
        "fill_blank_code",
        {
            "title": "Fill",
            "language": "python",
            "template": "print({{BLANK_1}})",
            "solutions": '{"1": "3"}',
            "skill": skill,
        },
    )


class LessonEditorRuleTests(ChapterCase):
    def setUp(self) -> None:
        super().setUp()
        self.first = self.chapter("First", 0)
        self.second = self.chapter("Second", 1)
        CourseSkill.objects.create(chapter=self.first, slug="one", name="One", sort_order=0)
        CourseSkill.objects.create(chapter=self.second, slug="two", name="Two", sort_order=0)
        other = CoursePage(
            title="Other",
            slug="other",
            course_code="C2",
            short_description="s",
            detailed_description="d",
            difficulty_level="beginner",
            estimated_duration=1,
            is_free=True,
            instructor=self.editor,
            skill_level=self.course.skill_level,
            live=True,
        )
        self.other_course = self.course.get_parent().add_child(instance=other)
        self.foreign = CourseChapter.objects.create(page=self.other_course, title="Foreign")

    def form(
        self,
        content: list[tuple[str, Any]],
        *,
        chapter: CourseChapter | None,
        number: int = 1,
        draft: bool = False,
        quiz: bool = False,
        chapter_id: int | None = None,
        instance: LessonPage | None = None,
    ) -> Any:
        form_class = LessonPage.get_edit_handler().get_form_class()
        picked = chapter_id if chapter_id is not None else (chapter.pk if chapter else "")
        data = nested_form_data(
            {
                "title": "Loops",
                "slug": f"loops-{number}",
                "lesson_number": str(number),
                "estimated_duration": "5 minutes",
                "chapter": str(picked),
                "intro": rich_text("<p>Intro</p>"),
                "lesson_objectives": streamfield([]),
                "lesson_prerequisites": rich_text(""),
                "content": streamfield(content),
                "resources": streamfield([]),
                **({"is_chapter_quiz": "on"} if quiz else {}),
            }
        )
        if instance is None:
            form = form_class(
                data, instance=LessonPage(), parent_page=self.course, for_user=self.editor
            )
        else:
            form = form_class(data, instance=instance, for_user=self.editor)
        if draft:
            form.defer_required_fields()
        return form

    def live_lesson(self, number: int, chapter: CourseChapter, *, live: bool = True) -> LessonPage:
        lesson: LessonPage = self.course.add_child(
            instance=LessonPage(
                title=f"Lesson {number}",
                slug=f"lesson-{number}",
                lesson_number=number,
                intro="<p>i</p>",
                chapter=chapter,
                live=live,
            )
        )
        return lesson

    def content_errors(self, form: Any) -> str:
        messages: list[str] = []
        for error in form.errors.as_data().get("content", []):
            messages.extend(str(m) for m in getattr(error, "non_block_errors", []))
        return " ".join(messages)

    def test_publishing_needs_a_skill_on_every_scored_card(self) -> None:
        content = [skilled("fill_blank_code", "one"), skilled("quiz", "")]
        form = self.form(content, chapter=self.first)
        self.assertFalse(form.is_valid())
        self.assertIn("Card 2 (quiz) has no skill.", self.content_errors(form))

    def test_publishing_refuses_a_skill_from_a_later_chapter(self) -> None:
        form = self.form([skilled("quiz", "two")], chapter=self.first)
        self.assertFalse(form.is_valid())
        self.assertIn("isn't a skill of this chapter or an earlier one", self.content_errors(form))

    def test_a_chapter_quiz_may_test_an_earlier_chapters_skill(self) -> None:
        form = self.form([skilled("quiz", "one")], chapter=self.second, quiz=True)
        self.assertTrue(form.is_valid(), form.errors)

    def test_a_lesson_without_a_chapter_needs_no_skills(self) -> None:
        form = self.form([skilled("quiz", "")], chapter=None)
        self.assertTrue(form.is_valid(), form.errors)

    def test_the_chapter_list_offers_only_this_courses_chapters(self) -> None:
        form = self.form([skilled("quiz", "one")], chapter=self.first)
        queryset = form.fields["chapter"].queryset
        self.assertIn(self.first, queryset)
        self.assertNotIn(self.foreign, queryset)

    def test_a_chapter_from_another_course_is_refused(self) -> None:
        form = self.form([skilled("quiz", "one")], chapter=None, chapter_id=self.foreign.pk)
        self.assertFalse(form.is_valid())
        self.assertIn("chapter", form.errors)

    def test_a_draft_skips_the_chapter_rules(self) -> None:
        self.live_lesson(1, self.first)
        self.live_lesson(2, self.second)
        form = self.form([skilled("quiz", "")], chapter=self.first, number=3, draft=True)
        self.assertTrue(form.is_valid(), form.errors)

    def test_draft_lessons_do_not_count_for_the_order_rule(self) -> None:
        self.live_lesson(1, self.first)
        self.live_lesson(2, self.second, live=False)
        form = self.form([skilled("quiz", "one")], chapter=self.first, number=3)
        self.assertTrue(form.is_valid(), form.errors)

    def test_publishing_refuses_a_split_chapter_against_live_lessons(self) -> None:
        self.live_lesson(1, self.first)
        self.live_lesson(2, self.second)
        form = self.form([skilled("quiz", "one")], chapter=self.first, number=3)
        self.assertFalse(form.is_valid())
        self.assertIn("one after another", " ".join(form.non_field_errors()))

    def test_reordering_chapters_is_refused_when_it_breaks_live_lessons(self) -> None:
        self.live_lesson(1, self.first)
        self.live_lesson(2, self.second)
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
                            "id": str(self.second.pk),
                            "title": "Second",
                            "description": "",
                            "skills": inline_formset([]),
                        },
                        {
                            "id": str(self.first.pk),
                            "title": "First",
                            "description": "",
                            "skills": inline_formset([]),
                        },
                    ],
                    initial=2,
                ),
            }
        )
        form = form_class(data, instance=self.course, for_user=self.editor)
        self.assertFalse(form.is_valid())
        errors = " ".join(form.non_field_errors())
        self.assertTrue("Lesson 1" in errors or "Lesson 2" in errors, errors)

    def test_card_numbers_count_every_block(self) -> None:
        text = ("text", rich_text("<p>Read.</p>"))
        form = self.form([text, text, skilled("quiz", "")], chapter=self.first)
        self.assertFalse(form.is_valid())
        self.assertIn("Card 3 (quiz) has no skill.", self.content_errors(form))

    def test_editing_a_live_lesson_with_valid_content_is_valid(self) -> None:
        lesson = self.live_lesson(1, self.first)
        form = self.form([skilled("quiz", "one")], chapter=self.first, instance=lesson)
        self.assertTrue(form.is_valid(), form.errors)

    def test_editing_a_lesson_into_a_split_chapter_is_refused(self) -> None:
        self.live_lesson(1, self.first)
        self.live_lesson(2, self.second)
        lesson = self.live_lesson(3, self.second)
        form = self.form([skilled("quiz", "one")], chapter=self.first, number=3, instance=lesson)
        self.assertFalse(form.is_valid())
        self.assertIn("one after another", " ".join(form.non_field_errors()))

    def test_an_old_problem_does_not_block_an_unrelated_lesson(self) -> None:
        self.live_lesson(1, self.first)
        self.live_lesson(2, self.second)
        broken = self.live_lesson(3, self.first)  # split chapter, made behind the form's back
        self.assertTrue(broken.live)
        form = self.form([skilled("quiz", "")], chapter=None, number=4)
        self.assertTrue(form.is_valid(), form.errors)

    def test_a_blank_chapter_title_is_an_error_not_a_crash(self) -> None:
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
                    [{"title": "", "description": "", "skills": inline_formset([])}]
                ),
            }
        )
        form = form_class(data, instance=self.course, for_user=self.editor)
        self.assertFalse(form.is_valid())


def stream(*blocks: dict[str, Any]) -> Any:
    """A lesson's content as the StreamValue the form and the importer both check."""
    return LessonPage._meta.get_field("content").stream_block.to_python(list(blocks))


def quiz_block(answer: Any = 1, skill: str = "") -> dict[str, Any]:
    return {
        "type": "quiz",
        "value": {
            "question": "Which keyword defines a function?",
            "options": ["function", "def"],
            "correct_answer": answer,
            "explanation": "",
            "skill": skill,
        },
    }


def heading_block() -> dict[str, Any]:
    return {"type": "heading", "value": "Intro"}


class ContentProblemsTests(ChapterCase):
    def test_content_problems_is_empty_for_a_good_lesson(self) -> None:
        self.assertEqual(content_problems(stream(quiz_block(1, "one")), {"one"}), [])

    def test_content_problems_reports_a_foreign_skill(self) -> None:
        self.assertEqual(
            content_problems(stream(quiz_block(1, "two")), {"one"}),
            ['Card 1 (quiz): "two" isn\'t a skill of this chapter or an earlier one.'],
        )

    def test_content_problems_reports_a_quiz_answer_out_of_range(self) -> None:
        self.assertEqual(
            content_problems(stream(quiz_block(5)), None),
            [
                "Quiz 1: the correct answer (5) isn't one of its options. "
                "Options count from 0, so it must be between 0 and 1."
            ],
        )

    def test_content_problems_reports_a_lesson_not_ending_in_a_quiz(self) -> None:
        self.assertEqual(
            content_problems(stream(quiz_block(1), heading_block()), None),
            [FINAL_QUIZ_ERROR],
        )

    def test_content_problems_skips_skills_when_allowed_is_none(self) -> None:
        self.assertEqual(content_problems(stream(quiz_block(1, "anything")), None), [])
