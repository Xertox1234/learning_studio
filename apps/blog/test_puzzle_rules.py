"""A puzzle the React app would refuse to show can't be published.

The rules are those of the parsers in frontend/src/components/puzzle/parse.ts.
"""

from __future__ import annotations

import json
from io import StringIO
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from django.urls import reverse
from wagtail.models import Page
from wagtail.test.utils.form_data import inline_formset, nested_form_data, rich_text, streamfield

from apps.blog.models import (
    CourseChapter,
    CoursePage,
    CourseSkill,
    ExercisePage,
    LessonPage,
    SkillLevel,
    StepBasedExercisePage,
    puzzle_problems,
)

User = get_user_model()

# Checked against parse.ts and the course importer too (parse.test.ts, test_files.py).
PUZZLE_EXAMPLES = Path(settings.BASE_DIR) / "frontend/src/components/puzzle/puzzle-examples.json"

PUZZLE_BLOCKS = ("fill_blank_code", "multiple_choice_code", "tap_build_code")


class PuzzleProblemsTests(SimpleTestCase):

    def assertShown(self, card_type: str, **fields: Any) -> None:
        self.assertEqual(puzzle_problems(card_type, fields), [])

    def assertRefused(self, message: str, card_type: str, **fields: Any) -> None:
        self.assertIn(message, " ".join(puzzle_problems(card_type, fields)))

    def test_the_examples_shared_with_the_app(self) -> None:
        for example in json.loads(PUZZLE_EXAMPLES.read_text(encoding="utf-8")):
            with self.subTest(example["name"]):
                problems = puzzle_problems(example["card_type"], example["fields"])
                self.assertEqual(problems == [], example["shown"], problems)

    def test_every_leftover_placeholder_is_named(self) -> None:
        self.assertEqual(
            puzzle_problems(
                "fill_blank_code",
                {
                    "template": "{{BLANK_1}} {{x}}\n{{SLOT_1}} {{x}} {{BLANK_2\r\n",
                    "solutions": {"1": "a"},
                },
            ),
            [
                "{{x}} in the template is not one of its BLANK placeholders.",
                "{{SLOT_1}} in the template is not one of its BLANK placeholders.",
                "{{BLANK_2 in the template is not one of its BLANK placeholders.",
            ],
        )

    def test_pieces_that_look_the_same_are_named(self) -> None:
        self.assertEqual(
            puzzle_problems(
                "tap_build_code",
                {
                    "template": "{{SLOT_1}}",
                    "solutions": '{"1": ["i", " in ", "x"]}',
                    "distractors": '["in", "x\ufeff"]',
                },
            ),
            [
                'The pieces " in " and "in" look the same to the learner.',
                'The pieces "x" and "x\ufeff" look the same to the learner.',
            ],
        )

    def test_a_blank_with_an_answer(self) -> None:
        template = "{{BLANK_1}} = 1\nprint({{BLANK_1}}, {{BLANK_2}})"
        self.assertShown("fill_blank_code", template=template, solutions={"1": "x", "2": 0})
        # Blocks hold the same thing as text; an answer with no blank is ignored.
        self.assertShown(
            "fill_blank_code", template=template, solutions='{"1": "x", "2": "y", "3": "z"}'
        )

    def test_a_placeholder_without_an_answer_is_named(self) -> None:
        answers: list[dict[str, Any]] = [{}, {"2": ""}, {"2": "  "}, {"2": None}, {"2": []}]
        for answer in answers:
            with self.subTest(answer=answer):
                problems = puzzle_problems(
                    "fill_blank_code",
                    {"template": "{{BLANK_1}} {{BLANK_2}}", "solutions": {"1": "a", **answer}},
                )
                self.assertEqual(problems, ["BLANK_2 has no answer in solutions."])
        self.assertRefused(
            "CHOICE_1 has no answer",
            "multiple_choice_code",
            template="{{CHOICE_1}}",
            choices={"1": ["a"]},
            solutions={},
        )
        self.assertRefused(
            "SLOT_1 has no answer",
            "tap_build_code",
            template="{{SLOT_1}}",
            solutions={"1": []},
        )

    def test_a_number_is_looked_up_as_it_is_written(self) -> None:
        self.assertRefused(
            'BLANK_01 has no answer in solutions. Its key must be "01", '
            'exactly as in the template, not "1".',
            "fill_blank_code",
            template="{{BLANK_01}}",
            solutions={"1": "a"},
        )
        self.assertRefused(
            'BLANK_1 has no answer in solutions. Its key must be "1"',
            "fill_blank_code",
            template="{{BLANK_1}}",
            solutions={"01": "a"},
        )
        self.assertShown("fill_blank_code", template="{{BLANK_01}}", solutions={"01": "a"})

    def test_solutions_must_be_an_object(self) -> None:
        for solutions in (["a"], "a", '["a"]', "{broken", "", 5, None):
            with self.subTest(solutions=solutions):
                self.assertRefused(
                    "Solutions must be a JSON object",
                    "fill_blank_code",
                    template="{{BLANK_1}}",
                    solutions=solutions,
                )

    def test_a_template_needs_a_placeholder_of_its_own_kind(self) -> None:
        self.assertRefused(
            "The template has no {{CHOICE_1}} style placeholder.",
            "multiple_choice_code",
            template="{{BLANK_1}}",
            choices={"1": ["a"]},
            solutions={"1": "a"},
        )

    def test_a_choice_answer_must_be_one_of_its_choices(self) -> None:
        template = "{{CHOICE_1}}"
        self.assertShown(
            "multiple_choice_code",
            template=template,
            choices='{"1": [1, "b"]}',
            solutions='{"1": "1"}',
        )
        # Compared exactly, spaces included; a gap with no choices has none to match.
        for choices in ({"1": ["b", "a "]}, {"01": ["a"]}, {}):
            with self.subTest(choices=choices):
                self.assertRefused(
                    "CHOICE_1's answer is not one of its choices.",
                    "multiple_choice_code",
                    template=template,
                    choices=choices,
                    solutions={"1": "a"},
                )
        self.assertRefused(
            "Choices must be a JSON object",
            "multiple_choice_code",
            template=template,
            choices="[",
            solutions={"1": "a"},
        )

    def test_no_empty_pieces(self) -> None:
        slot = {"template": "for {{SLOT_1}}:", "solutions": '{"1": ["i", " in ", "x"]}'}
        self.assertShown("tap_build_code", **slot, distractors='[" of "]')
        self.assertShown("tap_build_code", **slot, distractors="")
        self.assertRefused(
            "Distractors has an empty piece", "tap_build_code", **slot, distractors='[" "]'
        )
        self.assertRefused(
            "SLOT_1 has an empty piece",
            "tap_build_code",
            template="{{SLOT_1}}",
            solutions={"1": ["i", " "]},
        )
        self.assertRefused(
            "CHOICE_1 has an empty option",
            "multiple_choice_code",
            template="{{CHOICE_1}}",
            choices={"1": ["a", ""]},
            solutions={"1": "a"},
        )


class PuzzleRulesOnPagesTests(TestCase):
    """The rules where an editor meets them: saving a page and the admin's forms."""

    def setUp(self) -> None:
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        self.editor = User.objects.create_superuser(username="editor", email="editor@example.com")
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
                skill_level=SkillLevel.objects.create(name="B", slug="beginner-puzzle", order=1),
                live=True,
            )
        )
        self.client.force_login(self.editor)

    def exercise(self, **fields: Any) -> ExercisePage:
        values = {
            "title": "Blanks",
            "slug": "blanks",
            "description": "d",
            "exercise_type": "fill_blank",
            **fields,
        }
        page: ExercisePage = self.course.add_child(instance=ExercisePage(**values))
        return page

    def test_an_exercise_with_a_missing_answer_does_not_save(self) -> None:
        with self.assertRaisesMessage(ValidationError, "BLANK_01 has no answer"):
            self.exercise(template_code="{{BLANK_01}}", solutions={"1": "a"})
        with self.assertRaisesMessage(ValidationError, "Solutions must be a JSON object"):
            self.exercise(template_code="{{BLANK_1}}", solutions=["a"])
        self.assertFalse(ExercisePage.objects.exists())

        page = self.exercise(template_code="{{BLANK_1}}", solutions={"1": "a"})
        page.solutions = {}
        with self.assertRaisesMessage(ValidationError, "BLANK_1 has no answer"):
            page.save_revision()

    def test_other_exercise_types_are_not_puzzles(self) -> None:
        self.exercise(exercise_type="project", template_code="{{BLANK_1}}")

    def post(self, model: str, fields: dict[str, Any], action: str) -> Any:
        data = nested_form_data({**fields, "comments": inline_formset([])})
        data[action] = action
        url = reverse("wagtailadmin_pages:add", args=("blog", model, self.course.id))
        return self.client.post(url, data)

    def post_exercise(self, action: str, **fields: str) -> Any:
        return self.post(
            "exercisepage",
            {
                "title": "Blanks",
                "slug": "blanks",
                "sequence_number": "0",
                "exercise_type": "fill_blank",
                "difficulty": "easy",
                "points": "10",
                "programming_language": "python",
                "layout_type": "standard",
                "code_editor_height": "400px",
                "description": rich_text("<p>d</p>"),
                "template_code": "{{BLANK_1}}",
                "solutions": "{}",
                "alternative_solutions": "{}",
                "progressive_hints": "[]",
                "question_data": "null",
                "exercise_content": streamfield([]),
                "test_cases": streamfield([]),
                "hints": streamfield([]),
                **fields,
            },
            action,
        )

    def test_the_exercise_editor_shows_the_problem(self) -> None:
        response = self.post_exercise("action-publish")
        self.assertContains(response, "BLANK_1 has no answer in solutions.")
        self.assertFalse(ExercisePage.objects.exists())

    def test_a_draft_exercise_is_checked_too(self) -> None:
        # Unlike a lesson or a step: the page's own clean() runs for a draft as well.
        response = self.post_exercise("action-save-draft")
        self.assertContains(response, "BLANK_1 has no answer in solutions.")
        self.assertFalse(ExercisePage.objects.exists())

    def test_publishing_a_good_exercise(self) -> None:
        response = self.post_exercise("action-publish", solutions='{"1": "a"}')
        self.assertEqual(response.status_code, 302)
        self.assertTrue(ExercisePage.objects.get().live)

    def test_only_a_draft_may_leave_the_template_empty(self) -> None:
        response = self.post_exercise("action-publish", template_code="")
        self.assertContains(response, "A fill-in-the-blank exercise needs a template")
        self.assertFalse(ExercisePage.objects.exists())
        response = self.post_exercise("action-save-draft", template_code="")
        self.assertEqual(response.status_code, 302)
        self.assertFalse(ExercisePage.objects.get().live)

    def post_steps(self, action: str, **step: str) -> Any:
        value = {
            "step_number": "1",
            "title": "First",
            "description": rich_text("<p>d</p>"),
            "exercise_type": "fill_blank",
            "template": "{{BLANK_01}}",
            "solutions": '{"1": "a"}',
            "alternative_solutions": "",
            "points": "10",
            "success_message": "Yes",
            "hint": "",
            "progressive_hints": "",
            **step,
        }
        return self.post(
            "stepbasedexercisepage",
            {
                "title": "Steps",
                "slug": "steps",
                "sequence_number": "0",
                "total_points": "10",
                "difficulty": "easy",
                "estimated_time": "5",
                "exercise_steps": streamfield([("exercise_step", value)]),
                "general_hints": streamfield([]),
                "completion_message": rich_text("<p>Done</p>"),
            },
            action,
        )

    def test_publishing_a_step_with_a_missing_answer(self) -> None:
        response = self.post_steps("action-publish")
        self.assertContains(response, "Step 1 (First): BLANK_01 has no answer in solutions.")
        self.assertFalse(StepBasedExercisePage.objects.exists())

    def test_publishing_good_steps(self) -> None:
        response = self.post_steps("action-publish", solutions='{"01": "a"}')
        self.assertEqual(response.status_code, 302)
        self.assertTrue(StepBasedExercisePage.objects.get().live)

    def test_a_quiz_step_is_not_a_puzzle(self) -> None:
        response = self.post_steps(
            "action-publish", exercise_type="quiz", template="", solutions='{"questions": []}'
        )
        self.assertEqual(response.status_code, 302)

    def test_a_draft_step_may_wait(self) -> None:
        response = self.post_steps("action-save-draft")
        self.assertEqual(response.status_code, 302)
        self.assertFalse(StepBasedExercisePage.objects.get().live)

    def post_lesson(self, action: str, *puzzles: tuple[str, dict[str, str]]) -> Any:
        common = {"title": "", "language": "python", "expected_output": "", "skill": ""}
        quiz = {
            "question": "Which?",
            "options": streamfield([("item", "a"), ("item", "b")]),
            "correct_answer": "1",
            "explanation": rich_text(""),
            "skill": "",
        }
        return self.post(
            "lessonpage",
            {
                "title": "Loops",
                "slug": "loops",
                "lesson_number": "1",
                "estimated_duration": "5 minutes",
                "intro": rich_text("<p>Intro</p>"),
                "lesson_objectives": streamfield([]),
                "lesson_prerequisites": rich_text(""),
                "content": streamfield(
                    [*((name, {**common, **value}) for name, value in puzzles), ("quiz", quiz)]
                ),
                "resources": streamfield([]),
            },
            action,
        )

    BAD_PUZZLES = (
        ("fill_blank_code", {"template": "{{BLANK_01}}", "solutions": '{"1": "a"}'}),
        (
            "multiple_choice_code",
            {"template": "{{CHOICE_1}}", "choices": '{"1": ["a", "b"]}', "solutions": '{"1": "c"}'},
        ),
        ("tap_build_code", {"template": "{{SLOT_1}}", "solutions": '["a"]'}),
    )

    def test_publishing_a_lesson_with_bad_puzzles(self) -> None:
        response = self.post_lesson("action-publish", *self.BAD_PUZZLES)
        self.assertContains(response, "Card 1 (fill_blank_code): BLANK_01 has no answer")
        self.assertContains(
            response,
            "Card 2 (multiple_choice_code): CHOICE_1&#x27;s answer is not one of its choices.",
        )
        self.assertContains(response, "Card 3 (tap_build_code): Solutions must be a JSON object")
        self.assertFalse(LessonPage.objects.exists())

    def test_a_draft_lesson_may_wait(self) -> None:
        response = self.post_lesson("action-save-draft", *self.BAD_PUZZLES)
        self.assertEqual(response.status_code, 302)

    def test_publishing_a_lesson_with_good_puzzles(self) -> None:
        response = self.post_lesson(
            "action-publish",
            ("fill_blank_code", {"template": "{{BLANK_1}}", "solutions": '{"1": "a"}'}),
            (
                "multiple_choice_code",
                {"template": "{{CHOICE_1}}", "choices": '{"1": ["a"]}', "solutions": '{"1": "a"}'},
            ),
            ("tap_build_code", {"template": "{{SLOT_1}}", "solutions": '{"1": ["a"]}'}),
        )
        self.assertEqual(response.status_code, 302)
        self.assertTrue(LessonPage.objects.get().live)

    GOOD_PUZZLE = ("fill_blank_code", {"template": "{{BLANK_1}}", "solutions": '{"1": "a"}'})

    def bulk_publish(self, *pages: Page, include_descendants: bool = False) -> Any:
        """Choose the pages in the explorer and publish them together."""
        listing = reverse("wagtailadmin_explore", args=(self.course.pk,))
        query = urlencode({"next": listing, "id": [page.pk for page in pages]}, doseq=True)
        url = reverse("wagtail_bulk_action", args=("wagtailcore", "page", "publish"))
        data = {"include_descendants": "on"} if include_descendants else {}
        response = self.client.post(f"{url}?{query}", data, follow=True)
        self.assertRedirects(response, listing)
        return response

    def assertLive(self, page: Page, live: bool) -> None:
        self.assertEqual(Page.objects.get(pk=page.pk).live, live)

    def test_bulk_publish_refuses_a_broken_lesson(self) -> None:
        self.post_lesson("action-save-draft", *self.BAD_PUZZLES)
        lesson = LessonPage.objects.get()
        response = self.bulk_publish(lesson)
        self.assertLive(lesson, False)
        self.assertContains(response, "Nothing was published")
        self.assertContains(
            response, "Loops: Card 1 (fill_blank_code): BLANK_01 has no answer in solutions."
        )
        self.assertContains(
            response, "Card 3 (tap_build_code): Solutions must be a JSON object keyed by SLOT"
        )

    def test_bulk_publish_refuses_a_broken_step(self) -> None:
        self.post_steps("action-save-draft")
        steps = StepBasedExercisePage.objects.get()
        response = self.bulk_publish(steps)
        self.assertLive(steps, False)
        self.assertContains(response, "Steps: Step 1 (First): BLANK_01 has no answer in solutions.")

    def test_bulk_publish_refuses_a_blanks_exercise_without_a_template(self) -> None:
        self.post_exercise("action-save-draft", template_code="")
        exercise = ExercisePage.objects.get()
        response = self.bulk_publish(exercise)
        self.assertLive(exercise, False)
        self.assertContains(response, "Blanks: The template has no {{BLANK_1}} style placeholder.")

    def test_bulk_publish_refuses_a_broken_draft_descendant(self) -> None:
        self.post_lesson("action-save-draft", *self.BAD_PUZZLES)
        self.post_steps("action-save-draft", solutions='{"01": "a"}')
        lesson, steps = LessonPage.objects.get(), StepBasedExercisePage.objects.get()
        response = self.bulk_publish(self.course, include_descendants=True)
        self.assertContains(response, "Loops: Card 1 (fill_blank_code): BLANK_01 has no answer")
        # One broken page stops the whole batch.
        self.assertLive(lesson, False)
        self.assertLive(steps, False)

        # Without its descendants the course has nothing broken to publish.
        response = self.bulk_publish(self.course)
        self.assertContains(response, "1 page has been published")
        self.assertLive(lesson, False)

    def test_bulk_publish_checks_the_revision_it_publishes(self) -> None:
        self.post_lesson("action-publish", self.GOOD_PUZZLE)
        lesson = LessonPage.objects.get()
        name, value = self.BAD_PUZZLES[0]
        lesson.content[0].value.update(value)
        self.assertEqual(lesson.content[0].block_type, name)
        lesson.save_revision()
        response = self.bulk_publish(lesson)
        self.assertContains(response, "Loops: Card 1 (fill_blank_code): BLANK_01 has no answer")
        self.assertEqual(
            LessonPage.objects.get().content[0].value["template"], self.GOOD_PUZZLE[1]["template"]
        )

    def test_bulk_publish_still_publishes_sound_pages(self) -> None:
        self.post_lesson("action-save-draft", self.GOOD_PUZZLE)
        self.post_steps("action-save-draft", solutions='{"01": "a"}')
        self.post_exercise("action-save-draft", solutions='{"1": "a"}')
        lesson, steps = LessonPage.objects.get(), StepBasedExercisePage.objects.get()
        exercise = ExercisePage.objects.get()
        response = self.bulk_publish(lesson, steps)
        self.assertContains(response, "2 pages have been published")
        self.assertLive(lesson, True)
        self.assertLive(steps, True)

        self.bulk_publish(self.course, include_descendants=True)
        self.assertLive(exercise, True)

    def draft_lesson(self, title: str, number: int, *skills: str, **fields: Any) -> LessonPage:
        quizzes = [
            {
                "type": "quiz",
                "value": {
                    "question": "Which?",
                    "options": ["a", "b"],
                    "correct_answer": 1,
                    "explanation": "",
                    "skill": skill,
                },
            }
            for skill in skills or ("",)
        ]
        values = {
            "title": title,
            "slug": title.lower(),
            "lesson_number": number,
            "estimated_duration": "5 minutes",
            "intro": "<p>Intro</p>",
            "content": LessonPage._meta.get_field("content").stream_block.to_python(quizzes),
            "live": False,
            **fields,
        }
        lesson: LessonPage = self.course.add_child(instance=LessonPage(**values))
        lesson.save_revision()
        return lesson

    def chapters(self) -> list[CourseChapter]:
        rows = []
        for order, title in enumerate(("One", "Two")):
            chapter = CourseChapter.objects.create(page=self.course, title=title, sort_order=order)
            CourseSkill.objects.create(chapter=chapter, slug=title.lower(), name=title)
            rows.append(chapter)
        return rows

    def test_bulk_publish_applies_the_lesson_editors_rules(self) -> None:
        one, two = self.chapters()
        headless = self.draft_lesson("Headless", 1, content=[("heading", "Hi")])
        early = self.draft_lesson("Early", 2, "two", chapter=one)
        response = self.bulk_publish(headless, early)
        self.assertContains(response, "Headless: A lesson must end with a quiz.")
        self.assertContains(response, "Early: Card 1 (quiz): &quot;two&quot; isn&#x27;t a skill")
        self.assertNotContains(response, "puzzle")
        self.assertLive(headless, False)
        self.assertLive(early, False)

    def test_bulk_publish_checks_the_order_of_lessons_published_together(self) -> None:
        one, two = self.chapters()
        first = self.draft_lesson("First", 1, "one", chapter=one)
        second = self.draft_lesson("Second", 2, "two", chapter=two)
        third = self.draft_lesson("Third", 3, "one", chapter=one)
        problem = "Third: lessons of a chapter must be numbered one after another."
        # Each one alone would do.
        self.assertContains(self.bulk_publish(first, second, third), problem)
        self.assertLive(first, False)
        self.assertContains(self.bulk_publish(first, second), "2 pages have been published")
        self.assertContains(self.bulk_publish(third), problem)
        self.assertContains(self.bulk_publish(self.course, include_descendants=True), problem)

        # Renumbered, the two change places only if both are published.
        second.lesson_number, third.lesson_number = 3, 2
        second.save_revision()
        third.save_revision()
        self.assertContains(self.bulk_publish(third, second), "2 pages have been published")

    def test_bulk_publish_goes_by_the_chapter_order_it_publishes(self) -> None:
        one, two = self.chapters()
        first = self.draft_lesson("First", 1, "two", chapter=two)
        second = self.draft_lesson("Second", 2, "one", chapter=one)
        self.assertContains(self.bulk_publish(first, second), "its chapter comes earlier")

        course = CoursePage.objects.get(pk=self.course.pk)
        swapped = list(course.chapters.all())
        swapped[0].sort_order, swapped[1].sort_order = 1, 0
        course.chapters = swapped
        course.save_revision()
        response = self.bulk_publish(course, include_descendants=True)
        self.assertContains(response, "2 child pages have been published")
        self.assertLive(first, True)

    def test_an_old_order_problem_does_not_block_another_lesson(self) -> None:
        one, two = self.chapters()
        for number, chapter in enumerate((one, two, one), start=1):
            self.draft_lesson(f"L{number}", number, chapter=chapter, live=True)
        extra = self.draft_lesson("Extra", 4)
        self.assertContains(self.bulk_publish(extra), "1 page has been published")

    def test_bulk_publish_names_a_field_that_was_left_empty(self) -> None:
        lesson = self.draft_lesson("Loops", 1)
        lesson.intro = ""
        # As the editor does for a draft.
        lesson.save_revision(clean=False)
        response = self.bulk_publish(lesson)
        self.assertContains(response, "Loops: Intro: This field cannot be blank.")
        self.assertLive(lesson, False)

    def test_bulk_publish_refuses_a_course_without_a_code(self) -> None:
        course = self.course.get_parent().add_child(
            instance=CoursePage(title="New", slug="new", live=False)
        )
        self.assertContains(self.bulk_publish(course), "New: Course code: This field cannot")
        self.assertLive(course, False)


class SeededExercisesStillSaveTests(TestCase):
    """Every exercise the seed commands write passes the rules."""

    def test_seeded_pages(self) -> None:
        User.objects.create_superuser("admin", "admin@example.com", "x-unused-pass-0")
        call_command("create_wagtail_site", stdout=StringIO())
        for command in (
            "create_sample_wagtail_content",
            "create_interactive_python_course",
            "create_sample_exercises",
            "create_step_based_exercise",
        ):
            call_command(command, stdout=StringIO())

        exercises = list(ExercisePage.objects.all())
        self.assertTrue(any(page.exercise_type == "fill_blank" for page in exercises))
        for page in exercises:
            with self.subTest(page=page.slug):
                page.save()
                page.save_revision()

        checked = 0
        for steps in StepBasedExercisePage.objects.all():
            for block in steps.exercise_steps:
                if block.value["exercise_type"] == "fill_blank":
                    checked += 1
                    with self.subTest(page=steps.slug, step=block.value["title"]):
                        self.assertEqual(puzzle_problems("fill_blank_code", block.value), [])
        for lesson in LessonPage.objects.all():
            for block in lesson.content:
                if block.block_type in PUZZLE_BLOCKS:
                    checked += 1
                    with self.subTest(page=lesson.slug, card=block.value["title"]):
                        self.assertEqual(puzzle_problems(block.block_type, block.value), [])
        self.assertGreater(checked, 10)
