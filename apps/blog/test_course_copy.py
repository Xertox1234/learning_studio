"""Copying a course in Wagtail gives a whole second course that clashes with nothing."""

from __future__ import annotations

from collections import Counter

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.urls import reverse
from wagtail.models import Page

from apps.blog.models import (
    CourseChapter,
    CoursePage,
    CourseSkill,
    ExercisePage,
    LearningIndexPage,
    LessonPage,
    StepBasedExercisePage,
)

User = get_user_model()

PUBLISH = {"publish_copies": "on"}


class CourseCopyCase(TestCase):

    def setUp(self) -> None:
        self.index = Page.objects.get(depth=1).add_child(
            instance=LearningIndexPage(title="Learn", slug="learn-copy")
        )
        self.admin = User.objects.create_superuser(username="copier", email="c@example.com")
        self.client.force_login(self.admin)
        self.course = self.add_course("PY101")
        chapter = CourseChapter(title="Basics", sort_order=0)
        chapter.skills = [CourseSkill(slug="print", name="Printing")]
        # The same title twice, so a title alone does not name a chapter.
        self.course.chapters = [
            chapter,
            CourseChapter(title="More", sort_order=1),
            CourseChapter(title="More", sort_order=2),
        ]
        self.course.save()
        # Next to each other on purpose: the exercise's copy can't be "practice",
        # and "practice-2" and "practice-3" belong to siblings copied after it.
        self.add_exercise(self.course, "practice")
        lesson = self.add_lesson("practice-2", 1)
        self.add_exercise(lesson, "inner")
        self.course.add_child(instance=StepBasedExercisePage(title="S", slug="practice-3"))
        self.add_lesson("last", 2)
        for page in self.course.get_descendants(inclusive=True).specific():
            page.save_revision(clean=False).publish()
        self.course.refresh_from_db()

    def add_course(self, code: str) -> CoursePage:
        course: CoursePage = self.index.add_child(
            instance=CoursePage(
                title=code,
                slug=code.lower(),
                course_code=code,
                short_description="s",
                detailed_description="d",
            )
        )
        return course

    def add_lesson(self, slug: str, number: int) -> LessonPage:
        lesson: LessonPage = self.course.add_child(
            instance=LessonPage(
                title=slug,
                slug=slug,
                lesson_number=number,
                intro="i",
                chapter=self.course.chapters.first(),
            )
        )
        return lesson

    def add_exercise(self, parent: Page, slug: str) -> ExercisePage:
        exercise: ExercisePage = parent.add_child(
            instance=ExercisePage(
                title=slug, slug=slug, exercise_type="project", description="<p>d</p>"
            )
        )
        return exercise

    def copy_in_admin(self, course: CoursePage, slug: str, **extra: str) -> CoursePage:
        response = self.client.post(
            reverse("wagtailadmin_pages:copy", args=(course.pk,)),
            {
                "new_title": "Copy",
                "new_slug": slug,
                "new_parent_page": str(self.index.pk),
                "copy_subpages": "on",
                **extra,
            },
        )
        self.assertEqual(response.status_code, 302)
        copy: CoursePage = CoursePage.objects.get(slug=slug)
        return copy

    def assert_slugs_are_free(self) -> None:
        for page in self.index.get_descendants(inclusive=True):
            slugs = Counter(page.get_children().values_list("slug", flat=True))
            self.assertEqual([slug for slug, count in slugs.items() if count > 1], [])
        for model in (ExercisePage, StepBasedExercisePage):
            shared = Counter(model.objects.values_list("slug", flat=True))
            self.assertEqual([slug for slug, count in shared.items() if count > 1], [])

    def assert_skill_in(self, *courses: CoursePage) -> None:
        for course in courses:
            rows = CourseSkill.objects.filter(chapter__page=course.pk)
            self.assertEqual([skill.slug for skill in rows], ["print"], course.slug)


class CourseCopyTests(CourseCopyCase):
    def test_copying_a_course_twice_copies_the_whole_tree(self) -> None:
        source = list(self.course.get_descendants())
        for number, extra in enumerate((PUBLISH, {}), start=2):
            with self.subTest(extra=extra):
                copy = self.copy_in_admin(self.course, f"copy-{number}", **extra)
                self.assertEqual(copy.course_code, f"PY101-{number}")
                self.assertEqual(copy.live, bool(extra))
                self.assertEqual(copy.chapters.first().skills.get().slug, "print")
                pages = list(copy.get_descendants())
                self.assertEqual(
                    [(page.title, page.specific_class, page.depth) for page in pages],
                    [(page.title, page.specific_class, page.depth) for page in source],
                )
                lessons = LessonPage.objects.child_of(copy).order_by("lesson_number")
                self.assertEqual([x.slug for x in lessons], ["practice-2", "last"])
                self.assert_slugs_are_free()
        self.course.refresh_from_db()
        self.assertEqual(self.course.course_code, "PY101")

    def test_publishing_the_copy_keeps_its_code_and_slugs(self) -> None:
        for slug, extra in (("copy-live", PUBLISH), ("copy-draft", {})):
            copy = self.copy_in_admin(self.course, slug, **extra)
            code = copy.course_code
            with self.subTest(slug=slug):
                # Wagtail copies the original's revisions, code and all.
                first = copy.revisions.order_by("pk").first()
                self.assertEqual(first.content["course_code"], "PY101")
                self.assertEqual(first.as_object().course_code, code)
                copy.get_latest_revision().publish()
                copy.refresh_from_db()
                self.assertTrue(copy.live)
                self.assertEqual(copy.course_code, code)
                self.assert_skill_in(self.course, copy)
                older = first.as_object()
                older.slug = slug
                older.save()
                self.assert_skill_in(self.course, copy)
            for page in copy.get_descendants().specific():
                page.get_latest_revision().publish()
            self.assert_slugs_are_free()

    def test_a_new_code_in_the_originals_draft_stays_with_the_original(self) -> None:
        self.course.course_code = "PY200"
        draft = self.course.save_revision()
        copy = self.copy_in_admin(self.course, "copy-of-draft")
        copy.get_latest_revision().publish()
        draft.publish()
        copy.refresh_from_db()
        self.course.refresh_from_db()
        self.assertEqual((self.course.course_code, copy.course_code), ("PY200", "PY101-2"))

    def test_the_copys_code_fits_the_column(self) -> None:
        course = self.add_course("C" * 20)
        codes = [self.copy_in_admin(course, f"long-{n}").course_code for n in range(2, 11)]
        self.assertEqual(codes[0], "C" * 18 + "-2")
        self.assertEqual(codes[-1], "C" * 17 + "-10")

    def test_an_alias_keeps_its_own_code_when_the_original_is_published(self) -> None:
        alias = self.copy_in_admin(self.course, "alias", alias="on")
        self.assertEqual(alias.course_code, "PY101-2")
        self.assert_slugs_are_free()
        self.course.title = "New title"
        self.course.save_revision().publish()
        alias.refresh_from_db()
        self.assertEqual((alias.title, alias.course_code), ("New title", "PY101-2"))
        self.assert_skill_in(self.course, alias)

    def test_a_draft_without_a_code_is_not_given_one(self) -> None:
        # The second was refused by the database, as if "" were another's code.
        for slug in ("one", "two"):
            draft = self.index.add_child(instance=CoursePage(title=slug, slug=slug, live=False))
            draft.refresh_from_db()
            self.assertEqual(draft.course_code, "")

    def test_a_saved_course_cannot_take_another_courses_code(self) -> None:
        other = self.add_course("JS101")
        other.course_code = "PY101"
        with self.assertRaises(ValidationError):
            other.save()
        # Nor behind the form's back.
        with self.assertRaises(IntegrityError), transaction.atomic():
            CoursePage.objects.filter(pk=other.pk).update(course_code="PY101")

    def test_the_editor_names_the_field_of_a_taken_code(self) -> None:
        other = self.add_course("JS101")
        other.course_code = "PY101"
        with self.assertRaises(ValidationError) as caught:
            other.full_clean()
        self.assertEqual(
            caught.exception.message_dict,
            {"course_code": ["Another course already uses this code."]},
        )


class CopiedChapterTests(CourseCopyCase):
    """A copied lesson belongs to the copy's own chapter, not the original's."""

    def setUp(self) -> None:
        super().setUp()
        self.last = LessonPage.objects.get(slug="last")
        self.last.chapter = self.course.chapters.all()[2]
        self.last.is_chapter_quiz = True
        self.last.save_revision(clean=False).publish()

    def assert_own_chapters(self, course: CoursePage) -> None:
        chapters = list(CourseChapter.objects.filter(page=course.pk).order_by("sort_order"))
        lessons = LessonPage.objects.child_of(course).order_by("lesson_number")
        self.assertEqual(
            [lesson.chapter_id for lesson in lessons], [chapters[0].pk, chapters[2].pk]
        )

    def test_the_copys_lessons_are_in_the_copys_chapters(self) -> None:
        for slug, extra in (("own-live", PUBLISH), ("own-draft", {})):
            with self.subTest(slug=slug):
                copy = self.copy_in_admin(self.course, slug, **extra)
                self.assert_own_chapters(copy)
                copy.get_latest_revision().publish()
                for page in copy.get_descendants().specific():
                    page.get_latest_revision().publish()
                self.assert_own_chapters(copy)
                self.assert_own_chapters(self.course)

    def test_a_copied_older_revision_keeps_to_the_copys_chapters(self) -> None:
        copy = self.copy_in_admin(self.course, "older", **PUBLISH)
        lesson = LessonPage.objects.child_of(copy).get(slug="last")
        # Its oldest revision has the original's first chapter, "Basics". By date:
        # Wagtail copies revisions in no fixed order, so the ids may be mixed up.
        lesson.revisions.order_by("created_at").first().publish()
        lesson.refresh_from_db()
        self.assertEqual(lesson.chapter, copy.chapters.first())

    def test_a_draft_move_to_another_chapter_is_copied(self) -> None:
        self.last.chapter = self.course.chapters.all()[1]
        self.last.save_revision(clean=False)
        copy = self.copy_in_admin(self.course, "moved")
        self.assert_own_chapters(copy)
        lesson = LessonPage.objects.child_of(copy).get(slug="last")
        self.assertEqual(lesson.get_latest_revision_as_object().chapter, copy.chapters.all()[1])

    def test_a_lesson_copied_to_another_course_leaves_its_chapter(self) -> None:
        other = self.add_course("JS101")
        lesson = self.last.copy(to=other, keep_live=False)
        self.assertIsNone(lesson.chapter)
        self.assertIsNone(lesson.get_latest_revision_as_object().chapter)

    def test_a_lesson_copied_inside_its_course_keeps_its_chapter(self) -> None:
        lesson = self.last.copy(update_attrs={"slug": "last-2"}, keep_live=False)
        self.assertEqual(lesson.chapter, self.last.chapter)

    def test_an_aliass_lessons_follow_when_the_original_is_published(self) -> None:
        alias = self.copy_in_admin(self.course, "alias-own", alias="on")
        self.assert_own_chapters(alias)
        self.course.refresh_from_db()
        self.course.save_revision().publish()
        self.assert_own_chapters(alias)
        self.last.refresh_from_db()
        self.last.save_revision(clean=False).publish()
        self.assert_own_chapters(alias)

    def test_a_revision_whose_chapter_is_gone_still_opens(self) -> None:
        old = self.last.get_latest_revision()
        gone = self.last.chapter
        self.last.chapter = self.course.chapters.first()
        self.last.save_revision(clean=False).publish()
        CourseChapter.objects.get(pk=gone.pk).delete()
        self.assertEqual(old.content["chapter"], gone.pk)
        self.assertIsNone(old.as_object().chapter)
        url = reverse("wagtailadmin_pages:revisions_revert", args=(self.last.pk, old.pk))
        self.assertEqual(self.client.get(url).status_code, 200)
