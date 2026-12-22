"""Tests for a lesson as a beginner meets it, and for marking a beginner's answers."""

from __future__ import annotations

import io
import json
import re
import tempfile
from pathlib import Path
from typing import Any

from django.conf import settings
from django.core.management import CommandError, call_command
from django.test import SimpleTestCase

from apps.blog.course_import.beginner import learner_parts, mark
from apps.blog.course_import.files import lesson_content_blocks

SAMPLE_LESSONS = Path(settings.BASE_DIR) / "content" / "courses" / "sample-html" / "lessons"

SHOWED = "The app then showed:"


def text(value: str) -> dict[str, Any]:
    return {"type": "text", "value": f"<p>{value}</p>"}


def quiz(**changes: Any) -> dict[str, Any]:
    card: dict[str, Any] = {
        "type": "quiz",
        "question": "Which one?",
        "options": ["first", "second", "third"],
        "correct_answer": 1,
        "explanation": "<p>Because it is.</p>",
        "skill": "s",
    }
    return card | changes


def fill(**changes: Any) -> dict[str, Any]:
    card: dict[str, Any] = {
        "type": "fill_blank_code",
        "language": "html",
        "template": "<{{BLANK_1}}>Hi</{{BLANK_1}}>",
        "solutions": {"1": "h1"},
        "skill": "s",
    }
    return card | changes


def choice(**changes: Any) -> dict[str, Any]:
    card: dict[str, Any] = {
        "type": "multiple_choice_code",
        "language": "html",
        "template": "<{{CHOICE_1}}>",
        "choices": {"1": ["title", "p", "h1"]},
        "solutions": {"1": "p"},
        "skill": "s",
    }
    return card | changes


def tap(**changes: Any) -> dict[str, Any]:
    card: dict[str, Any] = {
        "type": "tap_build_code",
        "language": "html",
        "template": "{{SLOT_1}}Menu</a>",
        "solutions": {"1": ["<a ", "href=", ">"]},
        "distractors": ["src=", "<link "],
        "skill": "s",
    }
    return card | changes


def lesson(*cards: dict[str, Any]) -> dict[str, Any]:
    return {"title": "A lesson", "intro": "<p>What it is.</p>", "cards": list(cards)}


class LearnerPartsTests(SimpleTestCase):
    def test_a_part_ends_at_each_scored_card(self) -> None:
        parts = learner_parts(
            lesson(text("one"), text("two"), quiz(question="Q3?"), text("four"), fill())
        )

        self.assertEqual(len(parts), 3)
        for shown in ("A lesson", "What it is.", "one", "two", "Q3?", "Card 3 (quiz)"):
            self.assertIn(shown, parts[0])
        self.assertNotIn(SHOWED, parts[0])
        self.assertNotIn("four", parts[0])
        self.assertTrue(parts[1].startswith(SHOWED))
        self.assertIn("four", parts[1])
        self.assertIn("Card 5 (fill_blank_code)", parts[1])
        self.assertTrue(parts[2].startswith(SHOWED))
        self.assertNotIn("Q3?", parts[2])

    def test_reading_after_the_last_scored_card_is_in_the_last_part(self) -> None:
        parts = learner_parts(lesson(quiz(), text("goodbye")))

        self.assertEqual(len(parts), 2)
        self.assertNotIn("goodbye", parts[0])
        self.assertIn("goodbye", parts[1])

    def test_answers_never_show_before_they_are_given(self) -> None:
        hidden: dict[str, Any] = {
            "solutions": {"1": "MARK-solution"},
            "alternative_solutions": {"1": ["MARK-alternative"]},
            "ai_hints": {"1": "MARK-hint"},
            "ai_explanations": {"1": "MARK-ai-explanation"},
            "explanation": "MARK-explanation",
            "correct_answer": "MARK-correct",
            "skill": "MARK-skill",
            "a_field_added_later": "MARK-new",
        }
        # What each card shows once solved (parse.ts, QuizStep.tsx), and what only it may name.
        cases: list[tuple[dict[str, Any], list[str], set[str]]] = [
            (fill(**hidden), ["MARK-solution", "MARK-hint"], set()),
            (
                choice(**hidden, choices={"1": ["other", "MARK-solution"]}),
                ["MARK-solution", "MARK-ai-explanation"],
                {"MARK-solution"},  # one of the pieces on offer
            ),
            (
                tap(**(hidden | {"solutions": {"1": ["MARK-solution"]}})),
                ["MARK-solution", "MARK-explanation"],
                {"MARK-solution"},
            ),
            (
                quiz(**(hidden | {"correct_answer": 1})),
                ["1: second", "MARK-explanation"],
                set(),
            ),
        ]
        for card, after, on_offer in cases:
            with self.subTest(card["type"]):
                asking, then = learner_parts(lesson(card))
                self.assertLessEqual(set(re.findall(r"MARK-[a-z-]+", asking)), on_offer)
                for shown in after:
                    self.assertIn(shown, then)
                expected = {shown for shown in after if shown.startswith("MARK")}
                self.assertEqual(set(re.findall(r"MARK-[a-z-]+", then)), expected)

    def test_the_right_answer_does_not_change_the_part_that_asks(self) -> None:
        pairs = [
            (quiz(correct_answer=0), quiz(correct_answer=2)),
            (fill(), fill(solutions={"1": "a much longer answer"})),
            (choice(), choice(solutions={"1": "h1"})),
            (
                tap(),
                tap(solutions={"1": ["<link ", "src=", ">"]}, distractors=["<a ", "href="]),
            ),
        ]
        for one, other in pairs:
            with self.subTest(one["type"]):
                self.assertEqual(learner_parts(lesson(one))[0], learner_parts(lesson(other))[0])

    def test_two_gaps_with_one_answer_do_not_say_so(self) -> None:
        card = choice(
            template="{{CHOICE_1}} {{CHOICE_2}}",
            choices={"1": ["p", "h1"], "2": ["p", "h1"]},
            solutions={"1": "p", "2": "p"},
        )
        other = card | {"solutions": {"1": "p", "2": "h1"}}

        self.assertEqual(learner_parts(lesson(card))[0], learner_parts(lesson(other))[0])

    def test_tap_build_pieces_are_mixed(self) -> None:
        asking = learner_parts(lesson(tap()))[0]

        self.assertIn('- "<a"\n- "<link"\n- ">"\n- "href="\n- "src="', asking)
        self.assertNotIn("distractor", asking.lower())
        self.assertIn("SLOT_1 takes 3 pieces", asking)  # the app draws a hole for each

    def test_pieces_are_shown_as_the_app_shows_them(self) -> None:
        # TokenBank.tsx trims a piece's text, so its spacing tells a learner nothing.
        spaced = tap(solutions={"1": ["<a ", " href=", ">"]}, distractors=["<link", " src="])
        plain = tap(solutions={"1": ["<a", "href=", ">"]}, distractors=["<link ", "src="])
        asking, then = learner_parts(lesson(spaced))

        self.assertEqual(asking, learner_parts(lesson(plain))[0])
        self.assertNotIn("spaces included", asking)
        self.assertIn("<a  href=>Menu</a>", then)  # the finished code keeps its spaces

        self.assertEqual(
            learner_parts(lesson(choice(choices={"1": [" title", "p", "h1 "]})))[0],
            learner_parts(lesson(choice()))[0],
        )

    def test_pieces_that_look_the_same_are_refused(self) -> None:
        for card in (
            tap(distractors=["<a", "src="]),
            choice(choices={"1": ["p", "p ", "h1"]}),
        ):
            with self.subTest(card["type"]), self.assertRaisesMessage(ValueError, "look the same"):
                learner_parts(lesson(card))
        # The same piece twice is fine: the app takes either.
        learner_parts(lesson(tap(distractors=["<a ", "src="])))

    def test_the_order_of_choices_does_not_show(self) -> None:
        card = choice(
            template="<{{CHOICE_1}} {{CHOICE_2}}>",
            choices={"1": ["a", "link"], "2": ["href", "src"]},
            solutions={"1": "a", "2": "href"},
        )
        other = card | {"choices": {"1": ["link", "a"], "2": ["src", "href"]}}
        asking = learner_parts(lesson(card))[0]

        self.assertIn('- "a"\n- "href"\n- "link"\n- "src"', asking)
        self.assertEqual(asking, learner_parts(lesson(other))[0])

    def test_choices_are_mixed_and_options_are_in_order(self) -> None:
        self.assertIn("0. first\n1. second\n2. third", learner_parts(lesson(quiz()))[0])
        self.assertIn('- "h1"\n- "p"\n- "title"', learner_parts(lesson(choice()))[0])

    def test_rich_text_is_readable(self) -> None:
        card = {
            "type": "text",
            "value": "<p>Use <code>&lt;h1&gt;</code>\nfor a <b>title</b>.</p>"
            "<ul><li>one</li><li>two</li></ul><ol><li>first</li><li>second</li></ol>"
            '<p>See <a href="https://example.com/x">this</a> &amp; that.</p>',
        }
        part = learner_parts(lesson(card, quiz()))[0]

        self.assertIn("Use `<h1>` for a **title**.", part)
        self.assertIn("- one\n- two", part)
        self.assertIn("1. first\n2. second", part)
        self.assertIn("See [this](https://example.com/x) & that.", part)
        self.assertNotIn("<p>", part)
        self.assertNotIn("&lt;", part)

    def test_code_and_gaps_are_shown_as_written(self) -> None:
        asking, then = learner_parts(lesson(fill(expected_output="Hi\n")))

        self.assertIn("```html\n<{{BLANK_1}}>Hi</{{BLANK_1}}>\n```", asking)
        self.assertIn("It should print:\n\n```\nHi\n```", asking)
        self.assertIn("<h1>Hi</h1>", then)

    def test_every_lesson_card_type_has_a_view(self) -> None:
        cards: dict[str, dict[str, Any]] = {
            "text": text("words"),
            "heading": {"type": "heading", "value": "A heading"},
            "code_example": {
                "type": "code_example",
                "language": "html",
                "code": "<p>",
                "explanation": "<p>Said.</p>",
            },
            "interactive_exercise": {
                "type": "interactive_exercise",
                "title": "Try",
                "instructions": "<p>Do it.</p>",
                "solution": "MARK-solution",
                "hints": ["look up"],
            },
            "video": {"type": "video", "title": "Film", "video_url": "https://example.com/v"},
            "callout": {"type": "callout", "value": {"type": "tip", "text": "<p>Tip text</p>"}},
            "runnable_code_example": {
                "type": "runnable_code_example",
                "language": "python",
                "code": "print(1)",
                "mock_output": "1",
            },
            "concept_card": {"type": "concept_card", "lesson": "slug-x", "title": "Links move"},
            "quiz": quiz(),
            "fill_blank_code": fill(),
            "multiple_choice_code": choice(),
            "tap_build_code": tap(),
        }
        self.assertEqual(set(cards), set(lesson_content_blocks()))

        whole = "\n".join(learner_parts(lesson(*cards.values())))

        for shown in ("words", "A heading", "Said.", "Do it.", "Film", "Tip text", "Links move"):
            self.assertIn(shown, whole)
        self.assertIn("cannot watch", whole)
        self.assertNotIn("MARK-solution", whole)
        self.assertNotIn("slug-x", whole)

    def test_an_unknown_card_type_is_refused(self) -> None:
        with self.assertRaisesMessage(ValueError, "card 2 (riddle)") as caught:
            learner_parts(lesson(text("x"), {"type": "riddle", "secret": "MARK"}))
        self.assertNotIn("MARK", str(caught.exception))

    def test_a_card_the_app_cannot_show_is_refused(self) -> None:
        broken = [
            quiz(correct_answer=3),
            quiz(correct_answer=True),
            fill(solutions={"2": "p"}),
            fill(template="no gap"),
            choice(solutions={"1": "div"}),
            choice(choices={}),
            tap(solutions={"1": []}),
            tap(distractors=[" "]),
            tap(distractors="src="),
        ]
        for card in broken:
            with self.subTest(card=card), self.assertRaisesMessage(ValueError, "card 1 ("):
                learner_parts(lesson(card))

    def test_puzzle_fields_written_as_json_text_work(self) -> None:
        card = tap(solutions='{"1": ["<a ", ">"]}', distractors='["src="]')

        self.assertIn('"src="', learner_parts(lesson(card))[0])
        self.assertEqual(mark(lesson(card), {"1": {"1": ["<a ", ">"]}}), [])

    def test_a_pool_file_works(self) -> None:
        pool = {"cards": [quiz(question="First?"), fill()]}
        parts = learner_parts(pool)

        self.assertEqual(len(parts), 3)
        self.assertIn("Card 1 (quiz)", parts[0])
        self.assertIn("First?", parts[0])
        self.assertEqual(mark(pool, {"1": 1, "2": {"1": "h1"}}), [])


class MarkTests(SimpleTestCase):
    def test_mark_follows_the_app(self) -> None:
        typed = lesson(fill(solutions={"1": " h1 "}, alternative_solutions={"1": ["H1", 1]}))
        for given in ("h1", "  h1\n", "H1", "1"):
            with self.subTest(given=given):
                self.assertEqual(mark(typed, {"1": {"1": given}}), [])
        lower = lesson(fill())
        self.assertEqual(len(mark(lower, {"1": {"1": "H1"}})), 1)

        built = lesson(tap())
        self.assertEqual(mark(built, {"1": {"1": ["<a ", "href=", ">"]}}), [])
        for tokens in (
            ["href=", "<a ", ">"],
            ["<a", "href="],
            ["<a ", "href="],
            ["<a ", "href=", ">", ">"],
        ):
            with self.subTest(tokens=tokens):
                self.assertEqual(len(mark(built, {"1": {"1": tokens}})), 1)

        # Pieces are shown trimmed, so an answer may leave their spaces out.
        self.assertEqual(mark(built, {"1": {"1": ["<a", "href=", ">"]}}), [])
        spaced = lesson(choice(choices={"1": [" p ", "h1"]}, solutions={"1": " p "}))
        for given in ("p", " p "):
            with self.subTest(choice=given):
                self.assertEqual(mark(spaced, {"1": {"1": given}}), [])
        self.assertEqual(len(mark(spaced, {"1": {"1": "h1"}})), 1)

        self.assertEqual(mark(lesson(choice()), {"1": {"1": "p"}}), [])
        self.assertEqual(
            mark(lesson(choice()), {"1": {"1": "h1"}}),
            ['card 1 (multiple_choice_code): CHOICE_1: answered "h1"; the right answer is "p"'],
        )
        self.assertEqual(mark(lesson(quiz()), {"1": 1}), [])
        self.assertEqual(
            mark(lesson(quiz()), {"1": 0}), ["card 1 (quiz): answered 0; the right answer is 1"]
        )

    def test_mark_names_every_accepted_answer(self) -> None:
        data = lesson(fill(alternative_solutions={"1": ["H1"]}))
        self.assertEqual(
            mark(data, {"1": {"1": "p"}}),
            [
                'card 1 (fill_blank_code): BLANK_1: answered "p"; '
                'the right answer is "h1" or "H1"'
            ],
        )

    def test_mark_reports_a_missing_answer(self) -> None:
        data = lesson(text("a"), text("b"), fill(template="{{BLANK_1}}{{BLANK_2}}"), quiz())
        data["cards"][2]["solutions"] = {"1": "a", "2": "b"}

        self.assertEqual(
            mark(data, {"3": {"1": "a", "2": " "}}),
            ["card 3 (fill_blank_code): BLANK_2: no answer", "card 4 (quiz): no answer"],
        )
        self.assertEqual(mark(data, {"4": 1, "3": {}}), ["card 3 (fill_blank_code): no answer"])

    def test_mark_reports_an_answer_it_cannot_use(self) -> None:
        data = lesson(text("a"), quiz(), fill(), tap())
        right: dict[str, Any] = {"2": 1, "3": {"1": "h1"}, "4": {"1": ["<a ", "href=", ">"]}}
        self.assertEqual(mark(data, right), [])
        cases: list[tuple[dict[str, Any], str]] = [
            ({"1": 0}, "card 1 (text): not a scored card"),
            ({"9": 0}, "card 9: no such card"),
            ({"two": 0}, "'two' is not a card position"),
            ({"2": "1"}, "card 2 (quiz): the answer must be an option's number"),
            ({"2": True}, "card 2 (quiz): the answer must be an option's number"),
            ({"3": "h1"}, "card 3 (fill_blank_code): the answer must be an object"),
            ({"3": {"1": ["h1"]}}, "card 3 (fill_blank_code): BLANK_1: the answer must be text"),
            ({"3": {"1": "h1", "2": "x"}}, "card 3 (fill_blank_code): there is no BLANK_2"),
            ({"4": {"1": "<a "}}, "card 4 (tap_build_code): SLOT_1: the answer must be a list"),
            ({"4": {"1": [1]}}, "card 4 (tap_build_code): SLOT_1: the answer must be a list"),
        ]
        for change, line in cases:
            with self.subTest(change=change):
                lines = mark(data, right | change)
                self.assertEqual(len(lines), 1, lines)
                self.assertTrue(lines[0].startswith(line), lines)


class BeginnerViewCommandTests(SimpleTestCase):
    def setUp(self) -> None:
        super().setUp()
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.out = io.StringIO()

    def write(self, name: str, data: Any) -> Path:
        path = self.root / name
        path.write_text(json.dumps(data), encoding="utf-8")
        return path

    def run_command(self, path: Path, *args: str) -> None:
        call_command("beginner_view", str(path), *args, stdout=self.out)

    def test_out_writes_the_parts(self) -> None:
        target = self.root / "new" / "parts"
        path = self.write("lesson.json", lesson(quiz(), fill()))

        self.run_command(path, "--out", str(target))

        names = sorted(p.name for p in target.iterdir())
        self.assertEqual(names, ["part-01.md", "part-02.md", "part-03.md"])
        parts = [(target / name).read_text(encoding="utf-8").strip() for name in names]
        self.assertEqual(parts, learner_parts(lesson(quiz(), fill())))
        self.assertNotIn("lesson.json", "".join(parts))

    def test_out_refuses_a_folder_with_parts(self) -> None:
        path = self.write("lesson.json", lesson(quiz()))
        stale = self.root / "part-07.md"
        stale.write_text("old")

        with self.assertRaisesMessage(CommandError, "already has part files"):
            self.run_command(path, "--out", str(self.root))

        self.assertEqual([p.name for p in self.root.glob("part-*.md")], ["part-07.md"])

    def test_mark_prints_the_lines_and_exits_1(self) -> None:
        path = self.write("lesson.json", lesson(quiz(), fill()))
        answers = self.write("answers.json", {"1": 0})

        with self.assertRaises(SystemExit) as caught:
            self.run_command(path, "--mark", str(answers))

        self.assertEqual(caught.exception.code, 1)
        self.assertEqual(
            self.out.getvalue().splitlines(),
            [
                "card 1 (quiz): answered 0; the right answer is 1",
                "card 2 (fill_blank_code): no answer",
            ],
        )

    def test_mark_passes_right_answers(self) -> None:
        path = self.write("lesson.json", lesson(quiz()))

        self.run_command(path, "--mark", str(self.write("answers.json", {"1": 1})))

        self.assertEqual(self.out.getvalue().strip(), "Every answer is right.")

    def test_one_of_out_and_mark_is_required(self) -> None:
        path = self.write("lesson.json", lesson(quiz()))
        for args in ([], ["--out", "x", "--mark", "y"]):
            with self.subTest(args=args), self.assertRaises(CommandError):
                self.run_command(path, *args)

    def test_a_file_with_problems_is_refused(self) -> None:
        good = self.write("lesson.json", lesson(quiz()))
        target = self.root / "parts"
        cases: list[tuple[Path, str]] = [
            (self.root / "nowhere.json", "file not found"),
            (self.write("list.json", [1]), "must hold one JSON object"),
            (self.write("none.json", {"title": "x"}), "missing 'cards'"),
            (self.write("empty.json", {"cards": []}), "no cards"),
            (self.write("odd.json", {"cards": [quiz(), 3]}), "card 2: a card must be an object"),
            (self.write("typo.json", {"cards": [quiz(hint="x")]}), "unknown field 'hint'"),
        ]
        for path, message in cases:
            with self.subTest(message), self.assertRaisesMessage(CommandError, message):
                self.run_command(path, "--out", str(target))
        self.assertFalse(target.exists())
        with self.assertRaisesMessage(CommandError, "must hold one JSON object"):
            self.run_command(good, "--mark", str(self.write("answers.json", [1])))

    def test_the_sample_lessons_have_parts(self) -> None:
        for path in sorted(SAMPLE_LESSONS.glob("*.json")):
            with self.subTest(path.name):
                target = self.root / path.stem
                self.run_command(path, "--out", str(target))
                self.assertEqual(len(list(target.glob("part-*.md"))), 3)
