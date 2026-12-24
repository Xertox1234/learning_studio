"""Tests for importing a course outline: the course page, its chapters and skills."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase
from django.urls import reverse
from wagtail.models import Page, PageViewRestriction
from wagtail.test.utils import WagtailTestUtils

from apps.blog.course_import.files import ChapterSpec, CourseSpec, SkillSpec, read_course
from apps.blog.course_import.importer import ImportProblems, ImportReport, import_outline
from apps.blog.models import (
    CourseChapter,
    CourseImportRecord,
    CoursePage,
    CourseSkill,
    LearningIndexPage,
    LessonPage,
)

User = get_user_model()


def make_spec(**changes: object) -> CourseSpec:
    spec = CourseSpec(
        slug="html-basics",
        course_code="HTML101",
        title="HTML basics",
        short_description="Learn HTML.",
        detailed_description="<p>All about <b>HTML</b>.</p>",
        difficulty_level="beginner",
        estimated_duration="2 hours",
        is_free=True,
        chapters=[
            ChapterSpec(
                key="tags",
                title="Tags",
                description="What tags are",
                skills=[
                    SkillSpec(slug="tags-basic", name="Basic tags", description="d"),
                    SkillSpec(slug="tags-nest", name="Nesting", description=""),
                ],
            ),
            ChapterSpec(
                key="links",
                title="Links",
                description="",
                skills=[SkillSpec(slug="links-a", name="Anchors", description="")],
            ),
        ],
        welcome=[],
        source_hash="a" * 64,
    )
    for name, value in changes.items():
        setattr(spec, name, value)
    return spec


def new_report() -> ImportReport:
    return ImportReport(
        database="test", created=[], updated=[], unchanged=[], refused=[], orphaned=[], kept=[]
    )


class ImportOutlineTests(WagtailTestUtils, TestCase):
    def setUp(self) -> None:
        root = Page.objects.get(depth=1)
        self.index = root.add_child(instance=LearningIndexPage(title="Learn", slug="learn"))

    def import_(self, spec: CourseSpec | None = None) -> tuple[CoursePage, ImportReport]:
        report = new_report()
        course = import_outline(spec or make_spec(), report)
        return course, report

    def chapters(self, course: CoursePage) -> list[CourseChapter]:
        return list(CourseChapter.objects.filter(page=course).order_by("sort_order"))

    def test_creates_a_published_private_course(self) -> None:
        course, report = self.import_()

        course = CoursePage.objects.get(pk=course.pk)
        self.assertTrue(course.live)
        self.assertEqual(course.get_parent().specific, self.index)
        self.assertEqual(course.course_code, "HTML101")
        self.assertEqual(course.detailed_description, "<p>All about <b>HTML</b>.</p>")
        self.assertFalse(CoursePage.objects.live().public().filter(pk=course.pk).exists())
        restriction = PageViewRestriction.objects.get(page=course)
        self.assertEqual(restriction.restriction_type, PageViewRestriction.GROUPS)
        self.assertEqual(
            sorted(restriction.groups.values_list("name", flat=True)), ["Editors", "Moderators"]
        )
        self.assertEqual([c.title for c in self.chapters(course)], ["Tags", "Links"])
        self.assertEqual(
            list(
                CourseSkill.objects.filter(chapter__page=course)
                .order_by("chapter__sort_order", "sort_order")
                .values_list("slug", flat=True)
            ),
            ["tags-basic", "tags-nest", "links-a"],
        )
        record = CourseImportRecord.objects.get(page=course)
        self.assertEqual(record.source, "course.json")
        self.assertEqual(record.source_hash, "a" * 64)
        self.assertEqual(record.revision_id, course.live_revision_id)
        self.assertFalse(record.edited_since_import())
        chapter_ids = {c.title: c.pk for c in self.chapters(course)}
        self.assertEqual(
            record.chapter_keys, {"tags": chapter_ids["Tags"], "links": chapter_ids["Links"]}
        )
        self.assertEqual(len(report.created), 1)
        self.assertEqual(report.updated + report.unchanged + report.refused, [])

    def test_stores_the_welcome_in_the_page_and_its_revision(self) -> None:
        welcome = [{"title": "Hello", "text": ["First."], "pictures": ["orb"]}]

        course, _ = self.import_(make_spec(welcome=welcome))

        page = CoursePage.objects.get(pk=course.pk)
        self.assertEqual(page.welcome, welcome)
        self.assertEqual(page.get_latest_revision().as_object().welcome, welcome)
        # Read-only in Wagtail: the edit view still opens with a welcome stored.
        self.login()
        response = self.client.get(reverse("wagtailadmin_pages:edit", args=[course.pk]))
        self.assertContains(response, "First.")

    def test_a_change_to_the_welcome_alone_reimports_the_course(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        data: dict[str, object] = {
            "slug": "html-basics",
            "course_code": "HTML101",
            "title": "HTML basics",
            "short_description": "Learn HTML.",
            "detailed_description": "<p>All about HTML.</p>",
            "difficulty_level": "beginner",
            "chapters": [{"key": "tags", "title": "Tags"}],
        }

        def import_files(**welcome: object) -> tuple[CoursePage, ImportReport]:
            path = Path(tmp.name) / "course.json"
            path.write_text(json.dumps({**data, **welcome}))
            spec, _, _ = read_course(Path(tmp.name))
            assert spec is not None
            course, report = self.import_(spec)
            return CoursePage.objects.get(pk=course.pk), report

        first = [{"title": "Hello", "chapters": True}]
        second = [{"title": "Welcome", "chapters": True}]
        course, _ = import_files(welcome=first)
        self.assertEqual(course.welcome, first)

        course, report = import_files(welcome=second)
        self.assertEqual(course.welcome, second)
        self.assertEqual(len(report.updated), 1)
        self.assertFalse(CoursePage.objects.live().public().filter(pk=course.pk).exists())

        course, report = import_files()
        self.assertEqual(course.welcome, [])
        self.assertEqual(len(report.updated), 1)
        self.assertFalse(CoursePage.objects.live().public().filter(pk=course.pk).exists())

    def test_course_is_absent_from_the_course_list_api(self) -> None:
        self.import_()
        learner = User.objects.create_user(  # nosec B106 - test fixture
            username="learner", email="learner@example.com", password="testpass123"
        )
        self.client.force_login(learner)

        response = self.client.get(reverse("api:courses-list"))

        self.assertEqual(response.status_code, 200)
        self.assertNotIn("html-basics", response.content.decode())
        # The same course without its restriction is listed, so the check above means something.
        PageViewRestriction.objects.all().delete()
        response = self.client.get(reverse("api:courses-list"))
        self.assertIn("html-basics", response.content.decode())

    def test_reimport_keeps_chapter_and_skill_ids_after_rename_and_reorder(self) -> None:
        course, _ = self.import_()
        tags, links = self.chapters(course)
        skill_ids = dict(CourseSkill.objects.filter(chapter__page=course).values_list("slug", "pk"))
        lesson = course.add_child(
            instance=LessonPage(
                title="Lesson", slug="lesson", lesson_number=1, intro="<p>i</p>", chapter=tags
            )
        )

        spec = make_spec(source_hash="b" * 64)
        spec.chapters[0].title = "HTML tags"
        spec.chapters[0].skills.reverse()
        spec.chapters.reverse()
        course, report = self.import_(spec)

        chapters = self.chapters(course)
        self.assertEqual([c.pk for c in chapters], [links.pk, tags.pk])
        self.assertEqual([c.title for c in chapters], ["Links", "HTML tags"])
        self.assertEqual(
            dict(CourseSkill.objects.filter(chapter__page=course).values_list("slug", "pk")),
            skill_ids,
        )
        self.assertEqual(
            list(
                CourseSkill.objects.filter(chapter=tags.pk)
                .order_by("sort_order")
                .values_list("slug", flat=True)
            ),
            ["tags-nest", "tags-basic"],
        )
        lesson.refresh_from_db()
        self.assertEqual(lesson.chapter_id, tags.pk)
        self.assertEqual(len(report.updated), 1)
        record = CourseImportRecord.objects.get(page=course)
        self.assertEqual(record.source_hash, "b" * 64)
        self.assertEqual(record.chapter_keys, {"tags": tags.pk, "links": links.pk})
        self.assertEqual(record.revision_id, CoursePage.objects.get(pk=course.pk).live_revision_id)

    def test_reimport_adds_a_new_chapter_and_skill(self) -> None:
        course, _ = self.import_()
        spec = make_spec(source_hash="b" * 64)
        spec.chapters[1].skills.append(SkillSpec(slug="links-b", name="Targets", description=""))
        spec.chapters.append(ChapterSpec(key="forms", title="Forms", description="", skills=[]))

        course, _ = self.import_(spec)

        chapters = self.chapters(course)
        self.assertEqual([c.title for c in chapters], ["Tags", "Links", "Forms"])
        self.assertEqual(
            CourseImportRecord.objects.get(page=course).chapter_keys["forms"], chapters[2].pk
        )
        self.assertTrue(CourseSkill.objects.filter(chapter=chapters[1], slug="links-b").exists())

    def test_published_revision_holds_the_ids_of_new_rows(self) -> None:
        """A later publish from Wagtail must not delete and recreate rows the import added."""
        course, _ = self.import_()
        spec = make_spec(source_hash="b" * 64)
        spec.chapters[1].skills.append(SkillSpec(slug="links-b", name="Targets", description=""))
        spec.chapters.append(ChapterSpec(key="forms", title="Forms", description="", skills=[]))
        course, _ = self.import_(spec)
        forms = self.chapters(course)[2]
        lesson = course.add_child(
            instance=LessonPage(
                title="Lesson", slug="lesson", lesson_number=1, intro="<p>i</p>", chapter=forms
            )
        )
        chapter_ids = [c.pk for c in self.chapters(course)]
        skill_ids = sorted(
            CourseSkill.objects.filter(chapter__page=course).values_list("pk", flat=True)
        )

        # The revision itself, as reverting to it or comparing against it would load it.
        latest = CoursePage.objects.get(pk=course.pk).get_latest_revision().as_object()
        self.assertEqual([c.pk for c in latest.chapters.all()], chapter_ids)
        self.assertEqual(
            sorted(s.pk for c in latest.chapters.all() for s in c.skills.all()), skill_ids
        )
        latest.save_revision().publish()

        self.assertEqual([c.pk for c in self.chapters(course)], chapter_ids)
        self.assertEqual(
            sorted(CourseSkill.objects.filter(chapter__page=course).values_list("pk", flat=True)),
            skill_ids,
        )
        lesson.refresh_from_db()
        self.assertEqual(lesson.chapter_id, forms.pk)

    def test_kept_chapters_follow_the_files_chapters(self) -> None:
        course, _ = self.import_()
        tags, links = self.chapters(course)

        spec = make_spec(source_hash="b" * 64)
        spec.chapters = [spec.chapters[1]]
        course, report = self.import_(spec)

        self.assertEqual([c.pk for c in self.chapters(course)], [links.pk, tags.pk])
        self.assertEqual(
            CourseImportRecord.objects.get(page=course).chapter_keys,
            {"links": links.pk, "tags": tags.pk},
        )
        self.assertEqual(len(report.kept), 1)

    def test_chapter_and_skill_missing_from_files_are_kept_and_reported(self) -> None:
        course, _ = self.import_()
        tags, links = self.chapters(course)
        nest_id = CourseSkill.objects.get(slug="tags-nest").pk

        spec = make_spec(source_hash="b" * 64)
        spec.chapters = [spec.chapters[0]]
        spec.chapters[0].skills = [spec.chapters[0].skills[0]]
        course, report = self.import_(spec)

        self.assertEqual([c.pk for c in self.chapters(course)], [tags.pk, links.pk])
        self.assertTrue(CourseSkill.objects.filter(pk=nest_id, chapter=tags.pk).exists())
        self.assertTrue(CourseSkill.objects.filter(slug="links-a", chapter=links.pk).exists())
        self.assertEqual(len(report.kept), 2)
        self.assertTrue(any("Links" in line for line in report.kept))
        self.assertTrue(any("tags-nest" in line for line in report.kept))
        self.assertEqual(
            CourseImportRecord.objects.get(page=course).chapter_keys,
            {"tags": tags.pk, "links": links.pk},
        )

    def test_skill_moved_to_another_chapter_keeps_its_row(self) -> None:
        course, _ = self.import_()
        tags, links = self.chapters(course)
        nest_id = CourseSkill.objects.get(slug="tags-nest").pk

        spec = make_spec(source_hash="b" * 64)
        moved = spec.chapters[0].skills.pop()
        spec.chapters[1].skills.append(moved)
        course, report = self.import_(spec)

        rows = CourseSkill.objects.filter(chapter__page=course, slug="tags-nest")
        self.assertEqual([(s.pk, s.chapter_id) for s in rows], [(nest_id, links.pk)])
        self.assertEqual(report.kept, [])

    def test_skill_moved_to_a_new_chapter_keeps_its_row(self) -> None:
        course, _ = self.import_()
        nest_id = CourseSkill.objects.get(slug="tags-nest").pk

        spec = make_spec(source_hash="b" * 64)
        moved = spec.chapters[0].skills.pop()
        spec.chapters.append(
            ChapterSpec(key="forms", title="Forms", description="", skills=[moved])
        )
        course, _ = self.import_(spec)

        forms = self.chapters(course)[2]
        rows = CourseSkill.objects.filter(chapter__page=course, slug="tags-nest")
        self.assertEqual([(s.pk, s.chapter_id) for s in rows], [(nest_id, forms.pk)])
        latest = CoursePage.objects.get(pk=course.pk).get_latest_revision().as_object()
        self.assertEqual([s.pk for s in latest.chapters.all()[2].skills.all()], [nest_id])

    def test_dropped_then_restored_chapter_keeps_its_row(self) -> None:
        course, _ = self.import_()
        tags, links = self.chapters(course)
        lesson = course.add_child(
            instance=LessonPage(
                title="Lesson", slug="lesson", lesson_number=1, intro="<p>i</p>", chapter=links
            )
        )

        dropped = make_spec(source_hash="b" * 64)
        dropped.chapters = [dropped.chapters[0]]
        course, _ = self.import_(dropped)
        self.assertEqual(
            CourseImportRecord.objects.get(page=course).chapter_keys,
            {"tags": tags.pk, "links": links.pk},
        )
        course, report = self.import_(make_spec(source_hash="c" * 64))

        self.assertEqual([c.pk for c in self.chapters(course)], [tags.pk, links.pk])
        self.assertEqual(report.kept, [])
        lesson.refresh_from_db()
        self.assertEqual(lesson.chapter_id, links.pk)

    def test_create_needs_both_restriction_groups(self) -> None:
        Group.objects.filter(name="Moderators").delete()

        with self.assertRaises(ImportProblems) as caught:
            self.import_()

        self.assertIn("Moderators", str(caught.exception.problems[0]))
        self.assertFalse(CoursePage.objects.filter(slug="html-basics").exists())

    def test_refused_and_unchanged_courses_do_not_need_the_groups(self) -> None:
        course, _ = self.import_()
        Group.objects.filter(name__in=["Editors", "Moderators"]).delete()

        _, report = self.import_()
        self.assertEqual(len(report.unchanged), 1)

        PageViewRestriction.objects.filter(page=course).delete()
        _, report = self.import_(make_spec(source_hash="b" * 64))
        self.assertEqual(len(report.refused), 1)

    def test_refuses_a_public_course(self) -> None:
        course, _ = self.import_()
        PageViewRestriction.objects.filter(page=course).delete()
        revisions = course.revisions.count()

        spec = make_spec(source_hash="b" * 64, title="Renamed")
        _, report = self.import_(spec)

        course = CoursePage.objects.get(pk=course.pk)
        self.assertEqual(course.title, "HTML basics")
        self.assertEqual(course.revisions.count(), revisions)
        self.assertEqual(CourseImportRecord.objects.get(page=course).source_hash, "a" * 64)
        self.assertEqual(len(report.refused), 1)
        self.assertEqual(report.updated + report.created, [])

    def test_refuses_a_course_edited_in_wagtail(self) -> None:
        course, _ = self.import_()
        course = CoursePage.objects.get(pk=course.pk)
        course.save_revision()
        revisions = course.revisions.count()

        spec = make_spec(source_hash="b" * 64, title="Renamed")
        _, report = self.import_(spec)

        course = CoursePage.objects.get(pk=course.pk)
        self.assertEqual(course.title, "HTML basics")
        self.assertEqual(course.revisions.count(), revisions)
        self.assertEqual(len(report.refused), 1)
        self.assertEqual(report.updated, [])

    def test_refuses_a_private_course_with_no_import_record(self) -> None:
        course, _ = self.import_()
        CourseImportRecord.objects.filter(page=course).delete()
        self.assertTrue(course.get_view_restrictions().exists())
        revisions = course.revisions.count()
        chapters = [(c.pk, c.title) for c in self.chapters(course)]

        spec = make_spec(source_hash="b" * 64, title="Renamed")
        _, report = self.import_(spec)

        course = CoursePage.objects.get(pk=course.pk)
        self.assertEqual(course.title, "HTML basics")
        self.assertEqual(course.revisions.count(), revisions)
        self.assertEqual([(c.pk, c.title) for c in self.chapters(course)], chapters)
        self.assertFalse(CourseImportRecord.objects.filter(page=course).exists())
        self.assertEqual(len(report.refused), 1)
        self.assertIn("not made by the importer", report.refused[0])
        self.assertEqual(report.updated + report.created, [])

    def test_unchanged_course_saves_no_revision(self) -> None:
        course, _ = self.import_()
        revisions = course.revisions.count()

        _, report = self.import_()

        self.assertEqual(CoursePage.objects.get(pk=course.pk).revisions.count(), revisions)
        self.assertEqual(len(report.unchanged), 1)
        self.assertEqual(report.updated + report.created + report.refused, [])

    def test_duplicate_course_code_is_a_problem(self) -> None:
        self.import_()

        with self.assertRaises(ImportProblems) as caught:
            self.import_(make_spec(slug="other-course"))

        self.assertIn("HTML101", str(caught.exception.problems[0]))
        self.assertFalse(CoursePage.objects.filter(slug="other-course").exists())

    def test_no_learning_index_is_a_problem(self) -> None:
        self.index.delete()

        with self.assertRaises(ImportProblems) as caught:
            self.import_()

        self.assertEqual(caught.exception.problems[0].path, "course.json")
