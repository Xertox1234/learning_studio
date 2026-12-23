"""Saving a user gives them a profile if they have none, and never writes one they have."""

from __future__ import annotations

from typing import Any

from django.forms.models import model_to_dict
from django.test import TestCase
from django.urls import reverse

from apps.users.models import User, UserProfile


class ProfileReceiverTests(TestCase):
    def setUp(self) -> None:
        self.user = User.objects.create_user(
            username="alice", email="alice@example.com", password="testpass123"
        )

    def _user_with_a_stale_profile(self) -> User:
        """A user whose profile was read before another request chose a theme."""
        first: User = User.objects.get(pk=self.user.pk)
        self.assertEqual(first.profile.theme, "")  # reads the row into memory
        second = UserProfile.objects.get(user_id=self.user.pk)
        second.theme = "midnight"
        second.save()
        return first

    def test_saving_a_user_keeps_a_newer_profile_change(self) -> None:
        self._user_with_a_stale_profile().save()
        self.assertEqual(UserProfile.objects.get(user=self.user).theme, "midnight")

    def test_saving_some_columns_of_a_user_keeps_a_newer_profile_change(self) -> None:
        # As sign-in (last_login) and billing (subscribed_until) save.
        self._user_with_a_stale_profile().save(update_fields=["last_login"])
        self.assertEqual(UserProfile.objects.get(user=self.user).theme, "midnight")

    def test_saving_a_user_does_not_touch_the_profile_row(self) -> None:
        before = UserProfile.objects.get(user=self.user).updated_at
        self.user.save()
        self.assertEqual(UserProfile.objects.get(user=self.user).updated_at, before)

    def test_creating_a_user_creates_one_profile(self) -> None:
        self.assertEqual(UserProfile.objects.filter(user=self.user).count(), 1)
        self.user.save()
        self.assertEqual(UserProfile.objects.filter(user=self.user).count(), 1)

    def test_saving_a_user_without_a_profile_creates_one(self) -> None:
        UserProfile.objects.filter(user=self.user).delete()
        User.objects.get(pk=self.user.pk).save()
        self.assertEqual(UserProfile.objects.filter(user=self.user).count(), 1)

    def test_a_deleted_profile_still_in_memory_is_replaced(self) -> None:
        # create_user() leaves the profile it made on the user it returns.
        UserProfile.objects.filter(user=self.user).delete()
        self.user.save()
        self.assertEqual(UserProfile.objects.filter(user=self.user).count(), 1)

    def test_a_profile_made_after_a_failed_lookup_is_not_made_twice(self) -> None:
        UserProfile.objects.filter(user=self.user).delete()
        user = User.objects.get(pk=self.user.pk)
        self.assertFalse(hasattr(user, "profile"))  # remembered as missing
        UserProfile.objects.create(user_id=user.pk, theme="frost")
        user.save()
        self.assertEqual(UserProfile.objects.get(user=self.user).theme, "frost")


class UserAdminProfileInlineTests(TestCase):
    """The user page in the Django admin edits the profile in an inline form."""

    def test_the_inline_saves_the_profile(self) -> None:
        staff = User.objects.create_superuser(
            username="staff", email="staff@example.com", password="testpass123"
        )
        self.client.force_login(staff)
        user = User.objects.create_user(
            username="alice", email="alice@example.com", password="testpass123"
        )
        url = reverse("admin:users_user_change", args=(user.pk,))
        page = self.client.get(url)
        self.assertEqual(page.status_code, 200)

        inline = page.context["inline_admin_formsets"][0].formset
        profile = UserProfile.objects.get(user=user)
        data: dict[str, Any] = {
            "username": user.username,
            "email": user.email,
            "is_active": "on",
            "experience_level": user.experience_level,
            "date_joined_0": user.date_joined.strftime("%Y-%m-%d"),
            "date_joined_1": user.date_joined.strftime("%H:%M:%S"),
            f"{inline.prefix}-TOTAL_FORMS": "1",
            f"{inline.prefix}-INITIAL_FORMS": "1",
        }
        for name, value in model_to_dict(profile).items():
            data[f"{inline.prefix}-0-{name}"] = "[]" if value == [] else value
        data[f"{inline.prefix}-0-programming_languages"] = []
        data[f"{inline.prefix}-0-theme"] = "graphite"
        data["location"] = "Leeds"

        response = self.client.post(url, data)
        self.assertEqual(response.status_code, 302)
        user.refresh_from_db()
        self.assertEqual(user.location, "Leeds")
        self.assertEqual(UserProfile.objects.get(user=user).theme, "graphite")
