"""Tests for CourseImportRecord."""

from django.contrib.auth import get_user_model
from django.test import TestCase
from wagtail.models import Page

from apps.blog.models import CourseImportRecord, CoursePage, SkillLevel

User = get_user_model()


class CourseImportRecordTests(TestCase):
    def setUp(self) -> None:
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        editor = User.objects.create_superuser(  # nosec B106 - test fixture
            username="editor", email="editor@example.com", password="testpass123"
        )
        level = SkillLevel.objects.create(name="Beginner", slug="beginner-record", order=1)
        self.course = root.add_child(
            instance=CoursePage(
                title="Course",
                slug="course",
                course_code="C1",
                short_description="s",
                detailed_description="d",
                difficulty_level="beginner",
                estimated_duration=1,
                is_free=True,
                instructor=editor,
                skill_level=level,
                live=True,
            )
        )

    def test_record_is_deleted_with_its_page(self) -> None:
        CourseImportRecord.objects.create(
            page=self.course, source="course.json", source_hash="0" * 64
        )
        self.course.delete()
        self.assertEqual(CourseImportRecord.objects.count(), 0)

    def test_edited_since_import_compares_latest_revision(self) -> None:
        revision = self.course.save_revision()
        record = CourseImportRecord.objects.create(
            page=self.course, source="course.json", source_hash="0" * 64, revision=revision
        )
        self.assertFalse(record.edited_since_import())

        self.course.save_revision()
        record = CourseImportRecord.objects.get(pk=record.pk)
        self.assertTrue(record.edited_since_import())
