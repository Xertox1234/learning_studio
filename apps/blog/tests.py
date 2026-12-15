"""Blog page tests: the lesson editor's publish rule (every lesson ends with a
quiz) and the code playground page's template."""

from __future__ import annotations

import json
from io import StringIO
from typing import Any

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.template import TemplateDoesNotExist
from django.template.loader import get_template
from django.test import TestCase
from django.urls import reverse
from wagtail.models import Page, Site, get_page_models
from wagtail.test.utils.form_data import inline_formset, nested_form_data, rich_text, streamfield

from apps.blog.models import (
    CodePlaygroundPage,
    CoursePage,
    ExercisePage,
    LearningIndexPage,
    LessonPage,
    ServedByReact,
    SkillLevel,
    StepBasedExercisePage,
    TutorialPage,
)

User = get_user_model()

QUIZ = (
    "quiz",
    {
        "question": "Which keyword defines a function?",
        "options": streamfield([("item", "function"), ("item", "def")]),
        "correct_answer": "1",
        "explanation": rich_text(""),
    },
)
TEXT = ("text", rich_text("<p>Read this.</p>"))
FINAL_QUIZ_ERROR = "A lesson must end with a quiz."
BAD_ANSWER_ERROR = "isn't one of its options"


def quiz(correct_answer: str) -> tuple[str, Any]:
    return ("quiz", {**QUIZ[1], "correct_answer": correct_answer})


class FinalQuizRuleTests(TestCase):

    def setUp(self) -> None:
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        self.editor = User.objects.create_superuser(
            username="editor", email="editor@example.com", password="testpass123"
        )
        skill = SkillLevel.objects.create(name="Beginner", slug="beginner-final-quiz", order=1)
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
                skill_level=skill,
                live=True,
            )
        )

    def form(self, content: list[tuple[str, Any]], *, draft: bool) -> Any:
        form_class = LessonPage.get_edit_handler().get_form_class()
        data = nested_form_data(
            {
                "title": "Loops",
                "slug": "loops",
                "lesson_number": "1",
                "estimated_duration": "5 minutes",
                "intro": rich_text("<p>Intro</p>"),
                "lesson_objectives": streamfield([]),
                "lesson_prerequisites": rich_text(""),
                "content": streamfield(content),
                "resources": streamfield([]),
            }
        )
        form = form_class(
            data, instance=LessonPage(), parent_page=self.course, for_user=self.editor
        )
        if draft:
            form.defer_required_fields()
        return form

    def content_errors(self, form: Any) -> str:
        # A StreamField reports its own errors as a StreamBlockValidationError.
        messages: list[str] = []
        for error in form.errors.as_data().get("content", []):
            messages.extend(str(message) for message in getattr(error, "non_block_errors", []))
        return " ".join(messages)

    def test_publishing_a_lesson_that_ends_with_a_quiz(self) -> None:
        form = self.form([TEXT, QUIZ], draft=False)
        self.assertTrue(form.is_valid(), form.errors)

    def test_publishing_a_lesson_that_does_not_end_with_a_quiz(self) -> None:
        for content in ([TEXT], [QUIZ, TEXT]):
            with self.subTest(blocks=[name for name, _ in content]):
                form = self.form(content, draft=False)
                self.assertFalse(form.is_valid())
                self.assertIn(FINAL_QUIZ_ERROR, self.content_errors(form))
        # Wagtail already refuses to publish a lesson with no content at all.
        self.assertFalse(self.form([], draft=False).is_valid())

    # The step player lets a learner past a quiz it can't show, so a quiz no
    # option answers would not be a gate.
    def test_publishing_a_quiz_whose_answer_is_not_an_option(self) -> None:
        for content in ([TEXT, quiz("2")], [quiz("-1"), TEXT, QUIZ]):
            with self.subTest(
                answers=[
                    value.get("correct_answer") for _, value in content if isinstance(value, dict)
                ]
            ):
                form = self.form(content, draft=False)
                self.assertFalse(form.is_valid())
                self.assertIn(BAD_ANSWER_ERROR, self.content_errors(form))

    def test_a_draft_may_leave_the_quiz_for_later(self) -> None:
        form = self.form([TEXT], draft=True)
        self.assertTrue(form.is_valid(), form.errors)


class FinalQuizRuleInAdminTests(TestCase):
    """The rule as an author meets it: the admin's Publish and Save draft buttons."""

    def setUp(self) -> None:
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        editor = User.objects.create_superuser(
            username="editor", email="editor@example.com", password="testpass123"
        )
        skill = SkillLevel.objects.create(name="Beginner", slug="beginner-admin-quiz", order=1)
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
                instructor=editor,
                skill_level=skill,
                live=True,
            )
        )
        self.client.force_login(editor)

    def add(self, content: list[tuple[str, Any]], action: str) -> Any:
        data = nested_form_data(
            {
                "title": "Loops",
                "slug": "loops",
                "lesson_number": "1",
                "estimated_duration": "5 minutes",
                "intro": rich_text("<p>Intro</p>"),
                "lesson_objectives": streamfield([]),
                "lesson_prerequisites": rich_text(""),
                "content": streamfield(content),
                "resources": streamfield([]),
                "comments": inline_formset([]),
            }
        )
        data[action] = action
        url = reverse("wagtailadmin_pages:add", args=("blog", "lessonpage", self.course.id))
        return self.client.post(url, data)

    def test_publish_is_refused_with_the_message(self) -> None:
        response = self.add([TEXT], "action-publish")
        self.assertEqual(response.status_code, 200)  # the form again, not a redirect
        self.assertContains(response, FINAL_QUIZ_ERROR)
        self.assertFalse(LessonPage.objects.filter(slug="loops").exists())

    def test_saving_a_draft_without_the_quiz_works(self) -> None:
        response = self.add([TEXT], "action-save-draft")
        self.assertEqual(response.status_code, 302)
        self.assertFalse(LessonPage.objects.get(slug="loops").live)

    def test_publishing_with_a_final_quiz_works(self) -> None:
        response = self.add([TEXT, QUIZ], "action-publish")
        self.assertEqual(response.status_code, 302)
        self.assertTrue(LessonPage.objects.get(slug="loops").live)


class CodePlaygroundPageTemplateTests(TestCase):
    """The Wagtail playground page's own template, served at the page's address."""

    def test_page_renders_and_links_to_the_playground(self) -> None:
        # Not at the slug "playground": /playground/ is a Django URL that
        # answers before Wagtail and renders a different template.
        home = Site.objects.get(is_default_site=True).root_page
        home.add_child(instance=CodePlaygroundPage(title="Code lab", slug="code-lab"))

        response = self.client.get("/code-lab/")

        self.assertEqual(response.status_code, 200)
        self.assertTemplateUsed(response, "blog/code_playground_page.html")
        html = response.content.decode()
        self.assertIn('href="/playground/"', html)
        # The page once loaded a React bundle by a file name that changes
        # with every build.
        self.assertNotIn("react/assets/", html)


class SeedCommandsNeedASuperuserTests(TestCase):
    """The seed commands never create a superuser: its password would be in the source."""

    def test_commands_stop_without_a_superuser(self) -> None:
        for name in (
            "create_sample_wagtail_content",
            "create_step_based_exercise",
            "create_interactive_python_course",
        ):
            with self.subTest(command=name):
                with self.assertRaisesMessage(CommandError, "No superuser exists"):
                    call_command(name, stdout=StringIO())
                self.assertFalse(User.objects.exists())


class InteractiveCourseNeedsAHomePageTests(TestCase):
    """create_interactive_python_course puts the course under the home page."""

    def test_command_stops_without_a_home_page(self) -> None:
        User.objects.create_superuser("admin", "admin@example.com", "x-unused-pass-0")
        Site.objects.all().delete()
        Page.objects.filter(depth__gte=2).delete()

        with self.assertRaisesMessage(CommandError, "No home page exists"):
            call_command("create_interactive_python_course", stdout=StringIO())
        self.assertFalse(CoursePage.objects.exists())
        self.assertFalse(SkillLevel.objects.filter(slug="beginner").exists())


class InteractiveCourseExerciseDataTests(TestCase):
    """The course create_interactive_python_course writes accepts only valid
    Python and shows expected output with real line breaks."""

    def setUp(self) -> None:
        User.objects.create_superuser("admin", "admin@example.com", "x-unused-pass-0")
        call_command("create_interactive_python_course", stdout=StringIO())
        self.blocks: dict[str, dict[str, Any]] = {}
        for lesson in LessonPage.objects.all():
            for block in lesson.content:
                if block.block_type in (
                    "runnable_code_example",
                    "fill_blank_code",
                    "multiple_choice_code",
                ):
                    self.blocks[block.value["title"]] = dict(block.value)

    def test_only_python_answers_are_accepted(self) -> None:
        age = json.loads(self.blocks["Complete the Age Checker"]["alternative_solutions"])
        self.assertNotIn("elseif", age["2"])
        shopping = json.loads(self.blocks["Shopping Calculator"]["alternative_solutions"])
        self.assertNotIn("×", shopping["2"])

    def test_a_choice_gap_offers_exactly_one_valid_answer(self) -> None:
        # The grader takes one answer per gap, and the explanation says either
        # quote style works, so only one quoted name may be offered.
        info = self.blocks["Personal Info Function"]
        choices = json.loads(info["choices"])["2"]
        self.assertEqual(json.loads(info["solutions"])["2"], '"Alice"')
        self.assertNotIn("'Alice'", choices)
        self.assertEqual(
            sum(1 for choice in choices if "Alice" in choice and choice[0] in "\"'"), 1
        )

    def test_expected_output_matches_the_code(self) -> None:
        self.assertTrue(
            self.blocks["String Magic"]["mock_output"].endswith("Length of full name: 17")
        )

    def test_expected_output_has_real_line_breaks(self) -> None:
        for title, first_line in (
            ("Personal Assistant - Demo", "Hello Alex! I'm your Python assistant."),
            ("Your Complete Mini-Program!", "Good morning, Python Learner!"),
        ):
            with self.subTest(title=title):
                output = self.blocks[title]["mock_output"]
                self.assertNotIn("\\n", output)
                self.assertEqual(output.split("\n")[0], first_line)
                self.assertIn("\n\n", output)


class PagesReactShowsTests(TestCase):
    """Wagtail's own addresses for the pages that only the React app draws.

    These page types never had a Django template, so /learn/ and every course
    and lesson under it answered 500 (TemplateDoesNotExist).
    """

    def setUp(self) -> None:
        home = Site.objects.get(is_default_site=True).root_page
        teacher = User.objects.create_superuser(
            username="teacher", email="teacher@example.com", password="testpass123"
        )
        skill = SkillLevel.objects.create(name="Beginner", slug="beginner-react-pages", order=1)
        self.index = home.add_child(instance=LearningIndexPage(title="Learn", slug="learn"))
        self.course = self.index.add_child(
            instance=CoursePage(
                title="Course",
                slug="first-steps",
                course_code="C1",
                short_description="s",
                detailed_description="d",
                difficulty_level="beginner",
                estimated_duration=1,
                is_free=True,
                instructor=teacher,
                skill_level=skill,
            )
        )
        self.lesson = self.course.add_child(
            instance=LessonPage(title="Lesson", slug="hello", lesson_number=1, intro="i")
        )

    def assert_sent_to(self, address: str, react_address: str) -> None:
        response = self.client.get(address)
        self.assertRedirects(
            response, react_address, status_code=302, fetch_redirect_response=False
        )

    def test_learning_index_goes_to_the_course_list(self) -> None:
        self.assert_sent_to("/learn/", "/courses")

    def test_course_goes_to_its_react_page(self) -> None:
        self.assert_sent_to("/learn/first-steps/", "/courses/first-steps")

    def test_lesson_goes_to_its_react_page(self) -> None:
        self.assert_sent_to("/learn/first-steps/hello/", "/courses/first-steps/lessons/hello")

    def test_exercises_go_to_their_react_pages(self) -> None:
        self.course.add_child(
            instance=ExercisePage(
                title="Exercise",
                slug="print-it",
                exercise_type="coding",
                description="d",
                starter_code="print()",
            )
        )
        self.course.add_child(instance=StepBasedExercisePage(title="Steps", slug="three-steps"))

        self.assert_sent_to("/learn/first-steps/print-it/", "/exercises/print-it")
        self.assert_sent_to("/learn/first-steps/three-steps/", "/step-exercises/three-steps")

    def test_a_draft_stays_hidden(self) -> None:
        self.lesson.unpublish()

        response = self.client.get("/learn/first-steps/hello/")

        self.assertEqual(response.status_code, 404)

    def test_a_type_react_has_no_page_for_answers_404(self) -> None:
        home = Site.objects.get(is_default_site=True).root_page
        home.add_child(
            instance=TutorialPage(
                title="Tutorial", slug="a-tutorial", intro="i", estimated_time="5 min"
            )
        )

        response = self.client.get("/a-tutorial/")

        self.assertEqual(response.status_code, 404)

    def test_preview_says_there_is_none(self) -> None:
        response = self.lesson.make_preview_request()

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "no preview")

    def test_every_page_type_has_a_template_or_a_react_address(self) -> None:
        # A new page type without either one fails here, not in production.
        for model in get_page_models():
            if issubclass(model, ServedByReact):
                continue
            with self.subTest(model=model.__name__):
                try:
                    get_template(model.template)
                except TemplateDoesNotExist:
                    self.fail(f"{model.__name__} has no template and is not ServedByReact")
