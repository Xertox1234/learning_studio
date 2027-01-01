"""Loading a practice session: its script from git joined with its recordings."""

from __future__ import annotations

import io
import json
import shutil
import tempfile
from pathlib import Path
from typing import Any

from django.core.exceptions import ValidationError
from django.core.files.storage import default_storage
from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings

from apps.blog.course_import.importer import ImportProblems
from apps.blog.course_import.sessions import load_session, session_as_json
from apps.blog.models import PracticeSession
from apps.blog.practice_sessions import lines_of, read_script, spoken
from apps.blog.test_lesson_voices import MP3
from apps.blog.test_practice_sessions import CAFE


def record_all(folder: Path, recordings: Path) -> None:
    """Stand-ins for every recording of the session in this folder, one second each."""
    for who, line in lines_of(read_script(folder)[0]):
        words = spoken(line["say"])
        path = recordings / who / words.encode().hex()[:60]
        path.parent.mkdir(parents=True, exist_ok=True)
        # Every recording is another file, so none can stand in for another.
        path.with_suffix(".mp3").write_bytes(MP3 + f"{who}: {words}".encode())
        timings = {"text": words, "duration": 1.0, "mouth": [50, 0] * 30}
        path.with_suffix(".json").write_text(json.dumps(timings), encoding="utf-8")


class LoadSessionTests(TestCase):
    def setUp(self) -> None:
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(override_settings(MEDIA_ROOT=root / "media"))
        self.media = root / "media"
        self.folder = root / "moon-cafe"
        shutil.copytree(CAFE, self.folder)
        self.recordings = root / "recordings"
        record_all(self.folder, self.recordings)

    def load(self) -> PracticeSession:
        return load_session(self.folder, self.recordings)[0]

    def files(self) -> list[str]:
        return sorted(path.name for path in self.media.rglob("*") if path.is_file())

    def rewrite(self, **changes: Any) -> None:
        path = self.folder / "session.json"
        script = {**json.loads(path.read_text(encoding="utf-8")), **changes}
        path.write_text(json.dumps(script), encoding="utf-8")

    def assertRefused(self, why: str) -> None:
        with self.assertRaises(ImportProblems) as caught:
            self.load()
        found = [str(problem) for problem in caught.exception.problems]
        self.assertEqual(len(found), 1, found)
        self.assertIn(why, found[0])
        self.assertFalse(PracticeSession.objects.exists())
        self.assertEqual(self.files(), [])

    def test_every_line_gets_its_recording(self) -> None:
        session, count = load_session(self.folder, self.recordings)
        script, _problems = read_script(CAFE)
        self.assertEqual(count, len(list(lines_of(script))))
        self.assertEqual((session.slug, session.title), ("moon-cafe", script["title"]))
        session.refresh_from_db()
        for (who, line), (_who, written) in zip(
            lines_of(session.script), lines_of(script), strict=True
        ):
            self.assertEqual({key: line[key] for key in written}, written)
            self.assertEqual((line["duration"], len(line["mouth"])), (1.0, 60))
            with default_storage.open(line["audio"]) as file:
                self.assertTrue(file.read().endswith(f"{who}: {spoken(line['say'])}".encode()))

    def test_what_the_app_gets(self) -> None:
        sent = session_as_json(self.load(), lambda path: f"https://site{path}")
        self.assertEqual(sent["format"], 1)
        for address in (sent["parts"][0]["ask"]["audio"], sent["pictures"]["moon.webp"]):
            self.assertTrue(address.startswith("https://site/media/practice_sessions/"), address)
        # The stored script keeps names, so the files can move to another host.
        stored = PracticeSession.objects.get().script
        self.assertTrue(stored["pictures"]["moon.webp"].startswith("practice_sessions/"))

    def test_a_missing_recording(self) -> None:
        who, line = next(lines_of(read_script(self.folder)[0]))
        words = spoken(line["say"])
        (self.recordings / who / words.encode().hex()[:60]).with_suffix(".mp3").unlink()
        self.assertRefused(f"no recording of {words!r} by {who}")

    def test_no_recordings_of_one_character(self) -> None:
        shutil.rmtree(self.recordings / "orb")
        self.assertRefused("folder not found")

    def test_a_mouth_that_is_not_as_long_as_the_recording(self) -> None:
        path = next((self.recordings / "alto").glob("*.json"))
        timings = json.loads(path.read_text(encoding="utf-8"))
        path.write_text(json.dumps({**timings, "duration": 2.0}), encoding="utf-8")
        self.assertRefused("its mouth shapes are not as long as the recording")

    def test_a_recording_that_is_no_mp3(self) -> None:
        next((self.recordings / "alto").glob("*.mp3")).write_bytes(b"<!DOCTYPE html><html></html>")
        self.assertRefused("not an MP3")

    def test_a_missing_picture(self) -> None:
        (self.folder / "pictures" / "moon.webp").unlink()
        self.assertRefused("no picture 'moon.webp'")

    def test_two_characters_may_say_the_same_words(self) -> None:
        end = {"all": {"say": "Done.", "who": "alto"}, "some": {"say": "Done.", "who": "orb"}}
        self.rewrite(end=end)
        record_all(self.folder, self.recordings)
        end = self.load().script["end"]
        self.assertNotEqual(end["all"]["audio"], end["some"]["audio"])

    def test_loading_twice_adds_no_file_and_keeps_what_was_set_in_wagtail(self) -> None:
        session = self.load()
        files = self.files()
        PracticeSession.objects.update(position=7, in_use=True)
        self.rewrite(title="Another night")
        again = self.load()
        self.assertEqual(self.files(), files)
        again.refresh_from_db()
        self.assertEqual(
            (again.pk, again.title, again.position, again.in_use),
            (session.pk, "Another night", 7, True),
        )

    def test_a_new_one_goes_last_and_is_not_in_use(self) -> None:
        PracticeSession.objects.create(slug="other", title="Other", position=4, script={})
        session = self.load()
        self.assertEqual((session.position, session.in_use), (5, False))

    def test_one_without_a_script_is_refused_in_wagtail(self) -> None:
        empty = PracticeSession(slug="empty", title="Empty")
        with self.assertRaises(ValidationError):
            empty.full_clean()
        session = self.load()
        session.in_use = True
        session.full_clean()

    def test_the_command(self) -> None:
        out = io.StringIO()
        call_command("load_session", self.folder, self.recordings, "--dry-run", stdout=out)
        self.assertIn("Nothing was written", out.getvalue())
        self.assertFalse(PracticeSession.objects.exists())
        self.assertEqual(self.files(), [])
        call_command("load_session", self.folder, self.recordings, stdout=out)
        self.assertIn("not in use yet", out.getvalue())
        self.assertTrue(PracticeSession.objects.exists())
        self.rewrite(title="")
        with self.assertRaisesMessage(CommandError, "1 problem; nothing was written."):
            call_command(
                "load_session", self.folder, self.recordings, stdout=out, stderr=io.StringIO()
            )
