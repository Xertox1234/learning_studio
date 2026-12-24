"""Rerunning the course and exercise seed commands, and what `--delete` may delete."""

from __future__ import annotations

from io import StringIO
from typing import Any
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase
from wagtail.models import Page, Revision

from apps.blog.management.commands import create_interactive_python_course, create_sample_exercises
from apps.blog.models import CoursePage, ExercisePage, LessonPage, StepBasedExercisePage

COURSE = "create_interactive_python_course"
EXERCISES = "create_sample_exercises"
SAMPLE_SLUGS = {slug for _model, slug, _title in create_sample_exercises.SAMPLES}


def run(name: str, *args: str) -> str:
    out = StringIO()
    call_command(name, *args, stdout=out)
    return out.getvalue()


def state() -> tuple[list[dict[str, Any]], int]:
    """Every page's fields, and how many revisions there are."""
    return list(Page.objects.order_by("pk").values()), Revision.objects.count()


class SeedCommandTestCase(TestCase):
    @classmethod
    def setUpTestData(cls) -> None:
        get_user_model().objects.create_superuser("admin", "admin@example.com", "x-unused-pass-0")
        run("create_wagtail_site")


class InteractiveCourseRerunTests(SeedCommandTestCase):
    def test_a_rerun_changes_nothing(self) -> None:
        run(COURSE)
        before = state()
        run(COURSE)
        self.assertEqual(state(), before)

    def test_a_rerun_adds_only_a_missing_lesson(self) -> None:
        run(COURSE)
        LessonPage.objects.get(slug="functions-and-logic").delete()
        kept = LessonPage.objects.get(slug="control-flow-conditionals")
        kept.title = "Edited by hand"
        kept.save_revision().publish()

        run(COURSE)

        self.assertEqual(LessonPage.objects.count(), 5)
        self.assertTrue(LessonPage.objects.get(slug="functions-and-logic").live)
        kept.refresh_from_db()
        self.assertEqual(kept.title, "Edited by hand")

    def test_a_failure_leaves_nothing_behind(self) -> None:
        before = state()
        with patch.object(
            create_interactive_python_course.Command,
            "create_final_quiz",
            side_effect=RuntimeError("bug"),
        ):
            with self.assertRaises(RuntimeError):
                run(COURSE)
        self.assertEqual(state(), before)


class SampleExercisesTests(SeedCommandTestCase):
    @classmethod
    def setUpTestData(cls) -> None:
        super().setUpTestData()
        run(COURSE)

    def test_it_creates_exactly_the_listed_samples(self) -> None:
        before = set(Page.objects.values_list("pk", flat=True))
        run(EXERCISES)
        created = Page.objects.exclude(pk__in=before)
        self.assertEqual(
            {(page.specific_class, page.slug, page.title) for page in created},
            set(create_sample_exercises.SAMPLES),
        )

    def test_a_rerun_changes_nothing(self) -> None:
        run(EXERCISES)
        before = state()
        run(EXERCISES)
        self.assertEqual(state(), before)

    def test_a_rerun_makes_no_copies_when_another_lesson_comes_first(self) -> None:
        run(EXERCISES)
        LessonPage.objects.get(slug="python-basics-variables-strings").unpublish()
        before = state()
        run(EXERCISES)
        self.assertEqual(state(), before)

    def test_a_failure_leaves_nothing_behind(self) -> None:
        before = state()
        with patch.object(
            create_sample_exercises.Command,
            "create_step_based_exercise",
            side_effect=RuntimeError("bug"),
        ):
            with self.assertRaises(RuntimeError):
                run(EXERCISES)
        self.assertEqual(state(), before)

    def test_delete_without_confirm_lists_and_changes_nothing(self) -> None:
        run(EXERCISES)
        before = state()
        output = run(EXERCISES, "--delete")
        for slug in SAMPLE_SLUGS:
            self.assertIn(slug, output)
        self.assertIn("Nothing was deleted", output)
        self.assertEqual(state(), before)

    def add_editors_calculator(self) -> Page:
        """An editor's page whose title gives it the slug of a sample."""
        page: Page = CoursePage.objects.get().add_child(
            instance=StepBasedExercisePage(title="Sample Calculator", slug="sample-calculator")
        )
        return page

    def test_confirmed_delete_replaces_the_samples_and_keeps_an_editors_page(self) -> None:
        run(EXERCISES)
        old = {page.pk for page in create_sample_exercises.find_samples()}
        editors = CoursePage.objects.get().add_child(
            instance=ExercisePage(
                title="Sample: My own", slug="my-own", description="d", starter_code="pass"
            )
        )

        run(EXERCISES, "--delete", "--confirm")

        new = {page.pk for page in create_sample_exercises.find_samples()}
        self.assertEqual(len(new), 4)
        self.assertFalse(new & old)
        self.assertFalse(Page.objects.filter(pk__in=old).exists())
        self.assertTrue(Page.objects.filter(pk=editors.pk).exists())

    def test_confirmed_delete_keeps_an_editors_page_with_a_samples_slug(self) -> None:
        editors = self.add_editors_calculator()
        run(EXERCISES, "--delete", "--confirm")
        self.assertEqual(StepBasedExercisePage.objects.get().pk, editors.pk)

    def test_a_sample_that_could_not_be_created_again_is_not_deleted(self) -> None:
        run(EXERCISES)
        self.add_editors_calculator()
        # Written past the page model, which may give a new page a free slug.
        Page.objects.filter(title="Sample Calculator").update(slug="sample-calculator")
        before = state()
        with self.assertRaisesMessage(CommandError, "Nothing was deleted"):
            run(EXERCISES, "--delete", "--confirm")
        self.assertEqual(state(), before)

    def test_no_home_page_is_an_error(self) -> None:
        with patch.object(create_sample_exercises, "HomePage") as home_page:
            home_page.objects.first.return_value = None
            with self.assertRaisesMessage(CommandError, "No HomePage found"):
                run(EXERCISES)

    def test_a_failed_recreate_undoes_the_delete(self) -> None:
        run(EXERCISES)
        before = state()
        with patch.object(
            create_sample_exercises.Command,
            "create_step_based_exercise",
            side_effect=RuntimeError("bug"),
        ):
            with self.assertRaises(RuntimeError):
                run(EXERCISES, "--delete", "--confirm")
        self.assertEqual(state(), before)

    def test_confirm_needs_delete(self) -> None:
        with self.assertRaisesMessage(CommandError, "--confirm only goes with --delete"):
            run(EXERCISES, "--confirm")


class SampleExercisesNeedALessonTests(SeedCommandTestCase):
    """The samples go into a live lesson; the command never makes one up."""

    def assert_asks_for_a_course(self, *args: str) -> None:
        before = state()
        with self.assertRaisesMessage(CommandError, "create_interactive_python_course"):
            run(EXERCISES, *args)
        self.assertEqual(state(), before)

    def test_no_live_course(self) -> None:
        self.assert_asks_for_a_course()
        run(COURSE)
        CoursePage.objects.get().unpublish()
        self.assert_asks_for_a_course()

    def test_a_live_course_without_a_live_lesson(self) -> None:
        run(COURSE)
        for lesson in LessonPage.objects.all():
            lesson.unpublish()
        self.assertTrue(CoursePage.objects.get().live)
        self.assert_asks_for_a_course()

    def test_every_run_stops_even_when_the_samples_exist(self) -> None:
        run(COURSE)
        run(EXERCISES)
        for lesson in LessonPage.objects.all():
            lesson.unpublish()
        self.assert_asks_for_a_course()
        self.assert_asks_for_a_course("--delete")
        self.assert_asks_for_a_course("--delete", "--confirm")

    def test_running_the_named_command_is_enough_beside_an_empty_course(self) -> None:
        run(COURSE)
        course = CoursePage.objects.get()
        course.course_code = "EMPTY"
        course.slug = "empty"
        course.save_revision().publish()
        LessonPage.objects.all().delete()
        self.assert_asks_for_a_course()

        run(COURSE)
        run(EXERCISES)

        self.assertEqual(len(create_sample_exercises.find_samples()), 4)
