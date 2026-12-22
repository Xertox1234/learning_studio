"""Tests for the counts no reviewer makes: lesson length, quiz coverage and pool size."""

from __future__ import annotations

from io import StringIO
from typing import Any

from django.core.management import CommandError, call_command

from apps.blog.course_import.counts import chapter_shortfalls
from apps.blog.course_import.files import read_course
from apps.blog.course_import.pool import read_pool
from apps.blog.course_import.tests.test_files import valid_lesson
from apps.blog.course_import.tests.test_pool import CourseFolder, course_data, puzzle, quiz


def filler(count: int) -> list[dict[str, Any]]:
    return [{"type": "text", "value": "<p>Hello</p>"} for _ in range(count)]


class CountsFolder(CourseFolder):
    """A course of two chapters; "tags" has two skills and "links" has one."""

    def setUp(self) -> None:
        super().setUp()
        course = course_data()
        course["chapters"][0]["skills"].append({"slug": "tags-more", "name": "More"})
        self.write("course.json", course)

    def write_lesson(
        self, number: int, chapter: str, cards: list[dict[str, Any]], **changes: Any
    ) -> None:
        slug = f"lesson-{number}"
        self.write(
            f"lessons/{number:02d}-{slug}.json",
            valid_lesson(slug, chapter=chapter, cards=cards, **changes),
        )

    def write_complete_course(self) -> None:
        """Every count met, in both chapters."""
        self.write_lesson(1, "tags", [*filler(7), quiz()])
        self.write_lesson(
            2, "tags", [*filler(6), puzzle("tags-more"), quiz()], is_chapter_quiz=True
        )
        self.write_lesson(3, "links", [*filler(7), quiz("links-a")], is_chapter_quiz=True)
        self.write_pool("tags", *[quiz()] * 3, *[quiz("tags-more")] * 3)
        self.write_pool("links", *[quiz("links-a")] * 3)

    def shortfalls(self, key: str = "tags") -> list[str]:
        course, lessons, problems = read_course(self.root)
        assert course is not None
        pool, pool_problems = read_pool(self.root, course.chapters)
        self.assertEqual(problems + pool_problems, [])
        chapter = next(chapter for chapter in course.chapters if chapter.key == key)
        spec = next((item for item in pool if item.chapter == key), None)
        return chapter_shortfalls(chapter, lessons, spec)


class ChapterShortfallsTests(CountsFolder):
    def test_a_chapter_that_meets_every_count_has_no_shortfalls(self) -> None:
        self.write_complete_course()

        self.assertEqual(self.shortfalls("tags"), [])
        self.assertEqual(self.shortfalls("links"), [])

    def test_seven_and_sixteen_cards_fall_short_and_eight_and_fifteen_do_not(self) -> None:
        self.write_complete_course()
        for number, size in ((4, 7), (5, 8), (6, 15), (7, 16), (8, 1)):
            self.write_lesson(number, "tags", [*filler(size - 1), quiz()])

        self.assertEqual(
            self.shortfalls(),
            [
                "lessons/04-lesson-4.json: 7 cards, wanted 8 to 15",
                "lessons/07-lesson-7.json: 16 cards, wanted 8 to 15",
                "lessons/08-lesson-8.json: 1 card, wanted 8 to 15",
            ],
        )

    def test_a_chapter_quiz_that_leaves_out_a_skill_names_it(self) -> None:
        self.write_complete_course()
        self.write_lesson(2, "tags", [*filler(7), quiz()], is_chapter_quiz=True)

        self.assertEqual(
            self.shortfalls(),
            ["lessons/02-lesson-2.json: 0 scored cards on tags-more, wanted 1 or more"],
        )

    def test_a_skill_on_an_earlier_lesson_does_not_count_for_the_chapter_quiz(self) -> None:
        self.write_complete_course()
        self.write_lesson(1, "tags", [*filler(7), quiz("tags-more")])
        self.write_lesson(2, "tags", [*filler(7), quiz()], is_chapter_quiz=True)

        self.assertEqual(
            self.shortfalls(),
            ["lessons/02-lesson-2.json: 0 scored cards on tags-more, wanted 1 or more"],
        )

    def test_a_chapter_without_a_chapter_quiz_says_so_once(self) -> None:
        self.write_complete_course()
        self.write_lesson(2, "tags", [*filler(7), quiz()])

        self.assertEqual(
            self.shortfalls(),
            ['tags: no chapter quiz; the chapter\'s last lesson needs "is_chapter_quiz": true'],
        )

    def test_two_pool_items_for_a_skill_fall_short_and_three_do_not(self) -> None:
        self.write_complete_course()
        self.write_pool("tags", *[quiz()] * 3, *[quiz("tags-more")] * 2)

        self.assertEqual(
            self.shortfalls(), ["pool/tags.json: tags-more has 2 items, wanted 3 or more"]
        )

        self.write_pool("tags", quiz(), *[quiz("tags-more")] * 3)

        self.assertEqual(
            self.shortfalls(), ["pool/tags.json: tags-basic has 1 item, wanted 3 or more"]
        )

    def test_spaces_round_a_skill_are_ignored_as_the_importer_does(self) -> None:
        self.write_complete_course()
        self.write_lesson(
            2,
            "tags",
            [*filler(6), puzzle(" tags-more "), quiz("tags-basic ")],
            is_chapter_quiz=True,
        )
        self.write_pool("tags", *[quiz(" tags-basic")] * 3, *[quiz("tags-more ")] * 3)

        self.assertEqual(self.shortfalls(), [])

    def test_a_chapter_without_a_pool_file_says_so_once(self) -> None:
        self.write_complete_course()
        (self.root / "pool/tags.json").unlink()

        self.assertEqual(self.shortfalls(), ["pool/tags.json: no pool file yet"])


class CourseCountsCommandTests(CountsFolder):
    def run_command(self, *args: str) -> str:
        self.out = StringIO()
        call_command("course_counts", str(self.root), *args, stdout=self.out)
        return self.out.getvalue()

    def test_the_command_exits_1_with_shortfalls_and_0_without(self) -> None:
        self.write_complete_course()
        self.assertEqual(self.run_command(), "Every count is met.\n")

        (self.root / "pool/tags.json").unlink()
        (self.root / "pool/links.json").unlink()
        with self.assertRaises(SystemExit) as caught:
            self.run_command()

        self.assertEqual(caught.exception.code, 1)
        self.assertEqual(
            self.out.getvalue().splitlines(),
            [
                "tags:",
                "  pool/tags.json: no pool file yet",
                "links:",
                "  pool/links.json: no pool file yet",
            ],
        )

    def test_one_chapter_can_be_counted_alone_and_an_unknown_key_is_refused(self) -> None:
        self.write_complete_course()
        (self.root / "pool/tags.json").unlink()

        self.assertEqual(self.run_command("--chapter", "links"), "Every count is met.\n")
        with self.assertRaises(SystemExit):
            self.run_command("--chapter", "tags")
        self.assertEqual(
            self.out.getvalue().splitlines(), ["tags:", "  pool/tags.json: no pool file yet"]
        )
        with self.assertRaisesMessage(CommandError, "(keys: links, tags)"):
            self.run_command("--chapter", "nope")

    def test_a_course_the_dry_run_would_refuse_is_not_counted(self) -> None:
        cases = {
            "lessons/01-lesson-1.json": "{",
            "pool/links.json": "{",
            "course.json": "{",
        }
        for name, content in cases.items():
            with self.subTest(name):
                self.write("course.json", course_data())
                self.write_complete_course()
                self.write(name, content)

                with self.assertRaisesMessage(CommandError, "get the dry run clean first"):
                    self.run_command("--chapter", "tags")

                self.assertEqual(self.out.getvalue(), "")
