"""User.save() deletes a replaced avatar, holding the row's lock over the write."""

from __future__ import annotations

import shutil
import tempfile

from django.core.files.storage import default_storage
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext

from apps.users.models import User

from .test_soft_delete import make_avatar


class AvatarReplacementTests(TestCase):
    def setUp(self) -> None:
        media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media, ignore_errors=True)
        media_settings = override_settings(MEDIA_ROOT=media)
        media_settings.enable()
        self.addCleanup(media_settings.disable)
        self.user = User.objects.create_user(
            username="alice", email="alice@example.com", password="testpass123"
        )

    def _saved_queries(self, **kwargs: list[str]) -> list[str]:
        with CaptureQueriesContext(connection) as queries:
            self.user.save(**kwargs)
        return [query["sql"] for query in queries]

    def test_the_replaced_file_is_deleted(self) -> None:
        self.user.avatar = make_avatar()
        self.user.save()
        old_name = self.user.avatar.name
        self.user.avatar = make_avatar()
        self.user.save()
        self.assertNotEqual(self.user.avatar.name, old_name)
        self.assertFalse(default_storage.exists(old_name))
        self.assertTrue(default_storage.exists(self.user.avatar.name))

    def test_the_lock_is_held_until_the_row_is_written(self) -> None:
        steps = [
            step
            for sql in self._saved_queries()
            for step in ("FOR UPDATE", 'UPDATE "users_user"', "RELEASE SAVEPOINT")
            if step in sql
        ]
        self.assertEqual(steps[:3], ["FOR UPDATE", 'UPDATE "users_user"', "RELEASE SAVEPOINT"])

    def test_a_save_that_leaves_the_avatar_out_takes_no_lock(self) -> None:
        queries = self._saved_queries(update_fields=["last_login"])
        self.assertFalse([sql for sql in queries if "FOR UPDATE" in sql])
        queries = self._saved_queries(update_fields=["avatar"])
        self.assertTrue([sql for sql in queries if "FOR UPDATE" in sql])
