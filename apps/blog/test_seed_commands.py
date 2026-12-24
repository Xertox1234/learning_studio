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

from apps.blog.management.commands import (
    create_interactive_python_course,
    create_sample_exercises,
)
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

    def sample_slugs(self) -> set[str]:
        return set(Page.objects.filter(slug__in=SAMPLE_SLUGS).values_list("slug", flat=True))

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

    def test_confirmed_delete_replaces_the_samples_and_keeps_an_editors_pages(self) -> None:
        run(EXERCISES)
        old = set(Page.objects.filter(slug__in=SAMPLE_SLUGS).values_list("pk", flat=True))
        course = CoursePage.objects.get()
        by_title = course.add_child(
            instance=ExercisePage(
                title="Sample: My own", slug="my-own", description="d", starter_code="pass"
            )
        )
        by_slug = course.add_child(
            instance=StepBasedExercisePage(title="Sample Calculator", slug="sample-calculator")
        )

        run(EXERCISES, "--delete", "--confirm")

        self.assertFalse(Page.objects.filter(pk__in=old).exists())
        self.assertTrue(Page.objects.filter(pk=by_title.pk).exists())
        self.assertTrue(Page.objects.filter(pk=by_slug.pk).exists())
        self.assertEqual(self.sample_slugs(), SAMPLE_SLUGS)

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
