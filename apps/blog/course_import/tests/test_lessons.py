"""Tests for ``import_course``: the whole course, its lessons as drafts, all or nothing."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path
from typing import Any
from unittest import mock

from django.test import TestCase
from wagtail.models import Page, Revision

from apps.blog.course_import import importer
from apps.blog.course_import.importer import ImportProblems, ImportReport, import_course
from apps.blog.models import (
    ConceptLesson,
    CourseChapter,
    CourseImportRecord,
    CoursePage,
    LearningIndexPage,
    LessonPage,
)


def course_data() -> dict[str, Any]:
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
                "skills": [{"slug": "tags-basic", "name": "Basic tags", "description": ""}],
            },
            {
                "key": "links",
                "title": "Links",
                "description": "",
                "skills": [{"slug": "links-a", "name": "Anchors", "description": ""}],
            },
        ],
    }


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


def lesson_data(slug: str, chapter: str = "tags", **changes: Any) -> dict[str, Any]:
    skill = "tags-basic" if chapter == "tags" else "links-a"
    data: dict[str, Any] = {
        "slug": slug,
        "title": f"Lesson {slug}",
        "intro": "<p>Intro</p>",
        "chapter": chapter,
        "is_chapter_quiz": False,
        "estimated_duration": "10 minutes",
        "cards": [{"type": "text", "value": "<p>Hello</p>"}, quiz(skill)],
    }
    data.update(changes)
    return data


class ImportCourseTests(TestCase):
    def setUp(self) -> None:
        root = Page.objects.get(depth=1)
        self.index = root.add_child(instance=LearningIndexPage(title="Learn", slug="learn"))
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.write("course.json", course_data())

    def write(self, name: str, data: Any) -> None:
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data), encoding="utf-8")

    def write_lesson(self, name: str, data: dict[str, Any]) -> None:
        self.write(f"lessons/{name}", data)

    def write_standard(self) -> None:
        self.write_lesson("01-first.json", lesson_data("first"))
        self.write_lesson("02-second.json", lesson_data("second"))
        self.write_lesson("03-links.json", lesson_data("links", chapter="links"))

    def course(self) -> CoursePage:
        course: CoursePage = CoursePage.objects.get(slug="html-basics")
        return course

    def lessons(self) -> list[LessonPage]:
        return list(LessonPage.objects.child_of(self.course()).order_by("lesson_number"))

    def chapter(self, key: str) -> CourseChapter:
        keys = CourseImportRecord.objects.get(page=self.course()).chapter_keys
        chapter: CourseChapter = CourseChapter.objects.get(pk=keys[key])
        return chapter

    def problems(self, **kwargs: Any) -> list[str]:
        with self.assertRaises(ImportProblems) as caught:
            import_course(self.root, **kwargs)
        return [str(problem) for problem in caught.exception.problems]

    def assert_nothing_written(self) -> None:
        self.assertFalse(CoursePage.objects.exists())
        self.assertFalse(LessonPage.objects.exists())
        self.assertFalse(CourseChapter.objects.exists())
        self.assertFalse(CourseImportRecord.objects.exists())

    # --- writing -----------------------------------------------------------

    def test_first_import_creates_draft_lessons_linked_to_chapters(self) -> None:
        self.write_standard()

        report = import_course(self.root)

        lessons = self.lessons()
        self.assertEqual([le.slug for le in lessons], ["first", "second", "links"])
        self.assertEqual([le.lesson_number for le in lessons], [1, 2, 3])
        self.assertTrue(all(not le.live for le in lessons))
        tags, links = self.chapter("tags"), self.chapter("links")
        self.assertEqual([le.chapter_id for le in lessons], [tags.pk, tags.pk, links.pk])
        first = lessons[0]
        self.assertEqual(first.intro, "<p>Intro</p>")
        self.assertEqual(first.estimated_duration, "10 minutes")
        self.assertEqual([b.block_type for b in first.content], ["text", "quiz"])
        for lesson in lessons:
            record = CourseImportRecord.objects.get(page=lesson)
            self.assertEqual(record.revision_id, lesson.latest_revision_id)
            self.assertFalse(record.edited_since_import())
        self.assertEqual(CourseImportRecord.objects.get(page=first).source, "lessons/01-first.json")
        self.assertEqual(len(report.created), 4)  # the course and three lessons
        self.assertTrue(any("01-first.json" in line for line in report.created))
        self.assertEqual(report.database, importer.settings.DATABASES["default"]["NAME"])

    def test_second_import_without_changes_is_all_unchanged(self) -> None:
        self.write_standard()
        import_course(self.root)
        revisions = Revision.objects.count()

        report = import_course(self.root)

        self.assertEqual(Revision.objects.count(), revisions)
        self.assertEqual(len(report.unchanged), 4)
        self.assertEqual(report.created + report.updated + report.refused, [])

    def test_changed_lesson_updates_row_and_adds_revision(self) -> None:
        self.write_standard()
        import_course(self.root)
        second = self.lessons()[1]
        revisions = Revision.objects.filter(object_id=str(second.pk)).count()

        # Lesson 2 moves to the links chapter; then lesson 3 is in it too.
        self.write_lesson(
            "02-second.json", lesson_data("second", chapter="links", title="Second, renamed")
        )
        report = import_course(self.root)

        second.refresh_from_db()
        self.assertEqual(second.title, "Second, renamed")
        self.assertEqual(second.chapter_id, self.chapter("links").pk)
        self.assertFalse(second.live)
        self.assertEqual(Revision.objects.filter(object_id=str(second.pk)).count(), revisions + 1)
        record = CourseImportRecord.objects.get(page=second)
        self.assertEqual(record.revision_id, second.latest_revision_id)
        self.assertEqual(len(report.updated), 1)
        self.assertIn("02-second.json", report.updated[0])

    def test_renamed_file_slug_updates_the_same_page(self) -> None:
        self.write_standard()
        import_course(self.root)
        second = self.lessons()[1]

        self.write_lesson("02-second.json", lesson_data("second-renamed"))
        report = import_course(self.root)

        second.refresh_from_db()
        self.assertEqual(second.slug, "second-renamed")
        self.assertEqual(len(self.lessons()), 3)
        self.assertEqual(len(report.updated), 1)
        self.assertEqual(report.created + report.orphaned, [])

    def test_record_match_wins_over_a_slug_another_lesson_gives_up(self) -> None:
        self.write_standard()
        import_course(self.root)
        first, second = self.lessons()[:2]

        # File 2 takes the slug "first"; file 1 moves on to "zeta". Matching by
        # slug would give file 2 the page of lesson 1.
        self.write_lesson("01-first.json", lesson_data("zeta"))
        self.write_lesson("02-second.json", lesson_data("first"))
        report = import_course(self.root)

        first.refresh_from_db()
        second.refresh_from_db()
        self.assertEqual((first.slug, first.lesson_number), ("zeta", 1))
        self.assertEqual((second.slug, second.lesson_number), ("first", 2))
        self.assertEqual(len(report.updated), 2)
        self.assertEqual(report.created + report.orphaned, [])

    def test_slug_of_an_orphaned_lesson_is_not_taken_over(self) -> None:
        self.write_standard()
        import_course(self.root)
        first, second = self.lessons()[:2]

        (self.root / "lessons/01-first.json").unlink()
        self.write_lesson("02-second.json", lesson_data("first"))
        problems = self.problems()

        self.assertTrue(any("02-second.json" in p and "'first'" in p for p in problems), problems)
        first.refresh_from_db()
        self.assertEqual(first.slug, "first")

    def test_two_lessons_can_swap_slugs(self) -> None:
        self.write_standard()
        import_course(self.root)
        first, second = self.lessons()[:2]

        self.write_lesson("01-first.json", lesson_data("second"))
        self.write_lesson("02-second.json", lesson_data("first"))
        report = import_course(self.root)

        first.refresh_from_db()
        second.refresh_from_db()
        self.assertEqual(first.slug, "second")
        self.assertEqual(second.slug, "first")
        self.assertEqual(len(self.lessons()), 3)
        self.assertEqual(len(report.updated), 2)
        latest = second.get_latest_revision_as_object()
        self.assertEqual(latest.slug, "first")

    def test_renumbered_file_updates_the_lesson_number(self) -> None:
        self.write_lesson("01-first.json", lesson_data("first"))
        self.write_lesson("02-second.json", lesson_data("second"))
        import_course(self.root)

        (self.root / "lessons/02-second.json").rename(self.root / "lessons/05-second.json")
        report = import_course(self.root)

        numbers = {le.slug: le.lesson_number for le in self.lessons()}
        self.assertEqual(numbers, {"first": 1, "second": 5})
        self.assertEqual(report.orphaned, [])
        self.assertEqual(
            CourseImportRecord.objects.get(page__slug="second").source, "lessons/05-second.json"
        )

    def test_live_lesson_is_refused(self) -> None:
        self.write_standard()
        import_course(self.root)
        first = self.lessons()[0]
        CourseImportRecord.objects.get(page=first).revision.publish()

        self.write_lesson("01-first.json", lesson_data("first", title="Changed"))
        report = import_course(self.root)

        first.refresh_from_db()
        self.assertTrue(first.live)
        self.assertEqual(first.title, "Lesson first")
        self.assertEqual(len(report.refused), 1)
        self.assertIn("01-first.json", report.refused[0])
        self.assertIn("live", report.refused[0])

    def test_lesson_edited_in_wagtail_is_refused(self) -> None:
        self.write_standard()
        import_course(self.root)
        first = self.lessons()[0]
        first.title = "Edited by a person"
        first.save_revision()
        revisions = Revision.objects.filter(object_id=str(first.pk)).count()

        self.write_lesson("01-first.json", lesson_data("first", title="Changed"))
        report = import_course(self.root)

        self.assertEqual(Revision.objects.filter(object_id=str(first.pk)).count(), revisions)
        self.assertEqual(len(report.refused), 1)
        self.assertIn("edited in Wagtail", report.refused[0])

    def test_lesson_not_made_by_the_importer_is_refused(self) -> None:
        self.write_standard()
        import_course(self.root)
        course = self.course()
        course.add_child(
            instance=LessonPage(
                title="Hand made", slug="hand", lesson_number=9, intro="<p>i</p>", live=False
            )
        )
        self.write_lesson("09-hand.json", lesson_data("hand", chapter="links"))

        report = import_course(self.root)

        self.assertEqual(LessonPage.objects.get(slug="hand").title, "Hand made")
        self.assertEqual(len(report.refused), 1)
        self.assertIn("not made by the importer", report.refused[0])

    def test_slug_taken_by_another_page_of_the_course_is_a_problem(self) -> None:
        self.write_standard()
        import_course(self.root)
        self.course().add_child(
            instance=LessonPage(
                title="Hand made", slug="hand", lesson_number=9, intro="<p>i</p>", live=False
            )
        )
        self.write_lesson("02-second.json", lesson_data("hand"))

        problems = self.problems()

        self.assertTrue(any("02-second.json" in p and "'hand'" in p for p in problems), problems)

    def test_removed_file_is_reported_orphaned_and_kept(self) -> None:
        self.write_standard()
        import_course(self.root)

        (self.root / "lessons/02-second.json").unlink()
        report = import_course(self.root)

        self.assertTrue(LessonPage.objects.filter(slug="second").exists())
        self.assertEqual(len(report.orphaned), 1)
        self.assertIn("02-second.json", report.orphaned[0])

    def test_lessons_still_import_into_a_refused_course(self) -> None:
        self.write_standard()
        import_course(self.root)
        course = self.course()
        course.save_revision()  # a person edited the course in Wagtail

        self.write_lesson("04-more.json", lesson_data("more", chapter="links"))
        report = import_course(self.root)

        self.assertEqual(len(report.refused), 1)
        more = LessonPage.objects.get(slug="more")
        self.assertEqual(more.chapter_id, self.chapter("links").pk)

    def test_refused_course_checks_skills_against_its_own_rows(self) -> None:
        self.write_standard()
        import_course(self.root)
        self.course().save_revision()  # a person edited the course in Wagtail
        # The files add a skill to the tags chapter and drop the links one.
        data = course_data()
        data["chapters"][0]["skills"].append({"slug": "tags-new", "name": "New"})
        data["chapters"][1]["skills"] = []
        self.write("course.json", data)
        # Only in the files: a problem, since the course keeps its rows.
        self.write_lesson("04-new.json", lesson_data("new", cards=[quiz("tags-new")]))
        problems = self.problems()
        self.assertTrue(any("04-new.json" in p and "tags-new" in p for p in problems), problems)

        # Only in the rows: accepted.
        self.write_lesson(
            "04-new.json", lesson_data("new", chapter="links", cards=[quiz("links-a")])
        )
        report = import_course(self.root)
        self.assertTrue(LessonPage.objects.filter(slug="new").exists())
        self.assertEqual(len(report.refused), 1)

    def test_new_chapter_of_a_refused_course_is_a_problem(self) -> None:
        self.write_standard()
        import_course(self.root)
        self.course().save_revision()
        data = course_data()
        data["chapters"].append({"key": "forms", "title": "Forms", "skills": []})
        self.write("course.json", data)
        self.write_lesson("04-form.json", lesson_data("form", chapter="forms", cards=[quiz()]))

        problems = self.problems()

        self.assertTrue(any("04-form.json" in p and "forms" in p for p in problems), problems)
        self.assertFalse(LessonPage.objects.filter(slug="form").exists())

    # --- all or nothing ----------------------------------------------------

    def test_one_bad_card_means_nothing_is_written(self) -> None:
        for number in range(1, 6):
            cards: list[dict[str, Any]] = [
                {"type": "text", "value": f"<p>{n}</p>"} for n in range(4)
            ]
            cards.append(quiz())
            if number == 3:
                cards[4] = quiz(question="")  # card 5: a quiz needs a question
            self.write_lesson(f"0{number}-l{number}.json", lesson_data(f"l{number}", cards=cards))

        problems = self.problems()

        self.assert_nothing_written()
        self.assertTrue(
            any("lessons/03-l3.json" in p and "card 5" in p for p in problems), problems
        )

    def test_a_failure_while_writing_rolls_everything_back(self) -> None:
        self.write_standard()
        real = importer._create_lesson
        calls: list[int] = []

        def failing(*args: Any, **kwargs: Any) -> Any:
            calls.append(1)
            if len(calls) == 2:
                raise RuntimeError("disk full")
            return real(*args, **kwargs)

        with mock.patch.object(importer, "_create_lesson", side_effect=failing):
            with self.assertRaises(RuntimeError):
                import_course(self.root)

        self.assert_nothing_written()

    def test_publish_time_rules_apply_to_drafts(self) -> None:
        self.write_lesson(
            "01-first.json", lesson_data("first", cards=[{"type": "text", "value": "<p>x</p>"}])
        )

        problems = self.problems()

        self.assertTrue(
            any("01-first.json" in p and "must end with a quiz" in p for p in problems), problems
        )
        self.assert_nothing_written()

    def test_misplaced_skill_tag_is_a_problem(self) -> None:
        # A lesson of the first chapter uses a skill of the second.
        self.write_lesson("01-first.json", lesson_data("first", cards=[quiz("links-a")]))

        problems = self.problems()

        self.assertTrue(any("01-first.json" in p and "links-a" in p for p in problems), problems)

    def test_earlier_chapter_skill_is_allowed(self) -> None:
        self.write_lesson("01-first.json", lesson_data("first"))
        self.write_lesson("02-link.json", lesson_data("link", chapter="links", cards=[quiz()]))

        import_course(self.root)

        self.assertEqual(len(self.lessons()), 2)

    def test_order_is_checked_across_the_whole_course(self) -> None:
        self.write_standard()
        import_course(self.root)
        # A chapter quiz that is not the last lesson of its chapter.
        self.write_lesson("01-first.json", lesson_data("first", is_chapter_quiz=True))

        problems = self.problems()

        self.assertTrue(any("must be its chapter's last lesson" in p for p in problems), problems)

    def test_order_counts_lessons_already_under_the_course(self) -> None:
        self.write_lesson("01-first.json", lesson_data("first"))
        self.write_lesson("05-links.json", lesson_data("links", chapter="links"))
        import_course(self.root)
        # A lesson made in Wagtail, in the links chapter, numbered 2.
        self.course().add_child(
            instance=LessonPage(
                title="Hand made",
                slug="hand",
                lesson_number=2,
                intro="<p>i</p>",
                chapter=self.chapter("links"),
                live=False,
            )
        )
        # Lesson 3 in the tags chapter now follows a links lesson.
        self.write_lesson("03-second.json", lesson_data("second"))

        problems = self.problems()

        self.assertTrue(any("one after another" in p for p in problems), problems)

    def test_unknown_concept_slug_is_a_problem(self) -> None:
        ConceptLesson.objects.create(title="Known", slug="known")
        cards = [
            {"type": "concept_card", "lesson": "known"},
            {"type": "concept_card", "lesson": "missing"},
            quiz(),
        ]
        self.write_lesson("01-first.json", lesson_data("first", cards=cards))

        problems = self.problems()

        self.assertEqual(len([p for p in problems if "missing" in p]), 1, problems)
        self.assertTrue(any("01-first.json" in p and "card 2" in p for p in problems), problems)
        self.assertFalse(any("known'" in p for p in problems), problems)

    def test_odd_values_are_problems_not_crashes(self) -> None:
        bad_quiz = quiz()
        bad_quiz["skill"] = 5
        cards = [{"type": "concept_card", "lesson": ["x"]}, bad_quiz]
        self.write_lesson("01-first.json", lesson_data("first", cards=cards))

        problems = self.problems()

        self.assertIn(
            "lessons/01-first.json: card 1 (concept_card): 'lesson' must be a concept lesson slug",
            problems,
        )
        self.assertIn(
            "lessons/01-first.json: card 2 (quiz): 'skill' must be a skill slug", problems
        )
        self.assertEqual(len(problems), 2, problems)

    def test_options_that_are_not_a_list_are_a_problem(self) -> None:
        self.write_lesson("01-first.json", lesson_data("first", cards=[quiz(options=5)]))

        problems = self.problems()

        self.assertTrue(any("card 1 (quiz)" in p and "options" in p for p in problems), problems)
        self.assert_nothing_written()

    def test_lesson_rules_that_cannot_run_on_a_broken_card_are_a_problem(self) -> None:
        # read_course catches the odd values found so far; this guards the rest.
        self.write_lesson("01-first.json", lesson_data("first", cards=[quiz(question="")]))

        with mock.patch.object(importer, "content_problems", side_effect=TypeError("odd")):
            problems = self.problems()

        self.assertIn(
            "lessons/01-first.json: card 1 (quiz): question: This field is required.", problems
        )
        self.assertTrue(any("checked once the errors above are fixed" in p for p in problems))
        self.assert_nothing_written()

    def test_known_concept_slug_is_saved_as_its_lesson(self) -> None:
        concept = ConceptLesson.objects.create(title="Known", slug="known")
        cards = [{"type": "concept_card", "lesson": "known"}, quiz()]
        self.write_lesson("01-first.json", lesson_data("first", cards=cards))

        import_course(self.root)

        lesson = self.lessons()[0]
        revision_content = lesson.get_latest_revision_as_object().content
        self.assertEqual(revision_content[0].value["lesson"], concept)

    def test_file_problems_stop_the_import(self) -> None:
        self.write_lesson("01-first.json", lesson_data("first", chapter="nope"))

        problems = self.problems()

        self.assertTrue(any("01-first.json" in p and "nope" in p for p in problems), problems)
        self.assert_nothing_written()

    def test_missing_learning_index_is_reported_by_a_dry_run(self) -> None:
        self.index.delete()
        self.write_standard()

        problems = self.problems(dry_run=True)

        self.assertTrue(any("learning index" in p for p in problems), problems)

    def test_dry_run_writes_nothing(self) -> None:
        self.write_standard()

        report = import_course(self.root, dry_run=True)

        self.assert_nothing_written()
        self.assertIsInstance(report, ImportReport)
        self.assertEqual(
            report.created,
            [
                "course html-basics (course.json): would be created, published and private "
                "to editors",
                "lesson first (lessons/01-first.json): would be created as a draft",
                "lesson second (lessons/02-second.json): would be created as a draft",
                "lesson links (lessons/03-links.json): would be created as a draft",
            ],
        )
        self.assertEqual(report.updated + report.unchanged + report.refused, [])

    def test_dry_run_of_a_reimport_lists_what_it_would_do(self) -> None:
        self.write_standard()
        import_course(self.root)
        LessonPage.objects.get(slug="links").save_revision()  # edited by a person
        revisions = Revision.objects.count()
        self.write_lesson("01-first.json", lesson_data("first", title="Changed"))
        self.write_lesson("03-links.json", lesson_data("links", chapter="links", title="Changed"))
        (self.root / "lessons/02-second.json").unlink()
        self.write_lesson("04-more.json", lesson_data("more", chapter="links"))

        report = import_course(self.root, dry_run=True)

        self.assertEqual(Revision.objects.count(), revisions)
        self.assertFalse(LessonPage.objects.filter(slug="more").exists())
        self.assertEqual(LessonPage.objects.get(slug="first").title, "Lesson first")
        self.assertEqual(report.unchanged, ["course html-basics (course.json): unchanged"])
        self.assertEqual(
            report.updated,
            ["lesson first (lessons/01-first.json): would be updated, still a draft"],
        )
        self.assertEqual(
            report.refused,
            [
                "lesson links (lessons/03-links.json): edited in Wagtail since the last "
                "import, would be not touched"
            ],
        )
        self.assertEqual(
            report.created, ["lesson more (lessons/04-more.json): would be created as a draft"]
        )
        self.assertEqual(
            report.orphaned, ["lesson second: its file lessons/02-second.json is gone, kept"]
        )
