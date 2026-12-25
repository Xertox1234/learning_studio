"""The two icon models delete a replaced icon, holding the row's lock over the write."""

from __future__ import annotations

import shutil
import tempfile

from django.core.files.storage import default_storage
from django.db import IntegrityError, connection, transaction
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext

from apps.users.models import Achievement, ProgrammingLanguage

from .test_soft_delete import make_avatar

MODELS: tuple[type[ProgrammingLanguage] | type[Achievement], ...] = (
    ProgrammingLanguage,
    Achievement,
)


class IconReplacementTests(TestCase):
    def setUp(self) -> None:
        media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media, ignore_errors=True)
        media_settings = override_settings(MEDIA_ROOT=media)
        media_settings.enable()
        self.addCleanup(media_settings.disable)

    def _saved_queries(
        self, item: ProgrammingLanguage | Achievement, update_fields: list[str] | None = None
    ) -> list[str]:
        with CaptureQueriesContext(connection) as queries:
            item.save(update_fields=update_fields)
        return [query["sql"] for query in queries]

    def test_the_replaced_file_is_deleted(self) -> None:
        for model in MODELS:
            with self.subTest(model=model.__name__):
                item = model.objects.create(name="One", slug="one", icon=make_avatar())
                old_name = str(item.icon.name)
                item.icon = make_avatar()
                with self.captureOnCommitCallbacks(execute=True):
                    item.save()
                self.assertNotEqual(item.icon.name, old_name)
                self.assertFalse(default_storage.exists(old_name))
                self.assertTrue(default_storage.exists(str(item.icon.name)))

    def test_the_lock_is_held_until_the_row_is_written(self) -> None:
        for model in MODELS:
            with self.subTest(model=model.__name__):
                item = model.objects.create(name="One", slug="one")
                update = f'UPDATE "{model._meta.db_table}"'
                steps = [
                    step
                    for sql in self._saved_queries(item)
                    for step in ("FOR UPDATE", update, "RELEASE SAVEPOINT")
                    if step in sql
                ]
                self.assertEqual(steps, ["FOR UPDATE", update, "RELEASE SAVEPOINT"])

    def test_a_failed_save_keeps_the_old_file(self) -> None:
        for model in MODELS:
            with self.subTest(model=model.__name__):
                model.objects.create(name="Taken", slug="taken")
                item = model.objects.create(name="One", slug="one", icon=make_avatar())
                old_name = str(item.icon.name)
                item.icon = make_avatar()
                item.slug = "taken"
                with self.assertRaises(IntegrityError), transaction.atomic():
                    item.save()
                self.assertTrue(default_storage.exists(old_name))
                self.assertEqual(model.objects.get(pk=item.pk).icon.name, old_name)

    def test_a_change_that_is_rolled_back_keeps_the_old_file(self) -> None:
        for model in MODELS:
            for method in ("save", "delete"):
                with self.subTest(model=model.__name__, method=method):
                    model.objects.filter(slug="one").delete()
                    item = model.objects.create(name="One", slug="one", icon=make_avatar())
                    old_name = str(item.icon.name)
                    if method == "save":
                        item.icon = make_avatar()
                    with self.captureOnCommitCallbacks(execute=True):
                        with self.assertRaises(RuntimeError), transaction.atomic():
                            getattr(item, method)()
                            raise RuntimeError
                    self.assertTrue(default_storage.exists(old_name))

    def test_a_save_that_leaves_the_icon_out_takes_no_lock_and_keeps_the_file(self) -> None:
        for model in MODELS:
            with self.subTest(model=model.__name__):
                item = model.objects.create(name="One", slug="one", icon=make_avatar())
                old_name = str(item.icon.name)
                item.icon = make_avatar()
                queries = self._saved_queries(item, update_fields=["name"])
                self.assertFalse([sql for sql in queries if "FOR UPDATE" in sql])
                self.assertTrue(default_storage.exists(old_name))
                with self.captureOnCommitCallbacks(execute=True):
                    queries = self._saved_queries(item, update_fields=["icon"])
                self.assertTrue([sql for sql in queries if "FOR UPDATE" in sql])
                self.assertFalse(default_storage.exists(old_name))

    def test_a_new_row_with_a_chosen_pk_is_inserted(self) -> None:
        for model in MODELS:
            with self.subTest(model=model.__name__):
                model(pk=987654, name="One", slug="one").save()
                self.assertTrue(model.objects.filter(pk=987654).exists())
