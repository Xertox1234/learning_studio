"""AI features need the 3-day trial or a subscription (staff always pass)."""

from __future__ import annotations

from datetime import datetime, timedelta
from datetime import timezone as dt_timezone
from decimal import Decimal
from typing import Any

from allauth.account.models import EmailAddress
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from wagtail.models import Page

from apps.blog.models import CoursePage, ExercisePage, LearningIndexPage, LessonPage, SkillLevel
from apps.users.access import can_use_ai, course_of, is_free_course_page, tutor_mode
from apps.users.models import User as UserModel

User = get_user_model()

NOW = datetime(2026, 12, 8, 12, 0, tzinfo=dt_timezone.utc)
OLD = NOW - timedelta(days=30)


class CanUseAITests(TestCase):
    def _user(self, joined: datetime, **extra: Any) -> UserModel:
        n = User.objects.count()
        user: UserModel = User.objects.create_user(
            username=f"u{n}", email=f"u{n}@example.com", password="x", **extra
        )
        user.date_joined = joined
        user.save(update_fields=["date_joined"])
        return user

    def test_new_account_is_in_trial(self) -> None:
        user = self._user(NOW - timedelta(days=2, hours=23))
        self.assertTrue(can_use_ai(user, now=NOW))

    def test_trial_ends_after_three_days(self) -> None:
        user = self._user(NOW - timedelta(days=3))
        self.assertFalse(can_use_ai(user, now=NOW))

    def test_future_subscription_passes(self) -> None:
        user = self._user(OLD, subscribed_until=NOW + timedelta(minutes=1))
        self.assertTrue(can_use_ai(user, now=NOW))

    def test_lapsed_subscription_fails(self) -> None:
        user = self._user(OLD, subscribed_until=NOW)
        self.assertFalse(can_use_ai(user, now=NOW))

    def test_staff_always_pass(self) -> None:
        user = self._user(OLD, is_staff=True)
        self.assertTrue(can_use_ai(user, now=NOW))

    def _set_email(self, user: UserModel, verified: bool) -> EmailAddress:
        return EmailAddress.objects.create(
            user=user, email=user.email, primary=True, verified=verified
        )

    def test_trial_needs_a_verified_email(self) -> None:
        user = self._user(NOW - timedelta(days=1))
        address = self._set_email(user, verified=False)
        self.assertFalse(can_use_ai(user, now=NOW))
        address.verified = True
        address.save(update_fields=["verified"])
        self.assertTrue(can_use_ai(user, now=NOW))

    def test_no_email_address_row_is_grandfathered_into_the_trial(self) -> None:
        # Accounts from before verification (or made by createsuperuser) have
        # no EmailAddress rows and keep the trial.
        user = self._user(NOW - timedelta(days=1))
        self.assertFalse(EmailAddress.objects.filter(user=user).exists())
        self.assertTrue(can_use_ai(user, now=NOW))

    def test_verified_secondary_address_counts(self) -> None:
        user = self._user(NOW - timedelta(days=1))
        self._set_email(user, verified=False)
        EmailAddress.objects.create(
            user=user, email="second@example.com", primary=False, verified=True
        )
        self.assertTrue(can_use_ai(user, now=NOW))

    def test_only_address_cannot_be_deleted_into_verified_state(self) -> None:
        from allauth.account.adapter import get_adapter

        user = self._user(NOW - timedelta(days=1))
        address = self._set_email(user, verified=False)
        self.assertFalse(get_adapter().can_delete_email(address))

    def test_subscribed_unverified_user_still_passes(self) -> None:
        for joined in (OLD, NOW - timedelta(days=1)):
            with self.subTest(joined=joined):
                user = self._user(joined, subscribed_until=NOW + timedelta(days=1))
                self._set_email(user, verified=False)
                self.assertTrue(can_use_ai(user, now=NOW))


class CurrentUserReportsAITests(TestCase):
    def test_current_user_reports_can_use_ai(self) -> None:
        user = User.objects.create_user(username="newbie", email="newbie@example.com", password="x")
        client = APIClient()
        client.force_authenticate(user=user)

        response = client.get("/api/v1/auth/user/")
        self.assertEqual(response.status_code, 200)
        self.assertIs(response.data["user"]["can_use_ai"], True)

        user.date_joined = timezone.now() - timedelta(days=10)
        user.save(update_fields=["date_joined"])
        response = client.get("/api/v1/auth/user/")
        self.assertIs(response.data["user"]["can_use_ai"], False)


class TutorModeTests(TestCase):
    """AI on paid courses needs the trial or a subscription; free courses never get AI."""

    def setUp(self) -> None:
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        self.index: LearningIndexPage = root.add_child(
            instance=LearningIndexPage(title="Learn", slug="learn-tm")
        )
        skill = SkillLevel.objects.create(name="Beginner", slug="beginner-tm", order=1)
        self.author = User.objects.create_user(
            username="author", email="a@example.com", password="x"
        )
        self.course: CoursePage = self.index.add_child(
            instance=CoursePage(
                title="Course",
                slug="tm-course",
                course_code="tm",
                short_description="s",
                detailed_description="d",
                difficulty_level="beginner",
                estimated_duration=1,
                instructor=self.author,
                skill_level=skill,
                live=True,
            )
        )
        self.lesson: LessonPage = self.course.add_child(
            instance=LessonPage(
                title="Loops",
                slug="tm-loops",
                lesson_number=1,
                estimated_duration="5 minutes",
                intro="<p>x</p>",
                live=True,
            )
        )
        self.course_exercise = self._exercise(self.course, "tm-ex-course")
        self.lesson_exercise = self._exercise(self.lesson, "tm-ex-lesson")
        self.index_exercise = self._exercise(self.index, "tm-ex-index")

    def _exercise(self, parent: Page, slug: str) -> ExercisePage:
        page: ExercisePage = parent.add_child(
            instance=ExercisePage(
                title=slug,
                slug=slug,
                description="<p>d</p>",
                template_code="x = {{BLANK_1}}",
                solutions={"1": "1"},
                solution_code="x = 1",
                live=True,
            )
        )
        return page

    def _user(self, joined: datetime, **extra: Any) -> UserModel:
        n = User.objects.count()
        user: UserModel = User.objects.create_user(
            username=f"t{n}", email=f"t{n}@example.com", password="x", **extra
        )
        user.date_joined = joined
        user.save(update_fields=["date_joined"])
        return user

    def _set_free(self, free: bool) -> None:
        CoursePage.objects.filter(pk=self.course.pk).update(is_free=free)

    def test_new_course_is_not_free(self) -> None:
        self.assertIs(CoursePage(title="New", slug="new").is_free, False)

    def test_free_course_is_scripted_for_everyone(self) -> None:
        self._set_free(True)
        users = [
            self._user(NOW - timedelta(days=1)),
            self._user(OLD, subscribed_until=NOW + timedelta(days=1)),
            self._user(OLD, is_staff=True),
        ]
        for page in (self.lesson, self.course_exercise, self.lesson_exercise):
            self.assertTrue(is_free_course_page(page))
            for user in users:
                self.assertEqual(tutor_mode(user, page, now=NOW), "scripted")

    def test_paid_course_follows_access(self) -> None:
        trial = self._user(NOW - timedelta(days=1))
        lapsed = self._user(NOW - timedelta(days=4))
        subscribed = self._user(NOW - timedelta(days=4), subscribed_until=NOW + timedelta(days=1))
        staff = self._user(OLD, is_staff=True)
        for page in (self.lesson, self.course_exercise, self.lesson_exercise):
            self.assertFalse(is_free_course_page(page))
            self.assertEqual(tutor_mode(trial, page, now=NOW), "ai")
            self.assertEqual(tutor_mode(lapsed, page, now=NOW), "scripted")
            self.assertEqual(tutor_mode(subscribed, page, now=NOW), "ai")
            self.assertEqual(tutor_mode(staff, page, now=NOW), "ai")

    def test_priced_course_is_paid_even_if_ticked_free(self) -> None:
        # Old rows kept the former default is_free=True; a price means it is paid.
        CoursePage.objects.filter(pk=self.course.pk).update(is_free=True, price=Decimal("19.00"))
        subscribed = self._user(OLD, subscribed_until=NOW + timedelta(days=1))
        lapsed = self._user(NOW - timedelta(days=4))
        for page in (self.lesson, self.course_exercise, self.lesson_exercise):
            self.assertFalse(is_free_course_page(page))
            self.assertEqual(tutor_mode(subscribed, page, now=NOW), "ai")
            self.assertEqual(tutor_mode(lapsed, page, now=NOW), "scripted")

    def test_course_of_finds_nearest_course(self) -> None:
        self.assertEqual(course_of(self.lesson_exercise), self.course)
        self.assertEqual(course_of(self.course), self.course)

    def test_page_without_course_counts_as_paid(self) -> None:
        self.assertIsNone(course_of(self.index_exercise))
        self.assertFalse(is_free_course_page(self.index_exercise))
        trial = self._user(NOW - timedelta(days=1))
        lapsed = self._user(NOW - timedelta(days=4))
        self.assertEqual(tutor_mode(lapsed, self.index_exercise, now=NOW), "scripted")
        self.assertEqual(tutor_mode(trial, self.index_exercise, now=NOW), "ai")
