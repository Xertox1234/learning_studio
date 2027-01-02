"""Practice sessions: what a script in content/practice/ may and may not say."""

from __future__ import annotations

import copy
import io
import json
import re
import shutil
import tempfile
from collections.abc import Callable
from pathlib import Path
from typing import Any

from django.conf import settings
from django.core.management import CommandError, call_command
from django.test import SimpleTestCase

from apps.blog.practice_sessions import (
    GESTURES,
    MOODS,
    code_after,
    lines_of,
    question_code,
    read_script,
    spoken,
)

PRACTICE = Path(settings.BASE_DIR) / "content" / "practice"
CAFE = PRACTICE / "moon-cafe"
FRONTEND = Path(settings.BASE_DIR) / "frontend" / "src"

Script = dict[str, Any]

NONSENSE: tuple[Any, ...] = (None, 7, "x", [], {}, [None])

# A fourth kind the café does not have: Joe's, in place of Alto's.
MATCH: Script = {
    "who": "joe",
    "kind": "match",
    "start": ["Bread", "Soup<br>", "<h1>Moon Café</h1>"],
    "before": [],
    "ask": {"say": "Put these right."},
    "wanted": ["<h1>Moon Café</h1>", "Soup<br>", "Bread"],
    "misplaced": {
        "0": {"say": "The title comes first."},
        "1": {"say": "Soup comes next."},
        "2": {"say": "Bread comes last."},
    },
    "right": {"say": "That's it."},
    "after": [],
}


def with_match(script: Script) -> None:
    script["parts"][0] = copy.deepcopy(MATCH)


class ScriptTestCase(SimpleTestCase):
    def setUp(self) -> None:
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory())) / "moon-cafe"
        shutil.copytree(CAFE, self.folder)

    def problems(self, change: Callable[[Script], Any]) -> list[str]:
        script = json.loads((CAFE / "session.json").read_text(encoding="utf-8"))
        change(script)
        (self.folder / "session.json").write_text(json.dumps(script), encoding="utf-8")
        return [str(problem) for problem in read_script(self.folder)[1]]

    def assertRefused(self, change: Callable[[Script], Any], why: str) -> None:
        """One problem, and for this reason: anything else hides what the test is about."""
        found = self.problems(change)
        self.assertEqual(len(found), 1, found)
        self.assertIn(why, found[0])


class MoonCafeTests(ScriptTestCase):
    def test_moon_cafe_is_fine(self) -> None:
        script, problems = read_script(CAFE)
        self.assertEqual([str(problem) for problem in problems], [])
        self.assertEqual(script["title"], "Opening night at Moon Café")

    def test_a_match_part_is_fine(self) -> None:
        self.assertEqual(self.problems(with_match), [])

    def test_every_line_comes_with_who_says_it(self) -> None:
        said = [(who, spoken(line["say"])) for who, line in lines_of(read_script(CAFE)[0])]
        self.assertEqual(len(said), 27)
        self.assertEqual(said[0][0], "alto")
        self.assertIn(("orb", "Oh no! Why is everything crossed out? Shard?"), said)
        self.assertEqual(said[-1], ("shard", "The menu is right. The doors are open."))

    def test_the_lines_of_a_match_part(self) -> None:
        script = read_script(CAFE)[0]
        with_match(script)
        joe = [line["say"] for who, line in lines_of(script) if who == "joe"]
        self.assertEqual(len(joe), 5)
        self.assertIn("Soup comes next.", joe)

    def test_the_code_a_question_is_about(self) -> None:
        put, call, find = read_script(CAFE)[0]["parts"]
        self.assertEqual(question_code(put), ["<h1>Moon Café</h1>", "Soup", "Bread"])
        self.assertEqual(question_code(call), call["run"])
        self.assertEqual(question_code(find)[1], "Cake <s>9<s> 5<br>")
        self.assertEqual(code_after(["a"], [{"does": [{"type": 0, "text": "b"}]}]), ["b"])

    def test_the_names_are_those_the_characters_have(self) -> None:
        faces = (FRONTEND / "components/tutor/faces.ts").read_text(encoding="utf-8")
        block = re.findall(r"^(?:export )?const FACES\b.*?^}", faces, re.M | re.S)[0]
        self.assertEqual(MOODS, set(re.findall(r"^  '?(\w+)'?:", block, re.M)))
        specs = (FRONTEND / "components/tutor/characters.ts").read_text(encoding="utf-8")
        clips = re.findall(r"  robot: \{.*?clips: \{(.*?)\}", specs, re.S)[0]
        self.assertEqual(GESTURES | {"idle"}, set(re.findall(r"(\w+):", clips)))


class RefusalTests(ScriptTestCase):
    def test_an_unknown_field(self) -> None:
        self.assertRefused(lambda s: s.update(tune="jazz"), "unknown key 'tune'")

    def test_another_format(self) -> None:
        self.assertRefused(lambda s: s.update(format=2), "'format' must be 1")

    def test_two_parts_of_one_kind(self) -> None:
        def change(s: Script) -> None:
            s["parts"][1] = copy.deepcopy(s["parts"][0])

        self.assertRefused(change, "already asks 'put'")

    def test_not_three_parts(self) -> None:
        self.assertRefused(lambda s: s["parts"].pop(), "three parts")

    def test_a_kind_with_another_character(self) -> None:
        self.assertRefused(lambda s: s["parts"][0].update(who="joe"), "'put' is asked by alto")

    def test_a_right_answer_out_of_range(self) -> None:
        self.assertRefused(lambda s: s["parts"][0].update(right=3), "'right'")

    def test_true_is_not_a_number(self) -> None:
        self.assertRefused(lambda s: s["parts"][0].update(right=True), "'right'")

    def test_two_pieces_the_same(self) -> None:
        def change(s: Script) -> None:
            s["parts"][0]["pieces"][0]["code"] = "<br>"

        self.assertRefused(change, "two pieces are the same")

    def test_a_gap_that_is_not_there(self) -> None:
        self.assertRefused(lambda s: s["parts"][0].update(at=[1, 5]), "'at'")
        self.assertRefused(lambda s: s["parts"][0].update(at=[3, 0]), "'at'")

    def test_a_wrong_page_that_nothing_made(self) -> None:
        self.assertRefused(lambda s: s["parts"][1]["pages"][0].pop("made"), "needs 'made'")

    def test_the_right_page_with_other_code(self) -> None:
        def change(s: Script) -> None:
            pages = s["parts"][1]["pages"]
            pages[1]["made"] = copy.deepcopy(pages[0]["made"])
            pages[1]["made"]["reply"]["say"] = "Something else."

        self.assertRefused(change, "is the right one")

    def test_a_wrong_page_made_by_the_code_that_runs(self) -> None:
        def change(s: Script) -> None:
            s["parts"][1]["pages"][0]["made"].update(by=s["parts"][1]["run"], fresh=[1, "<s>9</s>"])

        self.assertRefused(change, "the same as 'run'")

    def test_new_code_that_is_not_in_its_line(self) -> None:
        self.assertRefused(lambda s: s["parts"][1].update(fresh=[2, "<s>9</s>"]), "'fresh'")

    def test_a_tag_without_a_reply(self) -> None:
        self.assertRefused(lambda s: s["parts"][2]["wrong"].pop(1), "no reply for <s> on line 1")

    def test_a_tag_named_twice(self) -> None:
        def change(s: Script) -> None:
            s["parts"][2]["wrong"][1]["at"].append([0, 0, "Moon Café"])

        self.assertRefused(change, "has a reply already")

    def test_a_right_answer_that_is_not_a_tag(self) -> None:
        self.assertRefused(lambda s: s["parts"][2].update(right=[4, 0]), "'right'")

    def test_one_reply_for_two_different_tags(self) -> None:
        def change(s: Script) -> None:
            wrong = s["parts"][2]["wrong"]
            wrong[1]["at"] += wrong.pop(2)["at"]

        self.assertRefused(change, "only the same tag may share a reply")

    def test_two_wrong_answers_with_the_same_words(self) -> None:
        def change(s: Script) -> None:
            pieces = s["parts"][0]["pieces"]
            pieces[2]["reply"] = {"say": pieces[0]["reply"]["say"].replace("*", "")}

        self.assertRefused(change, "the same words")

    def test_a_line_without_words_for_when_it_is_misplaced(self) -> None:
        def change(s: Script) -> None:
            with_match(s)
            del s["parts"][0]["misplaced"]["1"]

        self.assertRefused(change, "'misplaced'")

    def test_the_last_line_needs_no_words_for_when_it_is_misplaced(self) -> None:
        # It is never the first one out of place: with all others right, it is right too.
        def change(s: Script) -> None:
            with_match(s)
            del s["parts"][0]["misplaced"]["2"]

        self.assertEqual(self.problems(change), [])

    def test_lines_that_can_never_match(self) -> None:
        def change(s: Script) -> None:
            with_match(s)
            s["parts"][0]["start"][0] = "Cheese"

        self.assertRefused(change, "in another order")

    def test_lines_that_match_already(self) -> None:
        def change(s: Script) -> None:
            with_match(s)
            s["parts"][0]["start"] = list(s["parts"][0]["wanted"])

        self.assertRefused(change, "in another order")

    def test_light_from_a_line_that_is_not_there(self) -> None:
        def change(s: Script) -> None:
            s["parts"][0]["before"][2]["does"][0].update(link=1)
            del s["parts"][0]["before"][2]["does"][0]["piece"]

        self.assertRefused(change, "there is no line 1")

    def test_light_from_a_piece_that_is_not_there(self) -> None:
        def change(s: Script) -> None:
            s["parts"][0]["before"][2]["does"][0]["piece"] = "<h2>"

        self.assertRefused(change, "'<h2>' is not in line 0")

    def test_typing_past_the_next_line(self) -> None:
        def change(s: Script) -> None:
            s["parts"][0]["before"][3]["does"][0]["type"] = 4

        self.assertIn("there is no line 4", self.problems(change)[0])

    def test_an_effect_nobody_knows(self) -> None:
        def change(s: Script) -> None:
            s["parts"][0]["before"][4]["does"] = [{"explode": True}]

        self.assertRefused(change, "an effect")

    def test_too_much_code(self) -> None:
        def seven(s: Script) -> None:
            s["parts"][0]["start"] = [""] * 7

        self.assertRefused(seven, "at most 6 lines")

        def six_to_look_through(s: Script) -> None:
            s["parts"][2]["fixed"].append("Milk")

        self.assertRefused(six_to_look_through, "at most 5 lines")

    def test_a_colour_that_is_not_one(self) -> None:
        self.assertRefused(lambda s: s["look"]["sky"].__setitem__(0, "navy"), "#rrggbb")
        self.assertRefused(lambda s: s["look"]["shape"].update(glow="#fff"), "#rrggbb")

    def test_a_drawn_shape(self) -> None:
        shape = {"path": "M10 10h80v80z", "fill": "#ffffff", "glow": "#ffffff"}
        self.assertEqual(self.problems(lambda s: s["look"].update(shape=shape)), [])
        bad = {**shape, "path": 'M10 10"/><script>'}
        self.assertRefused(lambda s: s["look"].update(shape=bad), "'path'")

    def test_page_styling_that_could_get_out_or_fetch(self) -> None:
        for words in ("</STYLE>", "@import 'x'", "a { background: URL(x) }", "a { b: u\\72l(x) }"):

            def change(s: Script, page: str = words) -> None:
                s["look"]["page"] = page

            with self.subTest(words=words):
                self.assertRefused(change, "'page'")

    def test_a_picture_that_is_too_big_or_not_one(self) -> None:
        def nothing(_script: Script) -> None:
            pass

        moon = self.folder / "pictures" / "moon.webp"
        whole = moon.read_bytes()
        moon.write_bytes(whole + b"\0" * 200_000)
        self.assertRefused(nothing, "200 KB")
        moon.write_bytes(b"<svg/>")
        self.assertRefused(nothing, "WebP, PNG or JPEG")

    def test_a_shape_whose_picture_is_missing(self) -> None:
        self.assertRefused(lambda s: s["look"]["shape"].update(picture="sun.webp"), "sun.webp")

    def test_a_face_or_gesture_nobody_has(self) -> None:
        self.assertRefused(lambda s: s["end"]["all"].update(mood="smug"), "'mood'")
        self.assertRefused(lambda s: s["end"]["all"].update(gesture="bow"), "'gesture'")

    def test_a_star_left_open(self) -> None:
        self.assertRefused(lambda s: s["end"]["all"].update(say="*All three."), "star")

    def test_words_that_are_not_text(self) -> None:
        self.assertRefused(lambda s: s["end"]["all"].update(say=3), "'say' must be text")

    def test_nonsense_is_a_problem_and_not_a_crash(self) -> None:
        """Whatever stands where an object, list or number should be."""
        whole = json.loads((CAFE / "session.json").read_text(encoding="utf-8"))
        with_match(whole)

        def places(value: Any, path: tuple[Any, ...] = ()) -> list[tuple[Any, ...]]:
            inner = (
                value.items()
                if isinstance(value, dict)
                else enumerate(value) if isinstance(value, list) else ()
            )
            return [path] * bool(path) + [p for k, v in inner for p in places(v, (*path, k))]

        for with_joe in (False, True):
            script = json.loads((CAFE / "session.json").read_text(encoding="utf-8"))
            if with_joe:
                with_match(script)
            for *way, last in places(script):
                for nonsense in NONSENSE:

                    def change(
                        s: Script,
                        j: bool = with_joe,
                        w: list[Any] = way,
                        k: Any = last,
                        n: Any = nonsense,
                    ) -> None:
                        if j:
                            with_match(s)
                        holder: Any = s
                        for step in w:
                            holder = holder[step]
                        holder[k] = n

                    with self.subTest(at=[*way, last], nonsense=nonsense):
                        self.problems(change)


class CheckSessionsTests(ScriptTestCase):
    def test_all_is_well(self) -> None:
        out = io.StringIO()
        call_command("check_sessions", stdout=out)
        self.assertRegex(out.getvalue(), r"^\d+ sessions? (is|are) fine\.\n$")

    def test_problems_are_listed_and_it_fails(self) -> None:
        self.problems(lambda s: s.update(format=2, tune="jazz"))
        with self.assertRaises(CommandError) as caught:
            call_command("check_sessions", str(self.folder.parent), stdout=io.StringIO())
        self.assertIn("moon-cafe/session.json: unknown key 'tune'", str(caught.exception))
        self.assertIn("'format' must be 1", str(caught.exception))

    def test_no_sessions_is_not_a_pass(self) -> None:
        with tempfile.TemporaryDirectory() as empty, self.assertRaises(CommandError):
            call_command("check_sessions", empty)
