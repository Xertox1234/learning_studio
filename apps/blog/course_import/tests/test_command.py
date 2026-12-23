"""Tests for ``manage.py import_course`` and the sample course it is shipped with."""

from __future__ import annotations

import io
import json
import shutil
import tempfile
from pathlib import Path

from django.conf import settings
from django.core.management import CommandError, call_command
from django.test import TestCase
from wagtail.models import Page

from apps.blog.models import CourseImportRecord, CoursePage, LearningIndexPage, LessonPage

SAMPLE = Path(settings.BASE_DIR) / "content" / "courses" / "sample-html"

SAMPLE_CARD_TYPES = {
    "text",
    "heading",
    "code_example",
    "callout",
    "quiz",
    "fill_blank_code",
    "multiple_choice_code",
    "tap_build_code",
    "concept_card",
}


class ImportCourseCommandTests(TestCase):
    def setUp(self) -> None:
        root = Page.objects.get(depth=1)
        root.add_child(instance=LearningIndexPage(title="Learn", slug="learn"))
        call_command("loaddata", str(SAMPLE / "check-fixtures" / "concepts.json"), verbosity=0)
        self.out = io.StringIO()
        self.err = io.StringIO()

    def run_command(self, course_dir: Path, *args: str) -> None:
        call_command("import_course", str(course_dir), *args, stdout=self.out, stderr=self.err)

    def database_line(self) -> str:
        return f"Database: {settings.DATABASES['default']['NAME']}"

    def test_sample_course_imports_cleanly(self) -> None:
        self.run_command(SAMPLE)

        course = CoursePage.objects.get(slug="sample-html")
        self.assertEqual(course.course_code, "SAMPLE-HTML")
        self.assertEqual(course.chapters.count(), 2)
        written = json.loads((SAMPLE / "course.json").read_text())["welcome"]
        self.assertEqual(len(written), 3)
        self.assertEqual(course.welcome, written)
        lessons = LessonPage.objects.child_of(course).order_by("lesson_number")
        self.assertEqual(
            [(page.chapter.title, page.is_chapter_quiz) for page in lessons],
            [
                (course.chapters.all()[0].title, False),
                (course.chapters.all()[0].title, True),
                (course.chapters.all()[1].title, True),
            ],
        )
        self.assertFalse(any(page.live for page in lessons))
        used = {block.block_type for page in lessons for block in page.content}
        self.assertEqual(used, SAMPLE_CARD_TYPES)
        output = self.out.getvalue()
        self.assertEqual(output.count("created as a draft"), 3)
        self.assertIn("Created:", output)
        self.assertNotIn("Refused:", output)
        self.assertEqual(self.err.getvalue(), "")

    def test_sample_course_passes_the_dry_run_with_its_welcome(self) -> None:
        self.assertIn("welcome", json.loads((SAMPLE / "course.json").read_text()))

        self.run_command(SAMPLE, "--dry-run")

        self.assertEqual(self.err.getvalue(), "")
        self.assertFalse(CoursePage.objects.filter(slug="sample-html").exists())

    def test_problems_exit_non_zero_and_list_each_problem(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            broken = Path(tmp) / "course"
            shutil.copytree(SAMPLE, broken)
            first, second, _third = sorted((broken / "lessons").glob("*.json"))
            for path, key, value in ((first, "title", ""), (second, "surprise", "x")):
                data = json.loads(path.read_text())
                data[key] = value
                path.write_text(json.dumps(data))

            with self.assertRaisesMessage(CommandError, "2 problems"):
                self.run_command(broken)

        lines = self.err.getvalue().splitlines()
        self.assertEqual(len(lines), 2, lines)
        self.assertIn(f"lessons/{first.name}", lines[0])
        self.assertIn("'title' is empty", lines[0])
        self.assertIn(f"lessons/{second.name}", lines[1])
        self.assertIn("unknown key 'surprise'", lines[1])
        self.assertEqual(self.out.getvalue().splitlines(), [self.database_line()])
        self.assertFalse(CoursePage.objects.exists())

    def test_dry_run_names_every_nul_character(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            broken = Path(tmp) / "course"
            shutil.copytree(SAMPLE, broken)
            course = json.loads((broken / "course.json").read_text())
            course["title"] += "\x00"
            (broken / "course.json").write_text(json.dumps(course))
            lesson_path = sorted((broken / "lessons").glob("*.json"))[0]
            lesson = json.loads(lesson_path.read_text())
            lesson["title"] += "\x00"
            lesson_path.write_text(json.dumps(lesson))
            card = {"type": "quiz", "question": "\x00"}
            (broken / "pool").mkdir()
            pool_path = broken / "pool" / f"{course['chapters'][0]['key']}.json"
            pool_path.write_text(json.dumps({"cards": [card]}))

            with self.assertRaisesMessage(CommandError, "3 problems; nothing was written."):
                self.run_command(broken, "--dry-run")

        end = r" has a NUL character (\u0000), which cannot be stored"
        self.assertEqual(
            self.err.getvalue().splitlines(),
            [
                f"course.json: 'title'{end}",
                f"lessons/{lesson_path.name}: 'title'{end}",
                f"pool/{pool_path.name}: card 1 (quiz): 'question'{end}",
            ],
        )

    def test_dry_run_prints_and_writes_nothing(self) -> None:
        pages = Page.objects.count()

        self.run_command(SAMPLE, "--dry-run")

        output = self.out.getvalue()
        self.assertEqual(output.count("would be created"), 4)  # the course and its lessons
        self.assertIn("Dry run: nothing was written.", output)
        self.assertEqual(Page.objects.count(), pages)
        self.assertFalse(CourseImportRecord.objects.exists())

    def test_output_names_the_database(self) -> None:
        self.run_command(SAMPLE)

        self.assertEqual(self.out.getvalue().splitlines()[0], self.database_line())
