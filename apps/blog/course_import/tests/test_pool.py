"""Tests for a course's question pool: checked with the course, never imported."""

from __future__ import annotations

import json
import tempfile
from dataclasses import asdict
from io import StringIO
from pathlib import Path
from typing import Any
from unittest import mock

from django.core.management import CommandError, call_command
from django.test import SimpleTestCase, TestCase
from wagtail.models import Page

from apps.blog.course_import import importer
from apps.blog.course_import.files import ChapterSpec, read_course
from apps.blog.course_import.importer import ImportProblems, import_course
from apps.blog.course_import.pool import read_pool, write_pool_course
from apps.blog.course_import.tests.test_files import valid_course, valid_lesson
from apps.blog.models import CoursePage, LearningIndexPage, LessonPage


def course_data() -> dict[str, Any]:
    """``valid_course`` with a skill in its second chapter too."""
    course = valid_course()
    course["chapters"][1]["skills"] = [{"slug": "links-a", "name": "Anchors"}]
    return course


def quiz(skill: str = "tags-basic", **changes: Any) -> dict[str, Any]:
    card: dict[str, Any] = {
        "type": "quiz",
        "question": "Which tag makes a paragraph?",
        "options": ["<p>", "<a>"],
        "correct_answer": 0,
        "skill": skill,
    }
    card.update(changes)
    return card


def puzzle(skill: str = "tags-basic") -> dict[str, Any]:
    return {
        "type": "fill_blank_code",
        "language": "html",
        "template": "<{{BLANK_1}}>",
        "solutions": {"1": "p"},
        "skill": skill,
    }


class CourseFolder(SimpleTestCase):
    """A temporary course folder to write files into."""

    def setUp(self) -> None:
        super().setUp()
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.write("course.json", course_data())

    def write(self, name: str, data: Any) -> None:
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(data if isinstance(data, str) else json.dumps(data), encoding="utf-8")

    def write_pool(self, key: str, *cards: dict[str, Any]) -> None:
        self.write(f"pool/{key}.json", {"cards": list(cards)})


class ReadPoolTests(CourseFolder):
    def chapters(self) -> list[ChapterSpec]:
        course, _, _ = read_course(self.root)
        assert course is not None
        return course.chapters

    def problems(self) -> list[str]:
        _, problems = read_pool(self.root, self.chapters())
        return [str(problem) for problem in problems]

    def test_no_pool_folder_is_fine(self) -> None:
        self.assertEqual(read_pool(self.root, self.chapters()), ([], []))

    def test_reads_pools_in_chapter_order(self) -> None:
        self.write_pool("links", quiz("links-a"))
        self.write_pool("tags", quiz(), puzzle())

        specs, problems = read_pool(self.root, self.chapters())

        self.assertEqual(problems, [])
        self.assertEqual([spec.chapter for spec in specs], ["tags", "links"])
        first = asdict(specs[0])
        self.assertEqual(len(first.pop("source_hash")), 64)
        self.assertEqual([card["type"] for card in first.pop("cards")], ["quiz", "fill_blank_code"])
        self.assertEqual(
            first,
            {
                "source": "pool/tags.json",
                "number": 1,
                "slug": "pool-tags",
                "title": "Pool: Tags",
                "intro": "<p>Question pool.</p>",
                "chapter": "tags",
                "is_chapter_quiz": False,
                "estimated_duration": "",
                "intro_video": "",
                "recap_video": "",
                "voice": "",
            },
        )
        self.assertEqual((specs[1].number, specs[1].slug), (2, "pool-links"))

    def test_a_nul_character_is_a_problem(self) -> None:
        self.write_pool("tags", puzzle(), quiz(options=["<p>", "<a\x00>"]))
        self.assertEqual(
            self.problems(),
            [
                "pool/tags.json: card 2 (quiz): options[1] "
                r"has a NUL character (\u0000), which cannot be stored"
            ],
        )

    def test_unknown_chapter_file_is_a_problem(self) -> None:
        self.write_pool("nope", quiz())
        self.assertEqual(
            self.problems(),
            ["pool/nope.json: 'nope' is not a chapter key of the course (keys: links, tags)"],
        )

    def test_a_file_for_an_unknown_chapter_is_still_checked(self) -> None:
        self.write_pool("nope", {"type": "text", "value": "<p>Hello</p>"}, quiz())

        specs, problems = read_pool(self.root, self.chapters())

        self.assertEqual(specs, [])
        self.assertEqual(
            [str(problem) for problem in problems],
            [
                "pool/nope.json: 'nope' is not a chapter key of the course (keys: links, tags)",
                "pool/nope.json: card 1 (text): a pool holds only quizzes and puzzles, not 'text'",
            ],
        )

    def test_a_card_on_an_earlier_chapters_skill_is_a_problem(self) -> None:
        self.write_pool("links", quiz("links-a"), quiz("tags-basic"))
        self.assertEqual(
            self.problems(),
            [
                "pool/links.json: card 2 (quiz): 'tags-basic' is an earlier chapter's skill; "
                "put the card in that chapter's pool"
            ],
        )

    def test_only_scored_cards(self) -> None:
        self.write_pool("tags", {"type": "text", "value": "<p>Hello</p>"}, quiz())

        specs, problems = read_pool(self.root, self.chapters())

        self.assertEqual(specs, [])
        self.assertEqual(
            [str(problem) for problem in problems],
            ["pool/tags.json: card 1 (text): a pool holds only quizzes and puzzles, not 'text'"],
        )

    def test_blanks_and_answers_must_match(self) -> None:
        extra = {**puzzle(), "solutions": {"1": "p", "2": "a"}}
        unanswered = {**puzzle(), "template": "{{BLANK_1}}{{BLANK_2}}"}
        self.write_pool("tags", quiz(), extra)
        self.write_pool("links", quiz("links-a"), unanswered)
        self.assertEqual(
            self.problems(),
            [
                "pool/tags.json: card 2 (fill_blank_code): solutions has an answer for 2, "
                "but the template has no BLANK_2",
                "pool/links.json: card 2 (fill_blank_code): BLANK_2 has no answer in solutions",
            ],
        )

    def test_needs_a_quiz(self) -> None:
        self.write_pool("tags", puzzle())
        self.write_pool("links")
        self.assertEqual(
            self.problems(),
            [
                "pool/tags.json: a pool needs at least one quiz card",
                "pool/links.json: a pool needs at least one quiz card",
            ],
        )

    def test_unknown_key_in_file(self) -> None:
        self.write("pool/tags.json", {"cards": [], "title": "x"})
        self.assertEqual(
            self.problems(),
            [
                "pool/tags.json: unknown key 'title'",
                "pool/tags.json: a pool needs at least one quiz card",
            ],
        )

    def test_unusable_files_are_problems(self) -> None:
        self.write("pool/links.json", "[]")
        self.write("pool/tags.json", "{")
        first, second = self.problems()
        self.assertTrue(first.startswith("pool/tags.json: invalid JSON"), first)
        self.assertEqual(second, "pool/links.json: the file must hold one JSON object")

    def test_cards_list_is_required(self) -> None:
        self.write("pool/tags.json", {})
        self.assertEqual(self.problems(), ["pool/tags.json: missing 'cards'"])


class ImportPoolTests(CourseFolder, TestCase):
    def setUp(self) -> None:
        super().setUp()
        root = Page.objects.get(depth=1)
        root.add_child(instance=LearningIndexPage(title="Learn", slug="learn"))
        for name, slug, chapter, skill in (
            ("01-first", "first", "tags", "tags-basic"),
            ("02-links", "links", "links", "links-a"),
        ):
            self.write(
                f"lessons/{name}.json", valid_lesson(slug, chapter=chapter, cards=[quiz(skill)])
            )

    def problems(self, **kwargs: Any) -> list[str]:
        with self.assertRaises(ImportProblems) as caught:
            import_course(self.root, **kwargs)
        self.assertFalse(LessonPage.objects.exists())
        return [str(problem) for problem in caught.exception.problems]

    def test_import_refuses_a_pool_skill_from_a_later_chapter(self) -> None:
        self.write_pool("tags", quiz("links-a"))
        expected = [
            'pool/tags.json: content: Card 1 (quiz): "links-a" isn\'t a skill of this '
            "chapter or an earlier one."
        ]
        self.assertEqual(self.problems(dry_run=True), expected)
        self.assertEqual(self.problems(), expected)

    def test_import_refuses_a_quiz_answer_outside_its_options(self) -> None:
        self.write_pool("tags", quiz(correct_answer=2))
        problems = self.problems()
        self.assertTrue(all(line.startswith("pool/tags.json: ") for line in problems), problems)
        self.assertTrue(any("correct answer (2)" in line for line in problems), problems)

    def test_rules_that_cannot_run_do_not_name_the_final_quiz(self) -> None:
        self.write_pool("tags", quiz(question=""))

        def odd(*args: Any, needs_final_quiz: bool) -> list[str]:
            if needs_final_quiz:
                return []  # the course's own lessons
            raise TypeError("odd")

        with mock.patch.object(importer, "content_problems", side_effect=odd):
            problems = self.problems()
        self.assertIn(
            "pool/tags.json: content: the lesson rules (skills, quizzes) are checked once "
            "the errors above are fixed",
            problems,
        )

    def test_pool_and_course_file_problems_are_reported_together(self) -> None:
        self.write("course.json", {**course_data(), "title": ""})
        self.write_pool("tags", puzzle())
        self.write_pool("links", quiz("links-a", correct_answer=2))

        problems = self.problems()

        self.assertEqual(
            problems[:2],
            [
                "course.json: 'title' is empty",
                "pool/tags.json: a pool needs at least one quiz card",
            ],
        )
        self.assertTrue(
            any(
                line.startswith("pool/links.json: ") and "correct answer (2)" in line
                for line in problems[2:]
            ),
            problems,
        )

    def test_pool_not_ending_in_a_quiz_is_accepted(self) -> None:
        self.write_pool("tags", quiz(), puzzle())
        report = import_course(self.root, dry_run=True)
        self.assertEqual(len(report.created), 3)

    def test_pool_is_never_imported(self) -> None:
        self.write_pool("tags", quiz(), puzzle())
        self.write_pool("links", quiz("links-a"))

        report = import_course(self.root)

        self.assertEqual(LessonPage.objects.count(), 2)
        lines = report.created + report.updated + report.unchanged + report.refused
        self.assertEqual(len(lines), 3)
        self.assertNotIn("pool", "\n".join(lines + report.orphaned + report.kept).lower())

    def test_pool_of_a_chapter_the_course_has_no_row_for_is_still_checked(self) -> None:
        import_course(self.root)
        CoursePage.objects.get(slug="html-basics").get_view_restrictions().delete()
        course = course_data()
        course["chapters"].append({"key": "forms", "title": "Forms", "skills": []})
        self.write("course.json", course)
        self.write_pool("forms", quiz("nope"))

        with self.assertRaises(ImportProblems) as caught:
            import_course(self.root)

        self.assertEqual(
            [problem.path for problem in caught.exception.problems], ["pool/forms.json"]
        )


class WritePoolCourseTests(CourseFolder, TestCase):
    def setUp(self) -> None:
        super().setUp()
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.target = Path(tmp.name) / "course"

    def written(self, name: str) -> Any:
        return json.loads((self.target / name).read_text(encoding="utf-8"))

    def test_pool_course_has_one_lesson_per_pool(self) -> None:
        self.write_pool("links", quiz("links-a"))
        self.write_pool("tags", quiz())

        self.assertEqual(write_pool_course(self.root, self.target), 2)

        self.assertEqual(
            sorted(path.name for path in (self.target / "lessons").iterdir()),
            ["01-pool-tags.json", "02-pool-links.json"],
        )
        self.assertEqual(self.written("course.json"), course_data())
        lesson = self.written("lessons/01-pool-tags.json")
        lesson.pop("cards")
        self.assertEqual(
            lesson,
            {
                "slug": "pool-tags",
                "title": "Pool: Tags",
                "intro": "<p>Question pool.</p>",
                "chapter": "tags",
                "is_chapter_quiz": False,
            },
        )

    def test_quizzes_come_last(self) -> None:
        cards = [
            quiz(question="first?"),
            puzzle(),
            quiz(question="second?"),
            {**puzzle(), "template": "<{{BLANK_1}}></p>"},
        ]
        self.write_pool("tags", *cards)

        write_pool_course(self.root, self.target)

        # Raw JSON: "solutions" is still an object, not the text a block stores.
        self.assertEqual(
            self.written("lessons/01-pool-tags.json")["cards"],
            [cards[1], cards[3], cards[0], cards[2]],
        )

    def test_pool_course_imports(self) -> None:
        Page.objects.get(depth=1).add_child(instance=LearningIndexPage(title="Learn", slug="learn"))
        self.write_pool("tags", quiz(), puzzle())
        self.write_pool("links", quiz("links-a"))
        write_pool_course(self.root, self.target)

        import_course(self.target)

        self.assertEqual(
            sorted(LessonPage.objects.values_list("slug", flat=True)), ["pool-links", "pool-tags"]
        )

    def test_no_pool_is_an_error(self) -> None:
        for make_folder in (False, True):  # an empty pool folder is no pool either
            if make_folder:
                (self.root / "pool").mkdir()
            with self.assertRaisesMessage(ValueError, "the course has no question pool"):
                write_pool_course(self.root, self.target)
            with self.assertRaisesMessage(CommandError, "the course has no question pool"):
                call_command("write_pool_course", str(self.root), str(self.target))
            self.assertFalse(self.target.exists())

    def test_invalid_pool_is_an_error(self) -> None:
        self.write_pool("tags", quiz())
        self.write_pool("nope", quiz())
        self.write("pool/links.json", "{")

        with self.assertRaises(ValueError) as caught:
            write_pool_course(self.root, self.target)

        message = str(caught.exception)
        self.assertIn("pool/nope.json: 'nope' is not a chapter key", message)
        self.assertIn("pool/links.json: invalid JSON", message)
        self.assertFalse(self.target.exists())

    def test_broken_course_file_is_an_error(self) -> None:
        self.write("course.json", "{")
        self.write_pool("tags", quiz())
        with self.assertRaisesMessage(ValueError, "course.json: invalid JSON"):
            write_pool_course(self.root, self.target)

    def test_does_not_write_over_a_course_folder(self) -> None:
        self.write_pool("tags", quiz())
        (self.root / "lessons").mkdir()
        with self.assertRaisesMessage(ValueError, "already has lessons"):
            write_pool_course(self.root, self.root)

    def test_a_target_that_cannot_be_written_is_an_error(self) -> None:
        self.write_pool("tags", quiz())
        self.target.write_text("a file", encoding="utf-8")
        with self.assertRaises(CommandError):
            call_command("write_pool_course", str(self.root), str(self.target))

    def test_command_reports_the_count(self) -> None:
        self.write_pool("tags", quiz())
        out = StringIO()
        call_command("write_pool_course", str(self.root), str(self.target), stdout=out)
        self.assertEqual(out.getvalue(), f"1 pool lesson written to {self.target}\n")
