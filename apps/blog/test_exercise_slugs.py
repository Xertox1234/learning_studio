"""An exercise's address in React is its slug alone, so no two of a type share one."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase
from django.urls import reverse
from wagtail.models import Page
from wagtail.test.utils.form_data import nested_form_data, rich_text, streamfield

from apps.blog.models import (
    CoursePage,
    ExercisePage,
    LearningIndexPage,
    LessonPage,
    SkillLevel,
    StepBasedExercisePage,
)

User = get_user_model()


class ExerciseSlugTests(TestCase):

    def setUp(self) -> None:
        self.index = Page.objects.get(depth=1).add_child(
            instance=LearningIndexPage(title="Learn", slug="learn-slugs")
        )
        self.admin = User.objects.create_superuser(username="slugs", email="slugs@example.com")
        self.skill = SkillLevel.objects.create(name="Beginner", slug="beginner-slugs", order=1)
        self.first = self.add_course("first")
        self.second = self.add_course("second")
        self.lesson = self.first.add_child(
            instance=LessonPage(title="Lesson", slug="lesson", lesson_number=1, intro="i")
        )
        self.exercise = self.add_exercise(self.lesson, "practice")
        self.steps = self.first.add_child(instance=StepBasedExercisePage(title="S", slug="steps"))
        self.client.force_login(self.admin)

    def add_course(self, slug: str) -> CoursePage:
        course: CoursePage = self.index.add_child(
            instance=CoursePage(
                title=slug,
                slug=slug,
                course_code=slug,
                short_description="s",
                detailed_description="d",
                difficulty_level="beginner",
                estimated_duration=1,
                instructor=self.admin,
                skill_level=self.skill,
            )
        )
        return course

    def add_exercise(self, parent: Page, slug: str, title: str = "Practice") -> ExercisePage:
        page: ExercisePage = parent.add_child(
            instance=ExercisePage(title=title, slug=slug, exercise_type="project", description="d")
        )
        return page

    def assert_no_shared_slugs(self) -> None:
        for model in (ExercisePage, StepBasedExercisePage):
            slugs = list(model.objects.values_list("slug", flat=True))
            self.assertEqual(len(slugs), len(set(slugs)), slugs)

    def test_a_page_cannot_take_another_exercises_slug(self) -> None:
        other = self.add_exercise(self.second, "other")
        other_steps = self.second.add_child(instance=StepBasedExercisePage(title="S", slug="s2"))
        for page, taken in ((other, "practice"), (other_steps, "steps")):
            for live in (True, False):
                with self.subTest(page=type(page).__name__, live=live):
                    page.live = live
                    page.slug = taken
                    with self.assertRaises(ValidationError) as caught:
                        page.save()
                    self.assertIn("already used by the exercise", str(caught.exception))

    def test_a_page_can_be_saved_and_published_again(self) -> None:
        self.exercise.title = "New title"
        self.exercise.save()
        self.exercise.save_revision().publish()
        self.exercise.refresh_from_db()
        self.assertEqual((self.exercise.slug, self.exercise.title), ("practice", "New title"))

    def test_the_two_types_have_separate_addresses(self) -> None:
        self.assertEqual(self.add_exercise(self.second, "steps").slug, "steps")

    def test_a_sibling_clash_is_still_an_error(self) -> None:
        with self.assertRaises(ValidationError):
            self.add_exercise(self.lesson, "practice")

    def test_a_slug_made_from_the_title_is_free_everywhere(self) -> None:
        self.assertEqual(self.add_exercise(self.second, "").slug, "practice-2")

    def test_a_free_slug_fits_the_column(self) -> None:
        long = "a" * 255
        self.add_exercise(self.lesson, long)
        self.assertEqual(self.add_exercise(self.second, long).slug, "a" * 245)
        self.assertEqual(self.add_exercise(self.second, long).slug, "a" * 245 + "-2")

    def test_the_editor_refuses_a_taken_slug(self) -> None:
        url = reverse("wagtailadmin_pages:add", args=("blog", "exercisepage", self.second.pk))
        data = nested_form_data(
            {
                "title": "Practice",
                "slug": "practice",
                "exercise_type": "project",
                "difficulty": "easy",
                "points": "10",
                "sequence_number": "0",
                "layout_type": "standard",
                "programming_language": "python",
                "code_editor_height": "300px",
                "description": rich_text("<p>d</p>"),
                "solutions": "{}",
                "alternative_solutions": "{}",
                "progressive_hints": "[]",
                "question_data": "{}",
                "exercise_content": streamfield([]),
                "test_cases": streamfield([]),
                "hints": streamfield([]),
                "comments-TOTAL_FORMS": "0",
                "comments-INITIAL_FORMS": "0",
            }
        )
        for action in ({}, {"action-publish": "1"}):
            with self.subTest(action=action):
                response = self.client.post(url, {**data, **action})
                self.assertEqual(response.status_code, 200)
                errors = response.context["form"].errors
                self.assertEqual(list(errors), ["slug"])
                self.assertIn("already used by the exercise", str(errors["slug"]))
        data["slug"] = "free"
        self.client.post(url, {**data, "action-publish": "1"})
        self.assertTrue(ExercisePage.objects.filter(slug="free", live=True).exists())

    def copy_in_admin(self, page: Page, to: Page, slug: str, **extra: str) -> None:
        response = self.client.post(
            reverse("wagtailadmin_pages:copy", args=(page.pk,)),
            {"new_title": "Copy", "new_slug": slug, "new_parent_page": str(to.pk), **extra},
        )
        self.assertEqual(response.status_code, 302)

    def test_copying_a_lesson_gives_its_exercises_free_slugs(self) -> None:
        self.exercise.save_revision().publish()
        for slug, extra in (("copy-live", {"publish_copies": "on"}), ("copy-draft", {})):
            with self.subTest(slug=slug):
                self.copy_in_admin(self.lesson, self.second, slug, copy_subpages="on", **extra)
                self.assert_no_shared_slugs()
                copy = ExercisePage.objects.descendant_of(LessonPage.objects.get(slug=slug)).get()
                # The copied revision still names the original's slug.
                copy.get_latest_revision().publish()
                copy.refresh_from_db()
                self.assertTrue(copy.live)
                self.assertTrue(copy.url_path.endswith(f"/{copy.slug}/"))
                self.assert_no_shared_slugs()
        self.exercise.refresh_from_db()
        self.assertEqual(self.exercise.slug, "practice")

    def test_copying_one_exercise_under_its_own_slug(self) -> None:
        for page in (self.exercise, self.steps):
            page.save_revision().publish()
            for number, extra in enumerate(({"publish_copies": "on"}, {}, {"alias": "on"})):
                with self.subTest(page=page.slug, extra=extra):
                    target = self.add_course(f"{page.slug}-{number}")
                    self.copy_in_admin(page, target, page.slug, **extra)
                    copy = type(page).objects.child_of(target).get()
                    if copy.latest_revision:
                        # Else publishing it later could change its address.
                        self.assertEqual(copy.latest_revision.content["slug"], copy.slug)
                    self.assert_no_shared_slugs()

    def test_an_old_revision_does_not_take_back_a_slug_used_since(self) -> None:
        old = self.exercise.save_revision()
        self.exercise.slug = "renamed"
        self.exercise.save()
        self.add_exercise(self.second, "practice")
        old.publish()
        self.exercise.refresh_from_db()
        self.assertEqual(self.exercise.slug, "renamed")
        self.assert_no_shared_slugs()
