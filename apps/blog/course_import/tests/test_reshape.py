"""Tests for reordering a lesson's cards together with what the tutors say on them."""

from __future__ import annotations

import json
from io import StringIO
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from unittest import mock

from django.conf import settings
from django.core.management import CommandError, call_command
from django.test import SimpleTestCase

from apps.blog.course_import import reshape
from apps.blog.course_import.reshape import (
    as_text,
    cards_of,
    changed_lines,
    keep_problems,
    order_of,
    renumber,
    reorder,
    screens,
    shape_problems,
    spoken,
)
from apps.blog.course_import.tests.test_files import valid_lesson
from apps.blog.course_import.tests.test_pool import CourseFolder
from apps.blog.lesson_voices import SCORED_CARD, lesson_cards

HTML_COURSE = Path(settings.BASE_DIR) / "content" / "courses" / "html"
NAMES = ["one", "two", "three", "four", "five"]


def ask(name: str) -> dict[str, Any]:
    return {"type": "quiz", "question": f"Question {name}?", "options": ["a", "b"]}


def typed(name: str, gaps: int = 1, template: str = "") -> dict[str, Any]:
    return {
        "type": "fill_blank_code",
        "title": f"Type {name}",
        "template": template or " ".join(f"{{{{BLANK_{n}}}}}" for n in range(1, gaps + 1)),
        "solutions": {str(n): "p" for n in range(1, gaps + 1)},
    }


def five_cards() -> list[dict[str, Any]]:
    return [ask(name) for name in NAMES]


def five_cards_lines() -> list[dict[str, Any]]:
    """Two lines for cards one and three, one for the others."""
    lines: list[dict[str, Any]] = []
    for number, name in enumerate(NAMES, start=1):
        lines.append({"card": number, "when": "opens", "say": f"{name} opens"})
        if name in ("one", "three"):
            lines.append({"card": number, "when": "right", "say": f"{name} right"})
    return lines


def heading(name: str) -> dict[str, Any]:
    return {"type": "heading", "value": f"Heading {name}"}


def text(name: str) -> dict[str, Any]:
    return {"type": "text", "value": f"<p>Reading {name}.</p>"}


def example(name: str) -> dict[str, Any]:
    return {"type": "code_example", "title": f"Example {name}", "code": "<p>Bread</p>"}


def reading_lesson() -> list[dict[str, Any]]:
    """Six screens: two of reading, two questions, one of reading, the last question."""
    return [
        heading("a"),
        text("a"),
        example("a"),
        heading("b"),
        text("b"),
        ask("one"),
        ask("two"),
        heading("c"),
        text("c"),
        ask("three"),
    ]


def six_screens_lines() -> list[dict[str, Any]]:
    return [
        {"card": number, "when": "opens", "say": f"screen {number} opens"} for number in range(1, 7)
    ]


class ScreensTests(SimpleTestCase):
    def test_questions_and_puzzles_are_each_a_screen_as_they_are(self) -> None:
        cards = [ask("a"), typed("b"), ask("c")]

        self.assertEqual(screens(cards), cards)

    def test_a_heading_and_the_reading_under_it_are_one_screen(self) -> None:
        shown = screens(reading_lesson())

        self.assertEqual(
            [screen["type"] for screen in shown],
            ["reading", "reading", "quiz", "quiz", "reading", "quiz"],
        )
        self.assertEqual(shown[0]["blocks"], [heading("a"), text("a"), example("a")])
        self.assertEqual(shown[1]["blocks"], [heading("b"), text("b")])

    def test_reading_without_a_heading_is_a_screen_too(self) -> None:
        shown = screens([text("a"), example("a"), ask("one"), text("b"), ask("two")])

        self.assertEqual(
            [screen["type"] for screen in shown], ["reading", "quiz", "reading", "quiz"]
        )
        self.assertEqual(shown[0]["blocks"], [text("a"), example("a")])

    def test_the_cards_given_are_not_changed(self) -> None:
        cards = reading_lesson()

        screens(cards)[0]["blocks"].append(text("more"))

        self.assertEqual(cards, reading_lesson())

    def test_the_screens_give_back_the_cards_they_came_from(self) -> None:
        self.assertEqual(cards_of(screens(reading_lesson())), reading_lesson())

    def test_screens_are_counted_as_a_saved_lesson_counts_its_cards(self) -> None:
        cards = [*reading_lesson(), typed("d"), text("e"), heading("f"), ask("g")]
        blocks = [SimpleNamespace(block_type=card["type"], value=card, id=None) for card in cards]

        self.assertEqual(
            [card.kind for card in lesson_cards(blocks)],
            [
                screen["blocks"][0]["type"] if screen["type"] == "reading" else screen["type"]
                for screen in screens(cards)
            ],
        )

    def test_every_tutor_line_of_the_html_course_names_a_screen(self) -> None:
        for lesson in sorted((HTML_COURSE / "lessons").glob("*.json")):
            shown = screens(json.loads(lesson.read_text(encoding="utf-8"))["cards"])
            for _tutor, path in reshape.voice_files(lesson):
                if not path.is_file():
                    continue
                for line in json.loads(path.read_text(encoding="utf-8"))["lines"]:
                    with self.subTest(file=str(path.relative_to(HTML_COURSE)), line=line):
                        self.assertLessEqual(line["card"], len(shown))
                        if line["when"] == "right":
                            self.assertIn(shown[line["card"] - 1]["type"], SCORED_CARD)


class KeepProblemsTests(SimpleTestCase):
    def test_a_list_from_the_first_card_to_the_last_has_no_problems(self) -> None:
        self.assertEqual(keep_problems(4, [1, 2, 4]), [])
        self.assertEqual(keep_problems(4, [1, 3, 2, 4]), [])

    def test_a_list_that_does_not_start_with_the_first_card_says_so(self) -> None:
        self.assertEqual(keep_problems(4, [2, 4]), ["the first card, 1, must stay first"])

    def test_a_list_that_does_not_end_with_the_last_card_says_so(self) -> None:
        self.assertEqual(keep_problems(4, [1, 2]), ["the last card, 4, must stay last"])

    def test_a_number_given_twice_is_named(self) -> None:
        self.assertEqual(keep_problems(4, [1, 2, 2, 4]), ["card 2 is listed twice"])

    def test_a_number_that_is_no_card_is_named(self) -> None:
        self.assertEqual(keep_problems(4, [1, 5, 4]), ["there is no card 5: the lesson has 4"])
        self.assertEqual(keep_problems(4, [1, 0, 4]), ["there is no card 0: the lesson has 4"])

    def test_an_empty_list_is_a_problem(self) -> None:
        self.assertEqual(keep_problems(4, []), ["no cards are listed"])


class ReorderTests(SimpleTestCase):
    def test_the_named_cards_come_back_in_the_order_given(self) -> None:
        cards = five_cards()

        self.assertEqual(reorder(cards, [1, 4, 2, 5]), [cards[0], cards[3], cards[1], cards[4]])

    def test_a_faulty_list_is_refused_with_its_problems(self) -> None:
        with self.assertRaisesMessage(ValueError, "the last card, 5, must stay last"):
            reorder(five_cards(), [1, 2])


class RenumberTests(SimpleTestCase):
    def test_kept_lines_follow_their_cards_and_the_rest_are_dropped(self) -> None:
        kept, dropped = renumber(five_cards_lines(), [1, 4, 2, 5])

        self.assertEqual(
            [(line["card"], line["say"]) for line in kept],
            [
                (1, "one opens"),
                (1, "one right"),
                (2, "four opens"),
                (3, "two opens"),
                (4, "five opens"),
            ],
        )
        self.assertEqual([line["say"] for line in dropped], ["three opens", "three right"])

    def test_the_lines_given_are_not_changed(self) -> None:
        lines = five_cards_lines()

        renumber(lines, [1, 4, 2, 5])

        self.assertEqual(lines, five_cards_lines())

    def test_a_line_for_no_card_is_kept_as_it_is(self) -> None:
        hello = {"when": "opens", "say": "hello"}

        self.assertEqual(renumber([hello], [1, 2]), ([hello], []))


class OrderOfTests(SimpleTestCase):
    def test_each_new_card_is_found_among_the_old_ones(self) -> None:
        old = five_cards()

        self.assertEqual(order_of(old, reorder(old, [1, 4, 2, 5])), [1, 4, 2, 5])

    def test_cards_that_are_alike_each_match_a_different_old_card(self) -> None:
        twin, other = ask("twin"), ask("other")

        self.assertEqual(order_of([twin, twin, other], [twin, twin, other]), [1, 2, 3])
        self.assertIsNone(order_of([twin, other], [twin, twin, other]))

    def test_a_reworded_card_is_found_nowhere(self) -> None:
        old = five_cards()

        self.assertIsNone(order_of(old, [old[0], ask("reworded"), old[-1]]))


class ShapeProblemsTests(SimpleTestCase):
    def problems(
        self, old: list[dict[str, Any]], keep: list[int], *, quiz: bool = False
    ) -> list[str]:
        return shape_problems(old, reorder(old, keep), is_chapter_quiz=quiz)

    def test_cards_removed_and_moved_break_no_rule(self) -> None:
        self.assertEqual(self.problems(five_cards(), [1, 4, 2, 5]), [])

    def test_a_reworded_card_is_a_problem(self) -> None:
        old = five_cards()
        new = [old[0], ask("reworded"), old[-1]]

        self.assertEqual(
            shape_problems(old, new, is_chapter_quiz=False),
            ["card 2 is not one of the lesson's old cards: it is new or reworded"],
        )

    def test_the_first_and_last_cards_must_be_the_old_ones(self) -> None:
        old = five_cards()

        self.assertEqual(
            shape_problems(old, [old[1], old[0], old[4], old[3]], is_chapter_quiz=False),
            [
                "the first card is not the old first card",
                "the last card is not the old last card",
            ],
        )

    def test_three_typed_cards_are_too_many(self) -> None:
        old = [ask("a"), typed("b"), ask("c"), typed("d"), ask("e"), typed("f"), ask("g")]

        self.assertEqual(self.problems(old, [1, 2, 3, 4, 5, 6, 7]), ["3 typed cards, at most 2"])

    def test_typed_cards_may_not_stand_next_to_each_other(self) -> None:
        old = [ask("a"), typed("b"), typed("c"), ask("d")]

        self.assertEqual(
            self.problems(old, [1, 2, 3, 4]), ["cards 2 and 3 are both typed, one after the other"]
        )
        self.assertEqual(self.problems([*old[:2], ask("x"), *old[2:]], [1, 2, 3, 4, 5]), [])

    def test_a_typed_card_has_at_most_three_gaps(self) -> None:
        old = [ask("a"), typed("b", gaps=4), ask("c")]

        self.assertEqual(self.problems(old, [1, 2, 3]), ["card 2 has 4 gaps to type, at most 3"])
        self.assertEqual(self.problems([ask("a"), typed("b", gaps=3), ask("c")], [1, 2, 3]), [])

    def test_a_gap_shown_twice_is_one_gap(self) -> None:
        twice = typed("b", gaps=3, template="<{{BLANK_1}} {{BLANK_2}} {{BLANK_3}}></{{BLANK_1}}>")

        self.assertEqual(self.problems([ask("a"), twice, ask("c")], [1, 2, 3]), [])

    def test_a_chapter_quiz_may_type_as_much_as_it_likes(self) -> None:
        old = [ask("a"), typed("b", gaps=4), typed("c"), typed("d"), ask("e")]

        self.assertEqual(self.problems(old, [1, 2, 3, 4, 5], quiz=True), [])


class ChangedLinesTests(SimpleTestCase):
    def test_lines_that_only_moved_are_not_changed(self) -> None:
        old = five_cards_lines()
        new, _dropped = renumber(old, [1, 4, 2, 5])

        self.assertEqual(changed_lines(old, new, [1, 4, 2, 5]), ([], []))

    def test_a_line_with_new_words_is_paired_with_its_old_words(self) -> None:
        old = five_cards_lines()
        new, _dropped = renumber(old, [1, 4, 2, 5])
        new[2] = {**new[2], "say": "four opens, said anew"}

        rewritten, problems = changed_lines(old, new, [1, 4, 2, 5])

        self.assertEqual(problems, [])
        self.assertEqual(
            rewritten,
            [
                (
                    {"card": 4, "when": "opens", "say": "four opens"},
                    {"card": 2, "when": "opens", "say": "four opens, said anew"},
                )
            ],
        )

    def test_a_kept_card_that_lost_a_line_is_a_problem(self) -> None:
        old = five_cards_lines()
        new, _dropped = renumber(old, [1, 4, 2, 5])
        del new[1]

        self.assertEqual(
            changed_lines(old, new, [1, 4, 2, 5]),
            ([], ["card 1 (was 1): its 'right' line is gone"]),
        )

    def test_a_kept_card_that_gained_a_line_is_a_problem(self) -> None:
        old = five_cards_lines()
        new, _dropped = renumber(old, [1, 4, 2, 5])
        new.append({"card": 2, "when": "right", "say": "four right"})

        self.assertEqual(
            changed_lines(old, new, [1, 4, 2, 5]),
            ([], ["card 2 (was 4): it has a 'right' line that it did not have"]),
        )

    def test_two_cards_with_each_others_lines_are_a_problem_not_new_words(self) -> None:
        old = five_cards_lines()
        new, _dropped = renumber(old, [1, 4, 2, 5])
        new[2], new[3] = {**new[2], "card": 3}, {**new[3], "card": 2}

        self.assertEqual(
            changed_lines(old, new, [1, 4, 2, 5]),
            (
                [],
                [
                    "card 2 (was 4): its 'opens' line is another card's old line",
                    "card 3 (was 2): its 'opens' line is another card's old line",
                ],
            ),
        )

    def test_new_words_may_be_what_a_removed_card_used_to_say(self) -> None:
        old = five_cards_lines()
        new, _dropped = renumber(old, [1, 4, 2, 5])
        new[2] = {**new[2], "say": "three opens"}

        rewritten, problems = changed_lines(old, new, [1, 4, 2, 5])

        self.assertEqual(problems, [])
        self.assertEqual([after["say"] for _before, after in rewritten], ["three opens"])

    def test_a_line_for_a_card_that_is_not_there_is_a_problem(self) -> None:
        old = five_cards_lines()
        new, _dropped = renumber(old, [1, 4, 2, 5])
        new.append({"card": 9, "when": "opens", "say": "nine opens"})

        self.assertEqual(
            changed_lines(old, new, [1, 4, 2, 5]),
            ([], ["a line is numbered for card 9: the lesson has 4"]),
        )


class SpokenTests(SimpleTestCase):
    def test_marks_are_said_as_their_words(self) -> None:
        self.assertEqual(
            spoken("Fill {gap|the gaps} on {page|this page}."), "Fill the gaps on this page."
        )


class AsTextTests(SimpleTestCase):
    def test_every_file_of_the_html_course_is_written_back_as_it_was(self) -> None:
        files = [
            *HTML_COURSE.glob("lessons/*.json"),
            *HTML_COURSE.glob("voice/*.json"),
            *HTML_COURSE.glob("voice/joe/*.json"),
        ]
        self.assertGreater(len(files), 50)
        for path in files:
            with self.subTest(path=path.name):
                raw = path.read_text(encoding="utf-8")
                self.assertEqual(as_text(json.loads(raw), like=raw), raw)


class OldVersionTests(SimpleTestCase):
    def test_a_file_in_a_folder_that_is_not_there_has_no_old_version(self) -> None:
        missing = Path(settings.BASE_DIR) / "content" / "no-such-folder" / "01-first.json"

        self.assertIsNone(reshape.old_version("HEAD", missing))

    def test_a_tracked_file_has_one(self) -> None:
        shown = reshape.old_version("HEAD", HTML_COURSE / "course.json")

        self.assertIsNotNone(shown)
        self.assertIn("chapters", json.loads(shown or "{}"))


class ReshapeFolder(CourseFolder):
    """A course with one lesson of five cards, and what both tutors say on them."""

    NAME = "01-first.json"

    def setUp(self) -> None:
        super().setUp()
        self.write_lesson()
        self.write_voice("voice")
        self.write_voice("voice/joe")

    def write(self, name: str, data: Any) -> None:
        text = data if isinstance(data, str) else json.dumps(data, indent=2) + "\n"
        super().write(name, text)

    def write_lesson(self, cards: list[dict[str, Any]] | None = None) -> None:
        self.write(f"lessons/{self.NAME}", valid_lesson(cards=cards or five_cards()))

    def write_voice(self, folder: str, lines: list[dict[str, Any]] | None = None) -> None:
        self.write(
            f"{folder}/{self.NAME}",
            {"slug": "first-voice", "title": "First", "lines": lines or five_cards_lines()},
        )

    def read(self, name: str) -> Any:
        return json.loads((self.root / name).read_text(encoding="utf-8"))

    def snapshot(self) -> dict[str, str]:
        return {
            str(path.relative_to(self.root)): path.read_text(encoding="utf-8")
            for path in sorted(self.root.rglob("*.json"))
        }

    def run_command(self, name: str, *args: str) -> str:
        out = StringIO()
        call_command(name, *args, stdout=out)
        return out.getvalue()


class ReshapeLessonCommandTests(ReshapeFolder):
    def reshape(self, keep: str, *args: str) -> str:
        return self.run_command(
            "reshape_lesson", str(self.root / "lessons" / self.NAME), "--keep", keep, *args
        )

    def test_the_lesson_and_both_voices_get_the_new_order(self) -> None:
        out = self.reshape("1,4,2,5")

        self.assertEqual(
            [card["question"] for card in self.read(f"lessons/{self.NAME}")["cards"]],
            ["Question one?", "Question four?", "Question two?", "Question five?"],
        )
        for folder in ("voice", "voice/joe"):
            self.assertEqual(
                [
                    (line["card"], line["say"])
                    for line in self.read(f"{folder}/{self.NAME}")["lines"]
                ],
                [
                    (1, "one opens"),
                    (1, "one right"),
                    (2, "four opens"),
                    (3, "two opens"),
                    (4, "five opens"),
                ],
            )
        self.assertIn("5 → 4 cards", out)
        self.assertIn("Alto: dropped card 3 opens: three opens", out)
        self.assertIn("Joe: dropped card 3 right: three right", out)

    def test_a_lesson_with_reading_is_reordered_by_its_screens(self) -> None:
        self.write_lesson(reading_lesson())
        for folder in ("voice", "voice/joe"):
            self.write_voice(folder, six_screens_lines())

        out = self.reshape("1,3,2,4,6")

        self.assertEqual(
            self.read(f"lessons/{self.NAME}")["cards"],
            [
                heading("a"),
                text("a"),
                example("a"),
                ask("one"),
                heading("b"),
                text("b"),
                ask("two"),
                ask("three"),
            ],
        )
        for folder in ("voice", "voice/joe"):
            self.assertEqual(
                [
                    (line["card"], line["say"])
                    for line in self.read(f"{folder}/{self.NAME}")["lines"]
                ],
                [
                    (1, "screen 1 opens"),
                    (2, "screen 3 opens"),
                    (3, "screen 2 opens"),
                    (4, "screen 4 opens"),
                    (5, "screen 6 opens"),
                ],
            )
        self.assertIn("6 → 5 cards", out)
        self.assertIn("Alto: dropped card 5 opens: screen 5 opens", out)

    def test_reading_without_a_heading_may_not_be_moved_onto_other_reading(self) -> None:
        self.write_lesson([heading("a"), text("a"), ask("one"), text("b"), ask("two")])
        before = self.snapshot()

        with self.assertRaisesMessage(CommandError, "cards 1 and 2 would become one card"):
            self.reshape("1,3,2,4")

        self.assertEqual(self.snapshot(), before)

    def test_a_list_is_checked_against_the_screens_not_the_blocks(self) -> None:
        self.write_lesson(reading_lesson())

        with self.assertRaisesMessage(CommandError, "there is no card 7: the lesson has 6"):
            self.reshape("1,7,6")

    def test_everything_but_the_cards_and_lines_is_left_as_it_was(self) -> None:
        before = self.read(f"lessons/{self.NAME}")

        self.reshape("1,4,2,5")

        after = self.read(f"lessons/{self.NAME}")
        self.assertEqual(
            {key: value for key, value in after.items() if key != "cards"},
            {key: value for key, value in before.items() if key != "cards"},
        )
        self.assertEqual(self.read(f"voice/{self.NAME}")["slug"], "first-voice")

    def test_a_lesson_with_one_tutor_is_still_reshaped(self) -> None:
        (self.root / "voice" / "joe" / self.NAME).unlink()

        out = self.reshape("1,4,2,5")

        self.assertIn("Joe: no voice file", out)
        self.assertEqual(len(self.read(f"lessons/{self.NAME}")["cards"]), 4)
        self.assertEqual(len(self.read(f"voice/{self.NAME}")["lines"]), 5)

    def test_a_faulty_list_is_refused_and_nothing_is_written(self) -> None:
        before = self.snapshot()

        for keep in ("2,5", "1,4", "1,2,2,5", "1,9,5", "1,two,5", ""):
            with self.subTest(keep=keep), self.assertRaises(CommandError):
                self.reshape(keep)

        self.assertEqual(self.snapshot(), before)

    def test_a_dry_run_writes_nothing(self) -> None:
        before = self.snapshot()

        out = self.reshape("1,4,2,5", "--dry-run")

        self.assertIn("5 → 4 cards", out)
        self.assertIn("Dry run: nothing was written.", out)
        self.assertEqual(self.snapshot(), before)

    def test_a_file_that_is_not_a_lesson_is_refused(self) -> None:
        with self.assertRaises(CommandError):
            self.run_command("reshape_lesson", str(self.root / "course.json"), "--keep", "1,2")
        with self.assertRaises(CommandError):
            self.run_command(
                "reshape_lesson", str(self.root / "lessons" / "none.json"), "--keep", "1"
            )


class CheckReshapeCommandTests(ReshapeFolder):
    """The old versions come from ``git show``, stood in for here by a copy of the files."""

    def setUp(self) -> None:
        super().setUp()
        # A lesson as they were before reshaping: more typing than a reshaped one may have.
        self.write(
            "lessons/03-third.json",
            valid_lesson("third", cards=[ask("a"), typed("b", gaps=4), typed("c"), ask("d")]),
        )
        # The command resolves the folder it is given, and a temporary folder is behind a link.
        self.old = {(self.root / name).resolve(): text for name, text in self.snapshot().items()}
        patcher = mock.patch.object(reshape, "old_version", side_effect=self.old_version)
        self.shown = patcher.start()
        self.addCleanup(patcher.stop)

    def old_version(self, base: str, path: Path) -> str | None:
        return self.old.get(path)

    def check(self, *args: str) -> str:
        return self.run_command("check_reshape", str(self.root), *args)

    def reshape(self, keep: str) -> None:
        self.run_command("reshape_lesson", str(self.root / "lessons" / self.NAME), "--keep", keep)

    def test_an_unchanged_course_prints_no_lesson(self) -> None:
        self.assertEqual(self.check().strip(), "Nothing has changed since origin/main.")

    def test_a_lesson_nobody_touched_is_held_to_no_rule(self) -> None:
        self.reshape("1,4,2,5")

        self.assertNotIn("03:", self.check())

    def test_a_touched_lesson_is_held_to_the_typing_rules(self) -> None:
        self.write(
            "lessons/03-third.json",
            valid_lesson("third", cards=[ask("a"), typed("c"), typed("b", gaps=4), ask("d")]),
        )

        with self.assertRaisesMessage(CommandError, "2 problems"):
            self.check()

    def test_a_reshaped_lesson_is_listed_with_its_order(self) -> None:
        self.reshape("1,4,2,5")

        out = self.check()

        self.assertIn("01: 5 → 4 cards, order 1, 4, 2, 5", out)
        self.assertIn("No line has new words.", out)

    def test_a_lesson_with_reading_is_listed_by_its_screens(self) -> None:
        self.write_lesson(reading_lesson())
        for folder in ("voice", "voice/joe"):
            self.write_voice(folder, six_screens_lines())
        self.old = {(self.root / name).resolve(): text for name, text in self.snapshot().items()}
        self.reshape("1,3,2,4,6")

        out = self.check()

        self.assertIn("01: 6 → 5 cards, order 1, 3, 2, 4, 6", out)
        self.assertNotIn("problem", out)
        self.assertIn("No line has new words.", out)

    def test_reading_moved_out_of_its_screen_fails_the_check(self) -> None:
        self.write_lesson(reading_lesson())
        self.old = {(self.root / name).resolve(): text for name, text in self.snapshot().items()}
        cards = reading_lesson()
        cards.insert(2, cards.pop(5))  # the first question, between the text and its example
        self.write_lesson(cards)

        with self.assertRaisesMessage(CommandError, "problem"):
            self.check()

    def test_the_base_to_compare_with_can_be_named(self) -> None:
        self.check("--base", "some-branch")

        self.assertEqual({call.args[0] for call in self.shown.call_args_list}, {"some-branch"})

    def test_a_base_that_git_would_read_as_an_option_is_refused(self) -> None:
        with self.assertRaisesMessage(CommandError, "--base"):
            self.check("--base=--output=somewhere")
        self.shown.assert_not_called()

    def test_a_lesson_that_is_not_on_the_base_is_new(self) -> None:
        self.write("lessons/02-second.json", valid_lesson("second"))

        self.assertIn("02: new", self.check())

    def test_a_reworded_card_fails_the_check(self) -> None:
        cards = five_cards()
        cards[1]["question"] = "A better question?"
        self.write_lesson(cards)

        with self.assertRaisesMessage(CommandError, "1 problem"):
            self.check()

    def test_a_wrong_renumbering_fails_the_check(self) -> None:
        self.reshape("1,4,2,5")
        lines = self.read(f"voice/joe/{self.NAME}")["lines"]
        lines[2]["card"], lines[3]["card"] = 3, 2
        self.write_voice("voice/joe", lines)

        with self.assertRaises(CommandError):
            self.check()

    def test_new_words_are_listed_and_do_not_fail_the_check(self) -> None:
        self.reshape("1,4,2,5")
        lines = self.read(f"voice/joe/{self.NAME}")["lines"]
        lines[2]["say"] = "Now {gap|this one}, said anew"
        self.write_voice("voice/joe", lines)

        out = self.check()

        self.assertIn("Joe, card 2 opens, 23 characters", out)
        self.assertIn("was: four opens", out)
        self.assertIn("now: Now {gap|this one}, said anew", out)
        self.assertIn("Joe: 1 line, 23 characters", out)

    def test_only_the_chapter_asked_for_is_checked(self) -> None:
        cards = five_cards()
        cards[1]["question"] = "A better question?"
        self.write_lesson(cards)

        self.assertEqual(
            self.check("--chapter", "links").strip(), "Nothing has changed since origin/main."
        )

    def test_a_voice_file_that_has_gone_fails_the_check(self) -> None:
        self.reshape("1,4,2,5")
        (self.root / "voice" / "joe" / self.NAME).unlink()

        with self.assertRaises(CommandError):
            self.check()
