"""Lesson voices: the words, the loader, matching lines with cards, the API and the check."""

from __future__ import annotations

import io
import json
import tempfile
from pathlib import Path
from typing import Any

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.management import CommandError, call_command
from django.test import SimpleTestCase, TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient
from wagtail.models import Page

from apps.blog.course_import.files import read_course
from apps.blog.course_import.importer import ImportProblems, import_course, printed_cards
from apps.blog.course_import.tests.test_lessons import course_data, lesson_data, quiz
from apps.blog.course_import.voices import load_voice
from apps.blog.lesson_voices import (
    MAX_RECORDING_BYTES,
    MOUTH_FPS,
    lesson_cards,
    lines_by_card,
    read_words,
    timing_problem,
    validate_recording,
)
from apps.blog.models import CoursePage, LearningIndexPage, LessonPage, LessonVoice
from apps.blog.test_lesson_videos import upload

User = get_user_model()
MP3 = b"\xff\xfb\x90\x00" + b"\x00" * 413
COURSES = Path(settings.BASE_DIR) / "content" / "courses"


def timings(text: str, seconds: float = 1.0) -> dict[str, Any]:
    return {
        "text": text,
        "starts": [round(seconds * i / len(text), 3) for i in range(len(text))],
        "duration": seconds,
        "mouth": [50, 0] * round(seconds * MOUTH_FPS),
    }


class WordsTests(SimpleTestCase):
    def test_highlights_are_taken_out_of_the_words(self) -> None:
        said = read_words("Look in {gap|this gap}, then at {page|the page}.")
        self.assertEqual(said.text, "Look in this gap, then at the page.")
        self.assertEqual(
            [(mark["target"], said.text[mark["start"] : mark["end"]]) for mark in said.marks],
            [("gap", "this gap"), ("page", "the page")],
        )

    def test_bad_words_are_refused(self) -> None:
        for written in (
            "",
            " Hi",
            "{gap|}",
            "{nose|this}",
            "a {gap|b",
            "a | b",
            "Hi 🤖",
            "x" * 401,
        ):
            with self.subTest(written), self.assertRaises(ValueError):
                read_words(written)

    def test_the_words_kept_in_git_are_well_formed(self) -> None:
        files = [*COURSES.glob("*/voice/**/*.json"), *(COURSES.parent / "voices").glob("**/*.json")]
        self.assertGreater(len(files), 1)
        for path in files:
            for line in json.loads(path.read_text(encoding="utf-8"))["lines"]:
                with self.subTest(f"{path.name}: {line['say']}"):
                    read_words(line["say"])


class TimingTests(SimpleTestCase):
    def problem(self, **changes: Any) -> str | None:
        good = timings("Hi there")
        good.update(changes)
        return timing_problem(good["text"], good["starts"], good["duration"], good["mouth"])

    def test_good_timings(self) -> None:
        self.assertIsNone(self.problem())

    def test_bad_timings(self) -> None:
        starts = timings("Hi there")["starts"]
        cases: dict[str, dict[str, Any]] = {
            "too few starts": {"starts": starts[:-1]},
            "backwards": {"starts": starts[::-1]},
            "past the end": {"starts": [*starts[:-1], 1.5]},
            "not numbers": {"starts": ["0"] * 8},
            "not a number": {"duration": float("nan")},
            "no length": {"duration": None},
            "odd mouth": {"mouth": [50] * 59},
            "mouth too wide": {"mouth": [101, 0] * 30},
            # What happens when timings are kept from before a recording was slowed down.
            "mouth too short": {"mouth": [50, 0] * 20},
        }
        for name, changes in cases.items():
            with self.subTest(name):
                self.assertIsNotNone(self.problem(**changes))


class RecordingTests(SimpleTestCase):
    def test_only_a_real_mp3_is_taken(self) -> None:
        validate_recording(upload("a.mp3", MP3))
        for name, data in {
            "a page": b"<!DOCTYPE html><html><script>alert(1)</script></html>",
            "too big": MP3 + b"\x00" * MAX_RECORDING_BYTES,
        }.items():
            with self.subTest(name), self.assertRaises(ValidationError):
                validate_recording(upload("a.mp3", data))


class VoiceCase(TestCase):
    """A course folder whose first lesson has a reading card, a puzzle and two quizzes."""

    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        media = override_settings(MEDIA_ROOT=str(self.root / "media"))
        media.enable()
        self.addCleanup(media.disable)
        self.index = Page.objects.get(depth=1).add_child(
            instance=LearningIndexPage(title="Learn", slug="learn")
        )
        self.course = self.root / "course"
        self.recordings = self.root / "recordings"
        self.cards: list[dict[str, Any]] = [
            {"type": "heading", "value": "Tags"},
            {"type": "text", "value": "<p>Hello</p>"},
            {
                "type": "fill_blank_code",
                "title": "Type p",
                "language": "html",
                "template": "<{{BLANK_1}}>Hi</{{BLANK_1}}>\n<p>Bye</p>",
                "solutions": {"1": "p"},
                "skill": "tags-basic",
            },
            quiz(question="Which one?", explanation="<p>It is <b>p</b>.</p><p>Not a.</p>"),
            quiz(),
        ]
        self.write("course/course.json", course_data())
        self.write_lesson()
        self.lines: list[dict[str, Any]] = [
            {"card": 1, "when": "opens", "say": "Read this."},
            {"card": 2, "when": "opens", "say": "Type in {gap|the gap}."},
            {"card": 2, "when": "right", "say": "See {page|the page}!"},
            {"card": 3, "when": "opens", "say": "One of {answers|these}."},
            {"card": 4, "when": "opens", "say": "Last one."},
        ]
        self.words = self.course / "voice" / "01-first.json"
        self.shared = self.root / "every-lesson.json"
        for text in (
            "Read this.",
            "Type in the gap.",
            "See the page!",
            "One of these.",
            "Last one.",
        ):
            self.record(text)

    def write(self, name: str, data: Any) -> None:
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data), encoding="utf-8")

    def write_lesson(self, **changes: Any) -> None:
        self.write(
            "course/lessons/01-first.json",
            lesson_data("first", cards=self.cards, **{"voice": "v-1", **changes}),
        )

    def record(self, text: str, **changes: Any) -> None:
        name = f"recordings/{text.encode().hex()[:40]}"
        self.write(f"{name}.json", {**timings(text), **changes})
        # Every recording is another file, so none can stand in for another.
        (self.root / f"{name}.mp3").write_bytes(MP3 + text.encode())

    def load(self) -> LessonVoice:
        self.write("course/voice/01-first.json", {"slug": "v-1", "title": "V", "lines": self.lines})
        voice, count = load_voice(self.words, self.recordings)
        self.assertEqual(count, len(self.lines))
        return voice

    def load_shared(self) -> LessonVoice:
        self.record("Not that one.")
        lines = [{"when": "wrong", "say": "Not that one."}]
        self.write("every-lesson.json", {"slug": "every-lesson", "title": "All", "lines": lines})
        return load_voice(self.shared, self.recordings)[0]

    def load_joe(self, card: int = 2, tutor: str = "joe") -> LessonVoice:
        self.record("No rush.")
        lines = [{"card": card, "when": "opens", "say": "No rush."}]
        words = {"slug": "v-1", "tutor": tutor, "title": "Joe's", "lines": lines}
        self.write("course/voice/joe/01-first.json", words)
        path = self.course / "voice" / "joe" / "01-first.json"
        return load_voice(path, self.recordings)[0]

    def lesson(self) -> LessonPage:
        page: LessonPage = LessonPage.objects.get(slug="first")
        return page

    def publish(self) -> None:
        """Load the voice, import the course with it and make both pages public."""
        self.load()
        self.write_lesson(voice="v-1")
        import_course(self.course)
        self.lesson().get_latest_revision().publish()
        course = CoursePage.objects.get(slug="html-basics")
        course.view_restrictions.all().delete()
        self.assertTrue(course.live)

    def get(self, tutor: str = "") -> dict[str, Any]:
        response = APIClient().get(
            "/api/v1/learning/courses/html-basics/lessons/first/voice/",
            {"tutor": tutor} if tutor else {},
        )
        self.assertEqual(response.status_code, 200)
        data: dict[str, Any] = response.json()
        return data

    def said(self) -> list[str]:
        return [line["text"] for line in self.get()["lines"]]


class LoaderTests(VoiceCase):
    def problems(self) -> str:
        with self.assertRaises(ImportProblems) as caught:
            self.load()
        self.assertFalse(LessonVoice.objects.exists())
        return "\n".join(str(problem) for problem in caught.exception.problems)

    def test_loading_twice_leaves_one_of_everything(self) -> None:
        self.load()
        voice = self.load()
        self.assertEqual(LessonVoice.objects.count(), 1)
        self.assertEqual(voice.lines.count(), 5)
        self.assertEqual(len(list((self.root / "media" / "lesson_voices").iterdir())), 5)

    def test_one_tutors_words_leave_the_others_alone(self) -> None:
        self.load()
        voice = self.load_joe()
        self.load_joe()
        self.assertEqual(voice.title, "V")
        self.assertEqual(voice.lines.filter(tutor="robot").count(), 5)
        self.assertEqual([line.text for line in voice.lines.filter(tutor="joe")], ["No rush."])
        self.assertEqual(self.load().lines.filter(tutor="joe").count(), 1)

    def test_a_file_must_name_the_tutor_whose_folder_it_is_in(self) -> None:
        self.load()
        for tutor in ("robot", "orb"):
            with self.subTest(tutor), self.assertRaises(ImportProblems) as caught:
                self.load_joe(tutor=tutor)
            self.assertIn("'tutor' must be 'joe'", str(caught.exception.problems[0]))
        self.assertEqual(LessonVoice.objects.get().lines.count(), 5)

    def test_a_dry_run_writes_nothing(self) -> None:
        self.write("course/voice/01-first.json", {"slug": "v-1", "title": "V", "lines": self.lines})
        out = io.StringIO()
        call_command("load_voice", self.words, self.recordings, "--dry-run", stdout=out)
        self.assertIn("5 lines are fine", out.getvalue())
        self.assertFalse(LessonVoice.objects.exists())
        self.assertFalse((self.root / "media").exists())

    def test_words_that_do_not_fit_the_lesson_are_refused(self) -> None:
        cases: dict[str, tuple[dict[str, Any], str]] = {
            "no such card": ({"card": 9, "when": "opens"}, "has only 4 cards"),
            "said twice": ({"card": 1, "when": "opens"}, "already has words"),
            "no answer to be right": ({"card": 1, "when": "right"}, "has no right answer"),
            "unknown moment": ({"card": 1, "when": "wrong"}, "must be one of opens, right"),
            "no card": ({"when": "opens"}, "'card' must be the number"),
        }
        for name, (line, message) in cases.items():
            with self.subTest(name):
                self.lines.append({"say": "Read this.", **line})
                self.assertIn(message, self.problems())
                self.lines.pop()

    def test_a_highlight_needs_that_part_on_the_card(self) -> None:
        self.lines[3]["say"] = "One of {gap|these}."
        self.assertIn("a quiz card has no 'gap'", self.problems())

    def test_a_line_without_its_recording_is_refused(self) -> None:
        self.lines[0]["say"] = "Read this now."
        self.assertIn("no recording of 'Read this now.'", self.problems())

    def test_bad_timings_and_files_are_refused(self) -> None:
        self.record("Read this.", starts=[0])
        self.assertIn("one start time for each character", self.problems())
        self.record("Read this.")
        next(self.recordings.glob("*.mp3")).write_bytes(b"<!DOCTYPE html><html></html>")
        self.assertIn("not an MP3", self.problems())

    def test_the_words_need_their_lesson_file(self) -> None:
        (self.course / "lessons" / "01-first.json").rename(
            self.course / "lessons" / "01-other.json"
        )
        self.assertIn("no such lesson file", self.problems())

    def test_a_slug_left_from_a_copied_file_does_not_replace_another_voice(self) -> None:
        self.write_lesson(voice="v-2")
        self.assertIn("must be 'v-1'", self.problems())


class CardTests(VoiceCase):
    def test_a_files_cards_match_those_of_the_lesson_made_from_it(self) -> None:
        self.load()
        import_course(self.course)
        _course, lessons, _problems = read_course(self.course)
        page = LessonPage.objects.get(slug="first")
        saved = lesson_cards(page.content)
        self.assertEqual(
            [card.kind for card in saved], ["heading", "fill_blank_code", "quiz", "quiz"]
        )
        printed = [card.printed for card in printed_cards(lessons[0])]
        self.assertEqual([card.printed for card in saved], printed)
        # Another skill is another tag for the statistics, not another card.
        self.cards[2]["skill"] = "links-a"
        self.write_lesson()
        _course, lessons, _problems = read_course(self.course)
        self.assertEqual([card.printed for card in printed_cards(lessons[0])], printed)

    def test_a_card_saved_in_the_editor_is_still_the_same_card(self) -> None:
        self.load()
        import_course(self.course)
        page = self.lesson()
        before = [card.printed for card in lesson_cards(page.content)]
        # What Wagtail's editor does to a lesson that is opened and saved as it was.
        page.content[1].value.source = '<p data-block-key="a1b2c">Hello</p>'
        page.content[2].value["template"] = "<{{BLANK_1}}>Hi</{{BLANK_1}}>\r\n<p>Bye</p>"
        page.content[3].value[
            "explanation"
        ].source = (
            '<p data-block-key="d3e4f">It is <b>p</b>.</p><p data-block-key="g5h6i">Not a.</p>'
        )
        page.save_revision().publish()
        self.assertEqual([card.printed for card in lesson_cards(self.lesson().content)], before)

    def test_identical_cards_that_moved_keep_their_own_lines(self) -> None:
        self.cards[3] = quiz()
        self.write_lesson()
        voice = self.load()
        import_course(self.course)
        page = self.lesson()
        page.content.insert(0, ("heading", "New first card"))
        cards = lesson_cards(page.content)
        found = lines_by_card(voice.lines.all(), page.content)
        self.assertEqual([found[3].key, found[4].key], [cards[3].key, cards[4].key])
        # One of the two is gone: the lines of the one in its place stay, the others go.
        del page.content[5]
        found = lines_by_card(voice.lines.all(), page.content)
        self.assertEqual((found[4].key, 3 in found), (cards[3].key, False))


class VoiceApiTests(VoiceCase):
    def test_a_visitor_gets_each_line_with_its_card(self) -> None:
        self.load_shared()
        self.publish()
        ids = [str(block.id) for block in self.lesson().content]
        data = self.get()
        self.assertEqual(
            [(line["card"], line["when"]) for line in data["lines"]],
            [
                (ids[0], "opens"),
                (ids[2], "opens"),
                (ids[2], "right"),
                (ids[3], "opens"),
                (ids[4], "opens"),
            ],
        )
        self.assertEqual(data["lines"][1]["marks"], [{"target": "gap", "start": 8, "end": 15}])
        self.assertEqual([line["text"] for line in data["shared"]], ["Not that one."])
        self.assertEqual(
            set(data["shared"][0]),
            {"when", "text", "marks", "audio", "starts", "duration", "mouth"},
        )
        self.assertTrue(data["lines"][0]["audio"].startswith(f"{settings.MEDIA_URL}lesson_voices/"))

    def test_the_lesson_says_who_talks_in_it(self) -> None:
        self.publish()
        path = "/api/v1/learning/courses/html-basics/lessons/first/"
        self.assertEqual(APIClient().get(path).json()["talking_tutors"], ["robot"])
        self.load_joe()
        # One more than LessonDetailTests.test_query_count allows without a voice.
        with self.assertNumQueries(8):
            data = APIClient().get(path).json()
        self.assertEqual(data["talking_tutors"], ["joe", "robot"])

    def test_each_tutor_says_his_own_lines(self) -> None:
        self.load_shared()
        self.publish()
        self.load_joe()
        self.assertEqual([line["text"] for line in self.get("joe")["lines"]], ["No rush."])
        self.assertEqual(self.get("joe")["shared"], [])
        self.assertEqual(self.get(), self.get("robot"))
        self.assertEqual(len(self.said()), 5)
        self.assertEqual(self.get("orb"), {"lines": [], "shared": []})

    def test_new_lines_of_one_tutor_do_not_bring_back_the_others_old_ones(self) -> None:
        self.publish()
        self.cards[4] = quiz(question="Another question?")
        self.write_lesson()
        self.load_joe(card=4)
        page = self.lesson()
        page.content[4].value["question"] = "Another question?"
        page.save_revision().publish()
        self.assertNotIn("Last one.", self.said())
        self.assertEqual([line["text"] for line in self.get("joe")["lines"]], ["No rush."])

    def test_the_voice_costs_as_many_queries_however_much_is_said(self) -> None:
        self.load_shared()
        self.publish()
        self.get()
        # The course and the lesson, each with Wagtail's view-restriction check, then the
        # two voices and the lines of each.
        with self.assertNumQueries(8):
            self.get()

    def test_he_is_quiet_on_a_card_that_changed_and_follows_one_that_moved(self) -> None:
        self.publish()
        page = self.lesson()
        page.content[3].value["question"] = "Another question?"
        page.content.insert(0, ("heading", "New first card"))
        page.save_revision().publish()
        self.assertEqual(
            self.said(), ["Read this.", "Type in the gap.", "See the page!", "Last one."]
        )
        ids = [str(block.id) for block in self.lesson().content]
        self.assertEqual(self.get()["lines"][0]["card"], ids[1])

    def test_a_lesson_without_a_voice_and_one_that_is_not_live(self) -> None:
        self.publish()
        LessonVoice.objects.all().delete()
        self.assertEqual(self.get(), {"lines": [], "shared": []})
        page = self.lesson()
        page.get_latest_revision().publish()  # a draft that still names the deleted voice
        self.assertIsNone(self.lesson().voice_id)
        page.unpublish()
        response = APIClient().get("/api/v1/learning/courses/html-basics/lessons/first/voice/")
        self.assertEqual(response.status_code, 404)

    def test_a_copied_course_keeps_its_voice(self) -> None:
        self.publish()
        self.client.force_login(User.objects.create_superuser("copier", "copier@example.com"))
        course = CoursePage.objects.get(slug="html-basics")
        response = self.client.post(
            reverse("wagtailadmin_pages:copy", args=(course.pk,)),
            {
                "new_title": "copy",
                "new_slug": "copy",
                "new_parent_page": str(self.index.pk),
                "copy_subpages": "on",
                "publish_copies": "on",
            },
        )
        self.assertEqual(response.status_code, 302)
        copy = LessonPage.objects.descendant_of(CoursePage.objects.get(slug="copy")).get()
        self.assertEqual(copy.voice, LessonVoice.objects.get())


class VoiceImportTests(VoiceCase):
    def test_a_voice_is_linked_by_slug_and_unlinked_when_the_file_drops_it(self) -> None:
        voice = self.load()
        self.write_lesson(voice="v-1")
        import_course(self.course)
        self.assertEqual(self.lesson().voice, voice)
        self.write_lesson(voice="")
        import_course(self.course)
        self.assertIsNone(self.lesson().voice)

    def test_a_voice_that_is_not_there_is_a_problem(self) -> None:
        self.write_lesson(voice="v-1")
        with self.assertRaises(ImportProblems) as caught:
            import_course(self.course)
        self.assertIn("no lesson voice with the slug 'v-1'", str(caught.exception.problems[0]))


class CheckVoicesTests(VoiceCase):
    def check(self) -> str:
        out = io.StringIO()
        try:
            call_command("check_voices", stdout=out)
        except CommandError as error:
            out.write(str(error))
        return out.getvalue()

    def test_what_needs_recording_again_is_listed(self) -> None:
        self.publish()
        self.assertEqual(self.check().strip(), "Every line matches its card.")
        page = self.lesson()
        page.content[3].value["question"] = "Another question?"
        page.save_revision()
        found = self.check()
        self.assertIn(
            "lesson first (draft), robot: card 3 has changed since 'One of these.'", found
        )
        self.assertIn("lesson first (draft), robot: card 3 (quiz) has no words", found)
        self.assertNotIn("(live)", found)

    def test_a_recording_that_is_gone_is_listed(self) -> None:
        line = self.load().lines.all()[0]
        Path(line.audio.path).unlink()
        self.assertIn("the recording of 'Read this.' is gone", self.check())
