"""Tests for reading and checking a course folder."""

import json
import tempfile
from pathlib import Path
from typing import Any

from django.conf import settings
from django.test import SimpleTestCase

from apps.blog.course_import.files import Problem, read_course
from apps.users.models import UserProfile

# Checked against parse.ts and the Wagtail editor's rules too (parse.test.ts, test_puzzle_rules.py).
PUZZLE_EXAMPLES = Path(settings.BASE_DIR) / "frontend/src/components/puzzle/puzzle-examples.json"


def valid_course() -> dict[str, Any]:
    return {
        "slug": "html-basics",
        "course_code": "HTML101",
        "title": "HTML basics",
        "short_description": "Learn HTML.",
        "detailed_description": "<p>All about <b>HTML</b>.</p>",
        "difficulty_level": "beginner",
        "estimated_duration": "2 hours",
        "is_free": True,
        "chapters": [
            {
                "key": "tags",
                "title": "Tags",
                "description": "What tags are",
                "skills": [{"slug": "tags-basic", "name": "Basic tags", "description": "d"}],
            },
            {"key": "links", "title": "Links", "description": "", "skills": []},
        ],
    }


def valid_lesson(slug: str = "first", **changes: Any) -> dict[str, Any]:
    lesson: dict[str, Any] = {
        "slug": slug,
        "title": f"Lesson {slug}",
        "intro": "<p>Intro</p>",
        "chapter": "tags",
        "is_chapter_quiz": False,
        "estimated_duration": "10 minutes",
        "cards": [{"type": "text", "value": "<p>Hello</p>"}],
    }
    lesson.update(changes)
    return lesson


def welcome_screens() -> list[dict[str, Any]]:
    """One screen with each extra, and one with words only."""
    return [
        {"title": "Hello", "text": ["First."], "pictures": ["robot", "orb"]},
        {
            "title": "What you will make",
            "example": {"before": "Plain", "after": "<p><b>Rich</b></p>", "label": "A page"},
            "more_text": ["Below."],
        },
        {"title": "What we will cover", "chapters": True},
        {"title": "How it works", "points": [{"title": "Stop", "text": "Any time."}]},
        {
            "title": "Who you will meet",
            "people": [{"name": "Sam", "picture": "joe", "line": "bakes"}],
        },
        {"title": "Ready", "text": ["Go."]},
    ]


class ReadCourseTests(SimpleTestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def write(self, name: str, data: Any) -> None:
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(data if isinstance(data, str) else json.dumps(data), encoding="utf-8")

    def write_course(self, course: dict[str, Any] | None = None) -> None:
        self.write("course.json", valid_course() if course is None else course)

    def problems_for(self, path: str) -> list[Problem]:
        _, _, problems = read_course(self.root)
        return [p for p in problems if p.path == path]

    def read_welcome(self, welcome: Any) -> tuple[list[Any] | None, list[Problem]]:
        course = valid_course()
        course["welcome"] = welcome
        self.write_course(course)
        spec, _, _ = read_course(self.root)
        problems = self.problems_for("course.json")
        return (None if spec is None else spec.welcome), problems

    def assert_one_welcome_problem(self, screen: Any, message: str, part: str = "") -> None:
        """A bad second screen is reported once, under its number."""
        stored, problems = self.read_welcome([{"title": "Fine", "text": ["a"]}, screen])
        self.assertIsNone(stored)
        self.assertEqual(
            [(p.where, p.message) for p in problems], [(f"welcome screen 2{part}", message)]
        )

    def test_reads_every_welcome_extra_unchanged(self) -> None:
        stored, problems = self.read_welcome(welcome_screens())
        self.assertEqual(problems, [])
        self.assertEqual(stored, welcome_screens())

    def test_a_course_without_a_welcome_has_an_empty_one(self) -> None:
        self.write_course()
        spec, _, _ = read_course(self.root)
        assert spec is not None
        self.assertEqual(spec.welcome, [])

    def test_a_changed_welcome_changes_the_course_hash(self) -> None:
        hashes = []
        for title in ("One", "Two"):
            course = valid_course()
            course["welcome"] = [{"title": title, "chapters": True}]
            self.write_course(course)
            spec, _, _ = read_course(self.root)
            assert spec is not None
            hashes.append(spec.source_hash)
        self.assertNotEqual(*hashes)

    def test_welcome_must_be_a_list(self) -> None:
        _, problems = self.read_welcome({"title": "Hello"})
        self.assertEqual(
            [(p.where, p.message) for p in problems], [("", "'welcome' must be a list")]
        )

    def test_a_welcome_has_at_most_eight_screens(self) -> None:
        screen = {"title": "Hello", "chapters": True}
        stored, problems = self.read_welcome([screen] * 8)
        self.assertEqual((len(stored or []), problems), (8, []))
        _, problems = self.read_welcome([screen] * 10)
        self.assertEqual(
            [(p.where, p.message) for p in problems],
            [("welcome screen 9", "a course has at most 8 welcome screens")],
        )

    def test_a_bad_welcome_screen_is_one_problem(self) -> None:
        long = "x" * 401
        ids = ", ".join(value for value, _name in UserProfile.TUTOR_CHOICES)
        cases: list[tuple[Any, str]] = [
            ("Hello", "a screen must be an object"),
            ({"text": ["a"]}, "missing 'title'"),
            ({"title": "x" * 81, "text": ["a"]}, "'title' is 81 characters; the limit is 80"),
            ({"title": "T", "pictrues": ["robot"]}, "unknown key 'pictrues'"),
            (
                {"title": "T", "chapters": True, "pictures": ["nobody"]},
                "a screen has one of pictures, example, chapters, points, people; "
                "this one has pictures and chapters",
            ),
            (
                {"title": "T", "pictures": ["nobody"]},
                f"unknown picture 'nobody'; the pictures are {ids}",
            ),
            ({"title": "T", "pictures": []}, "'pictures' must have 1 to 6 items"),
            ({"title": "T", "pictures": ["orb"] * 7}, "'pictures' must have 1 to 6 items"),
            ({"title": "T", "chapters": False}, "'chapters' must be true"),
            ({"title": "T"}, "a screen needs text, more_text or an extra"),
            ({"title": "T", "text": []}, "a screen needs text, more_text or an extra"),
            ({"title": "T", "text": "a"}, "'text' must be a list"),
            ({"title": "T", "text": [long]}, "text[0] is 401 characters; the limit is 400"),
            ({"title": "T", "more_text": ["a", " "]}, "more_text[1] is empty"),
            ({"title": "T", "more_text": [3]}, "more_text[0] must be text"),
            ({"title": "T", "example": "a"}, "'example' must be an object"),
            ({"title": "T", "points": []}, "'points' must have 1 to 4 items"),
            (
                {"title": "T", "points": [{"title": "a", "text": "b"}] * 5},
                "'points' must have 1 to 4 items",
            ),
            ({"title": "T", "points": ["a"]}, "points[0] must be an object"),
            (
                {"title": "T", "people": [{"name": "a", "picture": "orb", "line": "b"}] * 7},
                "'people' must have 1 to 6 items",
            ),
        ]
        nested: list[tuple[Any, str, str]] = [
            (
                {"title": "T", "example": {"before": "a", "after": "<p>b</p>"}},
                "missing 'label'",
                ", example",
            ),
            (
                {
                    "title": "T",
                    "example": {"before": "a", "after": "<p>b</p>", "label": "c", "alt": "d"},
                },
                "unknown key 'alt'",
                ", example",
            ),
            (
                {"title": "T", "example": {"before": "a", "after": "<div>b</div>", "label": "c"}},
                "after: <div> is not allowed in rich text",
                ", example",
            ),
            ({"title": "T", "points": [{"title": "a"}]}, "missing 'text'", ", point 1"),
            (
                {"title": "T", "points": [{"title": "a", "text": "b", "icon": "c"}]},
                "unknown key 'icon'",
                ", point 1",
            ),
            (
                {"title": "T", "people": [{"name": "a", "picture": "x", "line": "b"}]},
                f"unknown picture 'x'; the pictures are {ids}",
                ", person 1",
            ),
            (
                {"title": "T", "people": [{"name": "a", "line": "b"}]},
                "missing 'picture'",
                ", person 1",
            ),
        ]
        for screen, message, part in [(s, m, "") for s, m in cases] + nested:
            with self.subTest(message=message, screen=screen):
                self.assert_one_welcome_problem(screen, message, part)

    def test_reads_a_valid_course_and_orders_lessons_by_prefix(self) -> None:
        self.write_course()
        self.write("lessons/10-a.json", valid_lesson("a"))
        self.write("lessons/02-b.json", valid_lesson("b", chapter="links"))
        course, lessons, problems = read_course(self.root)
        self.assertEqual(problems, [])
        assert course is not None
        self.assertEqual(course.slug, "html-basics")
        self.assertEqual(course.course_code, "HTML101")
        self.assertTrue(course.is_free)
        self.assertEqual([c.key for c in course.chapters], ["tags", "links"])
        self.assertEqual(course.chapters[0].skills[0].slug, "tags-basic")
        self.assertEqual(len(course.source_hash), 64)
        self.assertEqual([(le.number, le.slug) for le in lessons], [(2, "b"), (10, "a")])
        self.assertEqual(lessons[0].source, "lessons/02-b.json")
        self.assertEqual(lessons[0].chapter, "links")
        self.assertEqual(lessons[0].cards, [{"type": "text", "value": "<p>Hello</p>"}])

    def test_lesson_intro_is_required(self) -> None:
        self.write_course()
        missing = valid_lesson("a")
        del missing["intro"]
        self.write("lessons/01-a.json", missing)
        self.write("lessons/02-b.json", valid_lesson("b", intro=""))
        a = self.problems_for("lessons/01-a.json")
        b = self.problems_for("lessons/02-b.json")
        self.assertEqual([p.message for p in a], ["missing 'intro'"])
        self.assertEqual([p.message for p in b], ["'intro' is empty"])

    def test_struct_cards_become_raw_stream_values(self) -> None:
        self.write_course()
        quiz = {
            "type": "quiz",
            "question": "Which?",
            "options": ["a", "b"],
            "correct_answer": 1,
            "explanation": "<p>Because</p>",
        }
        callout = {"type": "callout", "value": {"type": "tip", "text": "<p>Tip</p>"}}
        self.write("lessons/01-a.json", valid_lesson("a", cards=[quiz, callout]))
        _, lessons, problems = read_course(self.root)
        self.assertEqual(problems, [])
        self.assertEqual(
            lessons[0].cards,
            [
                {
                    "type": "quiz",
                    "value": {
                        "question": "Which?",
                        "options": ["a", "b"],
                        "correct_answer": 1,
                        "explanation": "<p>Because</p>",
                    },
                },
                {"type": "callout", "value": {"type": "tip", "text": "<p>Tip</p>"}},
            ],
        )

    def test_json_text_fields_are_serialised(self) -> None:
        self.write_course()
        card = {
            "type": "fill_blank_code",
            "language": "html",
            "template": "{{BLANK_1}}",
            "solutions": {"1": "<p>"},
            "alternative_solutions": {"1": ["<P>"]},
            "ai_hints": {"1": "hint"},
        }
        self.write("lessons/01-a.json", valid_lesson("a", cards=[card]))
        _, lessons, problems = read_course(self.root)
        self.assertEqual(problems, [])
        value = lessons[0].cards[0]["value"]
        self.assertEqual(value["solutions"], '{"1": "<p>"}')
        self.assertEqual(value["alternative_solutions"], '{"1": ["<P>"]}')
        self.assertEqual(value["ai_hints"], '{"1": "hint"}')
        self.assertEqual(value["template"], "{{BLANK_1}}")

    def test_reports_every_problem_in_one_pass(self) -> None:
        course = valid_course()
        del course["course_code"]
        self.write_course(course)
        self.write(
            "lessons/01-a.json",
            valid_lesson("a", cards=[{"type": "nonsense", "value": "x"}], chapter="nope"),
        )
        self.write("lessons/intro.json", valid_lesson("intro"))
        course_spec, _, problems = read_course(self.root)
        self.assertIsNone(course_spec)
        self.assertTrue(
            any(p.path == "course.json" and "course_code" in p.message for p in problems)
        )
        card = [p for p in problems if p.path == "lessons/01-a.json" and "nonsense" in p.message]
        self.assertEqual(len(card), 1)
        self.assertEqual(card[0].where, "card 1 (nonsense)")
        self.assertTrue(
            any(p.path == "lessons/01-a.json" and "nope" in p.message for p in problems)
        )
        self.assertTrue(any(p.path == "lessons/intro.json" for p in problems))
        self.assertEqual(len(problems), 4)
        self.assertEqual(str(card[0]), f"lessons/01-a.json: card 1 (nonsense): {card[0].message}")

    def test_refuses_disallowed_rich_text(self) -> None:
        self.write_course()
        cards = [
            {"type": "text", "value": "<p>ok</p><script>alert(1)</script>"},
            {"type": "text", "value": '<p class="x">styled</p>'},
            {"type": "text", "value": '<p><a href="javascript:x">go</a></p>'},
            {"type": "callout", "value": {"type": "tip", "text": "<img src=x>"}},
            {"type": "text", "value": '<p><a href="https://example.com">fine</a></p>'},
        ]
        self.write("lessons/01-a.json", valid_lesson("a", cards=cards))
        _, lessons, problems = read_course(self.root)
        self.assertEqual(lessons, [])
        self.assertEqual(
            sorted(p.where for p in problems),
            ["card 1 (text)", "card 2 (text)", "card 3 (text)", "card 4 (callout)"],
        )

    def test_refuses_disallowed_rich_text_in_intro_and_description(self) -> None:
        course = valid_course()
        course["detailed_description"] = "<div>x</div>"
        self.write_course(course)
        self.write("lessons/01-a.json", valid_lesson("a", intro="<h1>x</h1>"))
        self.assertEqual(len(self.problems_for("course.json")), 1)
        self.assertEqual(len(self.problems_for("lessons/01-a.json")), 1)

    def test_refuses_duplicate_chapter_keys_skill_slugs_and_lesson_slugs(self) -> None:
        course = valid_course()
        course["chapters"][1]["key"] = "tags"
        course["chapters"][1]["skills"] = [{"slug": "tags-basic", "name": "Again"}]
        self.write_course(course)
        self.write("lessons/01-a.json", valid_lesson("same"))
        self.write("lessons/02-b.json", valid_lesson("same"))
        self.write("lessons/02-c.json", valid_lesson("other"))
        _, _, problems = read_course(self.root)
        messages = [str(p) for p in problems]
        self.assertTrue(any("chapter key" in m and "tags" in m for m in messages), messages)
        self.assertTrue(any("skill slug" in m and "tags-basic" in m for m in messages), messages)
        self.assertTrue(any("lesson slug" in m and "same" in m for m in messages), messages)
        self.assertTrue(any("lesson number 2" in m for m in messages), messages)

    def test_refuses_invalid_json_with_line_number(self) -> None:
        self.write("course.json", '{\n  "slug": "x",\n  oops\n}')
        problems = self.problems_for("course.json")
        self.assertEqual(len(problems), 1)
        self.assertIn("line 3", problems[0].message)

    def assert_nul_problems(self, path: str, expected: list[str]) -> None:
        """The file's only problems are its NUL characters, none printed as it is."""
        shown = [str(problem) for problem in self.problems_for(path)]
        end = r" has a NUL character (\u0000), which cannot be stored"
        self.assertEqual(shown, [f"{path}: {place}{end}" for place in expected])
        self.assertNotIn("\x00", "".join(shown))

    def test_a_nul_character_in_the_course_file_is_a_problem(self) -> None:
        course = valid_course()
        course["title"] = "HTML\x00 basics"
        course["detailed_description"] = "<p\x00>x</p>"
        course["chapters"][0]["key"] = "ta\x00gs"
        course["chapters"][0]["skills"][0]["name"] = "\x00"
        course["welcome"] = welcome_screens()
        course["welcome"][0]["text"] = ["First.", "Sec\x00ond."]
        course["welcome"][1]["example"]["label"] = "A\x00"
        course["welcome"][3]["points"][0]["title"] = "St\x00op"
        course["welcome"][4]["people"][0]["line"] = "b\x00akes"
        course["welcome"][0]["pictures"][1] = "or\x00b"
        self.write_course(course)
        self.write("lessons/01-a.json", valid_lesson("a", chapter="nope"))
        self.assert_nul_problems(
            "course.json",
            [
                "'title'",
                "'detailed_description'",
                "chapter 1: 'key'",
                "chapter 1, skill 1: 'name'",
                "welcome screen 1: text[1]",
                "welcome screen 1: pictures[1]",
                "welcome screen 2, example: 'label'",
                "welcome screen 4, point 1: 'title'",
                "welcome screen 5, person 1: 'line'",
            ],
        )
        self.assertEqual(self.problems_for("lessons/01-a.json"), [])

    def test_a_nul_character_in_a_lesson_is_a_problem(self) -> None:
        self.write_course()
        cards: list[Any] = [
            {"type": "te\x00xt", "value": "<p>Hello</p>"},
            {"type": "callout", "value": {"type": "tip", "text": "<p>\x00</p>"}},
            {"type": "quiz", "question": "q", "options": ["a", "b\x00"], "correct_answer": 0},
            {
                "type": "fill_blank_code",
                "language": "html",
                "template": "{{BLANK_1}}",
                "solutions": {"1": "p\x00"},
                "alternative_solutions": {"1": ["P", "\x00P"]},
            },
            "\x00",
            ["\x00"],
        ]
        self.write("lessons/01-a.json", valid_lesson("a", intro="<p>\x00</p>", cards=cards))
        self.assert_nul_problems(
            "lessons/01-a.json",
            [
                "'intro'",
                "card 1: 'type'",
                "card 2 (callout): value.text",
                "card 3 (quiz): options[1]",
                "card 4 (fill_blank_code): solutions.1",
                "card 4 (fill_blank_code): alternative_solutions.1[1]",
                "cards[4]",
                "card 6: [0]",
            ],
        )

    def test_a_nul_character_in_a_key_is_a_problem(self) -> None:
        self.write_course()
        card = {"type": "quiz", "que\x00stion": "q", "options": {"\x001": ["\x00"]}}
        self.write("lessons/01-a.json", valid_lesson("a", cards=[card], **{"ti\x00tle": "x"}))
        self.assert_nul_problems(
            "lessons/01-a.json",
            [
                r"card 1 (quiz): the key 'que\u0000stion'",
                r"card 1 (quiz): the key options.'\u00001'",
                r"card 1 (quiz): options.'\u00001'[0]",
                r"the key 'ti\u0000tle'",
            ],
        )

    def test_unknown_keys_are_problems(self) -> None:
        course = valid_course()
        course["difficulty"] = "x"
        course["chapters"][0]["titel"] = "typo"
        self.write_course(course)
        card = {"type": "quiz", "question": "q", "options": ["a"], "correct_answer": 0, "oops": 1}
        self.write("lessons/01-a.json", valid_lesson("a", cards=[card], extra=1))
        self.assertEqual(len(self.problems_for("course.json")), 2)
        lesson_problems = self.problems_for("lessons/01-a.json")
        self.assertEqual(len(lesson_problems), 2)
        self.assertIn("oops", " ".join(p.message for p in lesson_problems))

    def puzzle_problems(self, card_type: str, **fields: Any) -> list[str]:
        """What a lesson holding one puzzle with these fields is told."""
        self.write_course()
        card = {"type": card_type, "language": "html", **fields}
        self.write("lessons/01-a.json", valid_lesson("a", cards=[card]))
        _, _, problems = read_course(self.root)
        prefix = f"lessons/01-a.json: card 1 ({card_type}): "
        return [str(problem).removeprefix(prefix) for problem in problems]

    def test_the_examples_shared_with_the_app(self) -> None:
        for example in json.loads(PUZZLE_EXAMPLES.read_text(encoding="utf-8")):
            with self.subTest(example["name"]):
                problems = self.puzzle_problems(example["card_type"], **example["fields"])
                self.assertEqual(problems == [], example["shown"], problems)

    def test_every_leftover_placeholder_is_a_problem(self) -> None:
        self.assertEqual(
            self.puzzle_problems(
                "fill_blank_code", template="{{BLANK_1}} {{x}} {{SLOT_1}}", solutions={"1": "p"}
            ),
            [
                "{{x}} in the template is not one of its BLANK placeholders",
                "{{SLOT_1}} in the template is not one of its BLANK placeholders",
            ],
        )

    def test_pieces_that_look_the_same_are_a_problem(self) -> None:
        self.assertEqual(
            self.puzzle_problems(
                "tap_build_code",
                template="{{SLOT_1}}",
                solutions={"1": ["<a ", "href="]},
                distractors=["<a", " href="],
            ),
            [
                'the pieces "<a " and "<a" look the same to the learner',
                'the pieces "href=" and " href=" look the same to the learner',
            ],
        )

    def test_a_blank_without_an_answer_is_a_problem(self) -> None:
        problems = self.puzzle_problems(
            "fill_blank_code", template="{{BLANK_1}} {{BLANK_2}}", solutions={"1": "p"}
        )
        self.assertEqual(problems, ["BLANK_2 has no answer in solutions"])

    def test_an_answer_without_a_blank_is_a_problem(self) -> None:
        problems = self.puzzle_problems(
            "fill_blank_code", template="{{BLANK_1}}", solutions={"1": "p", "2": "a"}
        )
        self.assertEqual(
            problems, ["solutions has an answer for 2, but the template has no BLANK_2"]
        )

    def test_choice_blanks_need_an_answer_and_choices(self) -> None:
        problems = self.puzzle_problems(
            "multiple_choice_code",
            template="{{CHOICE_1}} {{CHOICE_2}}",
            solutions={"1": "p", "3": "a"},
            choices={"1": ["p"]},
        )
        self.assertEqual(
            problems,
            [
                "CHOICE_2 has no answer in solutions",
                "solutions has an answer for 3, but the template has no CHOICE_3",
                "CHOICE_2 has no entry in choices",
            ],
        )

    def test_tap_build_blanks_are_slots(self) -> None:
        # A BLANK_ placeholder is not a gap of a tap-to-build puzzle.
        problems = self.puzzle_problems(
            "tap_build_code", template="{{SLOT_1}} {{BLANK_2}}", solutions={"2": ["a"]}
        )
        self.assertEqual(
            problems,
            [
                "{{BLANK_2}} in the template is not one of its SLOT placeholders",
                "SLOT_1 has no answer in solutions",
                "solutions has an answer for 2, but the template has no SLOT_2",
            ],
        )

    def test_matching_puzzles_pass(self) -> None:
        # One blank used twice is one blank; fields written as JSON text are read too.
        for card_type, fields in (
            ("fill_blank_code", {"template": "{{BLANK_1}}{{BLANK_1}}", "solutions": '{"1": "p"}'}),
            (
                "multiple_choice_code",
                {"template": "{{CHOICE_1}}", "solutions": {"1": "p"}, "choices": '{"1": ["p"]}'},
            ),
            ("tap_build_code", {"template": "{{SLOT_1}}", "solutions": {"1": ["a"]}}),
        ):
            with self.subTest(card_type):
                self.assertEqual(self.puzzle_problems(card_type, **fields), [])

    def test_puzzle_fields_of_the_wrong_shape_are_one_problem(self) -> None:
        for solutions in (["p"], None, "nonsense", '["p"]', '""'):
            with self.subTest(solutions=solutions):
                self.assertEqual(
                    self.puzzle_problems(
                        "fill_blank_code", template="{{BLANK_1}}", solutions=solutions
                    ),
                    ["'solutions' must be an object keyed by blank number"],
                )
        self.assertEqual(
            self.puzzle_problems("fill_blank_code", template=5, solutions={"1": "p"}),
            ["'template' must be text"],
        )
        self.assertEqual(
            self.puzzle_problems(
                "multiple_choice_code",
                template="{{CHOICE_1}}",
                solutions={"1": "p"},
                choices=["p"],
            ),
            ["'choices' must be an object keyed by blank number"],
        )

    def test_an_empty_answer_is_a_problem(self) -> None:
        typed: list[Any] = [None, "", [], "  ", [""]]
        tapped: list[Any] = [None, "", [], [None]]
        for answer in typed:
            with self.subTest(typed=answer):
                self.assertEqual(
                    self.puzzle_problems(
                        "fill_blank_code", template="{{BLANK_1}}", solutions={"1": answer}
                    ),
                    ["BLANK_1 has an empty answer in solutions"],
                )
        for answer in (None, "", [], " "):
            with self.subTest(choice=answer):
                self.assertEqual(
                    self.puzzle_problems(
                        "multiple_choice_code",
                        template="{{CHOICE_1}}",
                        solutions={"1": answer},
                        choices={"1": ["p"]},
                    ),
                    ["CHOICE_1 has an empty answer in solutions"],
                )
        for answer in tapped:
            with self.subTest(tap=answer):
                self.assertEqual(
                    self.puzzle_problems(
                        "tap_build_code", template="{{SLOT_1}}", solutions={"1": answer}
                    ),
                    ["SLOT_1 has an empty answer in solutions"],
                )

    def test_a_piece_that_is_only_spaces_is_a_problem(self) -> None:
        self.assertEqual(
            self.puzzle_problems(
                "tap_build_code",
                template="{{SLOT_1}}",
                solutions={"1": ["a", " ", ""]},
                distractors=["b", " "],
            ),
            [
                "distractors has a piece that is empty or only spaces",
                "SLOT_1 has a piece in solutions that is empty or only spaces",
            ],
        )
        self.assertEqual(
            self.puzzle_problems(
                "multiple_choice_code",
                template="{{CHOICE_1}}",
                solutions={"1": "p"},
                choices={"1": ["p", " "]},
            ),
            ["CHOICE_1 has a piece in choices that is empty or only spaces"],
        )

    def test_a_choice_answer_must_be_one_of_its_choices(self) -> None:
        def problems(answer: Any, choices: Any) -> list[str]:
            return self.puzzle_problems(
                "multiple_choice_code",
                template="{{CHOICE_1}} {{CHOICE_2}}",
                solutions={"1": answer, "2": "h1"},
                choices={"1": choices, "2": ["h1", "h2"]},
            )

        message = "CHOICE_1's answer is not one of its choices"
        different: list[tuple[Any, Any]] = [
            ("h1", ["p"]),
            ("p", ["p "]),
            ("p", []),
            (["p", "a"], ["p", "a"]),
        ]
        for answer, choices in different:
            with self.subTest(answer=answer, choices=choices):
                self.assertEqual(problems(answer, choices), [message])
        # Compared as text, and one choice need not be in a list, as the app reads them.
        same: list[tuple[Any, Any]] = [
            (1, ["1", "2"]),
            ("1", [1, 2]),
            (2.0, ["2"]),
            (True, ["true"]),
            ("p", "p"),
        ]
        for answer, choices in same:
            with self.subTest(answer=answer, choices=choices):
                self.assertEqual(problems(answer, choices), [])

    def test_a_template_without_a_placeholder_is_one_problem(self) -> None:
        for solutions in ({}, {"1": "p"}, {"1": "", "2": "a"}):
            with self.subTest(solutions=solutions):
                self.assertEqual(
                    self.puzzle_problems(
                        "fill_blank_code", template="<p>{{SLOT_1}}</p>", solutions=solutions
                    ),
                    ["the template has no BLANK placeholder, such as {{BLANK_1}}"],
                )
        # Only spaces is an empty field, which block validation reports.
        self.assertEqual(
            self.puzzle_problems("fill_blank_code", template="  ", solutions={"1": "p"}), []
        )

    def test_missing_puzzle_fields_are_left_for_block_validation(self) -> None:
        for fields in ({}, {"template": "{{BLANK_1}}"}, {"solutions": {"1": "p"}}):
            with self.subTest(fields=fields):
                self.assertEqual(self.puzzle_problems("fill_blank_code", **fields), [])

    def test_missing_card_fields_are_left_for_block_validation(self) -> None:
        self.write_course()
        self.write("lessons/01-a.json", valid_lesson("a", cards=[{"type": "quiz"}]))
        _, lessons, problems = read_course(self.root)
        self.assertEqual(problems, [])
        self.assertEqual(lessons[0].cards, [{"type": "quiz", "value": {}}])

    def test_code_card_without_language_is_a_problem(self) -> None:
        self.write_course()
        card = {"type": "code_example", "code": "<p>Hi</p>", "oops": 1}
        cards = [{"type": "text", "value": "x"}, card]
        self.write("lessons/01-a.json", valid_lesson("a", cards=cards))
        _, lessons, problems = read_course(self.root)
        self.assertEqual(lessons, [])
        # The card's other problems are still reported in the same pass.
        self.assertEqual(
            sorted(str(p) for p in problems),
            [
                "lessons/01-a.json: card 2 (code_example): missing 'language'",
                "lessons/01-a.json: card 2 (code_example): unknown field 'oops'",
            ],
        )

    def test_problem_without_where_leaves_it_out(self) -> None:
        self.assertEqual(
            str(Problem("course.json", "", "file not found")), "course.json: file not found"
        )
        self.assertEqual(str(Problem("a.json", "card 1", "bad")), "a.json: card 1: bad")

    def test_difficulty_must_be_a_choice(self) -> None:
        course = valid_course()
        course["difficulty_level"] = "expert"
        self.write_course(course)
        self.assertEqual(len(self.problems_for("course.json")), 1)

    def test_missing_files_and_folders_are_problems(self) -> None:
        course, lessons, problems = read_course(self.root)
        self.assertIsNone(course)
        self.assertEqual(lessons, [])
        self.assertEqual({p.path for p in problems}, {"course.json", "lessons"})

    def test_concept_card_lesson_stays_a_slug(self) -> None:
        self.write_course()
        card = {"type": "concept_card", "lesson": "python-names", "title": "T"}
        self.write("lessons/01-a.json", valid_lesson("a", cards=[card]))
        _, lessons, problems = read_course(self.root)
        self.assertEqual(problems, [])
        self.assertEqual(lessons[0].cards[0]["value"]["lesson"], "python-names")

    def test_source_hash_changes_with_the_file_bytes(self) -> None:
        self.write_course()
        self.write("lessons/01-a.json", valid_lesson("a"))
        _, first, _ = read_course(self.root)
        _, same, _ = read_course(self.root)
        self.write("lessons/01-a.json", valid_lesson("a", title="Changed"))
        _, changed, _ = read_course(self.root)
        self.assertEqual(first[0].source_hash, same[0].source_hash)
        self.assertNotEqual(first[0].source_hash, changed[0].source_hash)
