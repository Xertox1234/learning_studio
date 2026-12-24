"""A save that began before an account was deleted must not bring the account back.

Each test holds a copy of the row read before the deletion, as a request that
was already running does.
"""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .test_soft_delete import IN_MEMORY_STORAGE, make_avatar

User = get_user_model()
ME = "/api/v1/users/me/"


@override_settings(STORAGES=IN_MEMORY_STORAGE)
class StaleSaveTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        user = User.objects.create_user(
            username="alice", email="alice@example.com", password="testpass123"
        )
        self.stale = User.objects.get(pk=user.pk)
        self.client = APIClient()
        self.client.force_authenticate(user=self.stale)

    def assert_still_deleted(self) -> None:
        row = User.objects.all_with_deleted().get(pk=self.stale.pk)
        self.assertTrue(row.is_deleted)
        self.assertFalse(row.is_active)
        self.assertTrue(row.username.startswith("deleted_user_"))
        self.assertTrue(row.email.endswith("@deleted.local"))
        self.assertEqual(row.first_name, "[Deleted")
        self.assertFalse(row.avatar)

    def delete_account(self) -> None:
        User.objects.get(pk=self.stale.pk).soft_delete()

    def test_a_profile_save_leaves_the_account_deleted(self) -> None:
        self.delete_account()
        response = self.client.patch(ME, {"first_name": "Alice"}, format="json")
        self.assert_still_deleted()
        self.assertEqual(response.status_code, 401)

    def test_an_avatar_upload_leaves_the_account_deleted(self) -> None:
        self.delete_account()
        for method, url in (("patch", ME), ("post", "/api/v1/users/upload_avatar/")):
            with self.subTest(url=url):
                send = getattr(self.client, method)
                response = send(url, {"avatar": make_avatar()}, format="multipart")
                self.assert_still_deleted()
                self.assertEqual(response.status_code, 401)

    def test_any_full_save_leaves_the_account_deleted(self) -> None:
        # allauth's password change saves the whole user.
        self.delete_account()
        self.stale.set_password("another-pass-123")
        with self.assertRaises(User.NotUpdated):
            self.stale.save()
        self.assert_still_deleted()

    def test_a_profile_save_keeps_what_another_request_wrote(self) -> None:
        other = User.objects.get(pk=self.stale.pk)
        other.set_password("another-pass-123")
        other.save()
        response = self.client.patch(ME, {"first_name": "Alice"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["first_name"], "Alice")
        row = User.objects.get(pk=self.stale.pk)
        self.assertEqual(row.first_name, "Alice")
        self.assertTrue(row.check_password("another-pass-123"))

    def test_a_deleted_account_can_still_be_saved_and_restored(self) -> None:
        self.delete_account()
        row = User.objects.all_with_deleted().get(pk=self.stale.pk)
        row.save()
        self.assert_still_deleted()
        self.assertTrue(row.restore())
        self.assertFalse(User.objects.get(pk=self.stale.pk).is_deleted)
