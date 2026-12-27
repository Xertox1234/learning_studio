"""Tests for ``load_pool``: a course's question pool in the database, for practice."""

from __future__ import annotations

from io import StringIO
from typing import Any

from django.contrib.auth import get_user_model
from django.core.management import CommandError, call_command
from django.test import TestCase
from wagtail.models import Page

from apps.blog.course_import.importer import ImportProblems, import_course
from apps.blog.course_import.load_pool import PoolReport, load_pool
from apps.blog.course_import.tests.test_files import valid_lesson
from apps.blog.course_import.tests.test_pool import CourseFolder, puzzle, quiz
from apps.blog.models import LearningIndexPage, LessonPage
from apps.learning.models import PracticeAnswer, PracticeQuestion


class LoadPoolTests(CourseFolder, TestCase):
    def setUp(self) -> None:
        super().setUp()
        Page.objects.get(depth=1).add_child(instance=LearningIndexPage(title="Learn", slug="learn"))
        for name, slug, chapter, skill in (
            ("01-first", "first", "tags", "tags-basic"),
            ("02-links", "links", "links", "links-a"),
        ):
            self.write(
                f"lessons/{name}.json", valid_lesson(slug, chapter=chapter, cards=[quiz(skill)])
            )
        import_course(self.root)
        self.write_pool("tags", quiz(), puzzle())
        self.write_pool("links", quiz("links-a", question="Which tag makes a link?"))

    def problems(self) -> list[str]:
        with self.assertRaises(ImportProblems) as caught:
            load_pool(self.root)
        return [str(problem) for problem in caught.exception.problems]

    def rows(self, **filters: Any) -> list[tuple[str, str]]:
        rows = PracticeQuestion.objects.filter(**filters)
        return [(row.card_type, row.skill) for row in rows]

    def test_loads_the_pool_in_order_and_makes_no_page(self) -> None:
        pages = LessonPage.objects.count()
        self.assertEqual(load_pool(self.root), PoolReport(added=3))
        self.assertEqual(
            self.rows(),
            [("quiz", "tags-basic"), ("fill_blank_code", "tags-basic"), ("quiz", "links-a")],
        )
        self.assertEqual(LessonPage.objects.count(), pages)

    def test_loading_again_changes_nothing(self) -> None:
        load_pool(self.root)
        self.assertEqual(load_pool(self.root), PoolReport(unchanged=3))

    def test_an_edited_question_keeps_its_row(self) -> None:
        load_pool(self.root)
        before = PracticeQuestion.objects.get(card_type="quiz", skill="tags-basic")
        self.write_pool("tags", puzzle(), quiz(options=["<p>", "<h1>"]))
        self.assertEqual(load_pool(self.root), PoolReport(updated=1, unchanged=2))
        after = PracticeQuestion.objects.get(pk=before.pk)
        self.assertEqual(after.value["options"], ["<p>", "<h1>"])
        self.assertEqual(after.position, 1)

    def test_a_removed_question_is_retired_with_its_answers_and_can_return(self) -> None:
        load_pool(self.root)
        gone = PracticeQuestion.objects.get(card_type="fill_blank_code")
        PracticeAnswer.objects.create(
            user=get_user_model().objects.create_user("learner", "l@example.com", "x"),
            question=gone,
            set_id="00000000-0000-4000-8000-000000000000",
            skill=gone.skill,
            correct=True,
            helped=False,
        )
        self.write_pool("tags", quiz())
        self.assertEqual(load_pool(self.root), PoolReport(unchanged=2, retired=1))
        self.assertEqual(self.rows(retired=True), [("fill_blank_code", "tags-basic")])
        self.assertEqual(load_pool(self.root), PoolReport(unchanged=2))
        self.write_pool("tags", quiz(), puzzle())
        self.assertEqual(load_pool(self.root), PoolReport(updated=1, unchanged=2))
        gone.refresh_from_db()
        self.assertFalse(gone.retired)
        self.assertEqual(gone.answers.count(), 1)

    def test_a_problem_anywhere_writes_nothing(self) -> None:
        self.write_pool("links", quiz("no-such-skill", question="Which?"))
        self.assertIn("no-such-skill", self.problems()[0])
        self.assertFalse(PracticeQuestion.objects.exists())

    def test_the_same_question_twice_is_a_problem(self) -> None:
        self.write_pool("links", quiz("links-a"))
        self.assertEqual(
            self.problems(),
            [
                "pool/links.json: card 1 (quiz): asks the same as pool/tags.json card 1 (quiz); "
                "give it other words"
            ],
        )

    def test_a_course_without_a_pool_retires_nothing(self) -> None:
        load_pool(self.root)
        for path in (self.root / "pool").iterdir():
            path.unlink()
        self.assertEqual(self.problems(), ["pool: the course has no question pool"])
        self.assertEqual(self.rows(retired=True), [])

    def test_a_course_that_is_not_imported_is_a_problem(self) -> None:
        LessonPage.objects.first().get_parent().delete()
        self.assertIn("import it first", self.problems()[0])

    def test_command(self) -> None:
        out = StringIO()
        call_command("load_pool", self.root, dry_run=True, stdout=out)
        self.assertIn("Questions: 3 added, 0 updated, 0 unchanged, 0 retired.", out.getvalue())
        self.assertIn("nothing was written", out.getvalue())
        self.assertFalse(PracticeQuestion.objects.exists())
        call_command("load_pool", self.root, stdout=out)
        self.assertEqual(PracticeQuestion.objects.count(), 3)
        self.write_pool("links", quiz("no-such-skill"))
        err = StringIO()
        with self.assertRaisesMessage(CommandError, "Nothing was written."):
            call_command("load_pool", self.root, stdout=out, stderr=err)
        self.assertIn("no-such-skill", err.getvalue())
