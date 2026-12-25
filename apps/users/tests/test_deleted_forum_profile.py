"""What the forum keeps of a deleted member: their posts, and nothing about them.

Decided 2026-12-24: the photo, title, bio, signature and push token go, for
accounts deleted earlier too, and the photo's file with them. A picture shown
anywhere else, such as in one of their posts, stays.
"""

import importlib
import shutil
import tempfile
from typing import Any

from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db import connection
from django.db.migrations.loader import MigrationLoader
from django.test import TestCase, override_settings
from wagtail.images import get_image_model
from wagtail.models import Collection
from wagtail_forum.collections import get_forum_image_collection
from wagtail_forum.models import Forum, ForumProfile, Post, Topic

from .test_soft_delete import make_avatar

User = get_user_model()
Image = get_image_model()
DETAILS = {
    "display_name": "Ann",
    "title": "Helper",
    "bio": "I live in Leeds",
    "signature": "Ann of Leeds",
    "fcm_token": "token",
}


class DeletedForumProfileTests(TestCase):
    def setUp(self) -> None:
        # On disk: Wagtail deletes files through a new instance of the storage,
        # which for the in-memory one is empty.
        media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media, ignore_errors=True)
        media_settings = override_settings(MEDIA_ROOT=media)
        media_settings.enable()
        self.addCleanup(media_settings.disable)
        self.user = User.objects.create_user(username="ann", email="ann@example.com")
        self.photo = self.picture()
        self.rendition = self.photo.get_rendition("max-50x50")
        self.profile = ForumProfile.for_user(self.user)
        self.set_photo(self.photo)

    def picture(self, **fields: Any) -> Any:
        fields = {
            "uploaded_by_user": self.user,
            "collection": get_forum_image_collection(),
            **fields,
        }
        file = ContentFile(make_avatar().read(), name="photo.jpg")
        return Image.objects.create(title="photo", file=file, **fields)

    def set_photo(self, photo: Any) -> None:
        for name, value in DETAILS.items():
            setattr(self.profile, name, value)
        self.profile.avatar = photo
        self.profile.save()

    def forget(self) -> None:
        with self.captureOnCommitCallbacks(execute=True):
            self.user.soft_delete()

    def assert_forgotten(self) -> None:
        self.profile.refresh_from_db()
        self.assertIsNone(self.profile.avatar_id)
        for name in DETAILS:
            self.assertEqual(getattr(self.profile, name), "", name)

    def assert_photo_kept(self, photo: Any) -> None:
        self.assertTrue(Image.objects.filter(pk=photo.pk).exists())
        self.assertTrue(default_storage.exists(photo.file.name))

    def assert_photo_gone(self) -> None:
        self.assertFalse(Image.objects.filter(pk=self.photo.pk).exists())
        self.assertFalse(default_storage.exists(self.photo.file.name))
        self.assertFalse(default_storage.exists(self.rendition.file.name))

    def test_the_details_and_the_photo_go(self) -> None:
        self.assertTrue(default_storage.exists(self.rendition.file.name))
        self.forget()
        self.assert_forgotten()
        self.assert_photo_gone()

    def test_a_photo_that_a_post_shows_stays(self) -> None:
        self.post_with(self.photo)
        self.forget()
        self.assert_forgotten()
        self.assert_photo_kept(self.photo)

    def test_a_photo_the_member_did_not_upload_stays(self) -> None:
        other = User.objects.create_user(username="ben", email="ben@example.com")
        library = Collection.get_first_root_node().add_child(name="Library")
        for photo in (self.picture(uploaded_by_user=other), self.picture(collection=library)):
            with self.subTest(photo=photo.pk):
                user = User.objects.create_user(
                    username=f"u{photo.pk}", email=f"u{photo.pk}@example.com"
                )
                if photo.uploaded_by_user == self.user:
                    photo.uploaded_by_user = user
                    photo.save()
                self.user, self.profile = user, ForumProfile.for_user(user)
                self.set_photo(photo)
                self.forget()
                self.assert_forgotten()
                self.assert_photo_kept(photo)

    def test_a_member_with_no_forum_profile_can_be_deleted(self) -> None:
        self.profile.delete()
        self.forget()
        self.user.refresh_from_db()
        self.assertTrue(self.user.is_deleted)

    def test_accounts_deleted_earlier(self) -> None:
        ben = User.objects.create_user(username="ben", email="ben@example.com")
        live = ForumProfile.for_user(ben)
        live.bio, live.avatar = "Still here", self.picture(uploaded_by_user=ben)
        live.save()
        User.objects.filter(pk=self.user.pk).update(is_deleted=True)
        self.run_migration()
        self.assert_forgotten()
        self.assert_photo_gone()
        live.refresh_from_db()
        self.assertEqual(live.bio, "Still here")
        self.assert_photo_kept(live.avatar)

    def test_an_earlier_account_whose_photo_a_post_shows(self) -> None:
        self.post_with(self.photo)
        User.objects.filter(pk=self.user.pk).update(is_deleted=True)
        self.run_migration()
        self.assert_forgotten()
        self.assert_photo_kept(self.photo)

    def run_migration(self) -> None:
        name = "0020_forget_deleted_forum_profiles"
        migration = importlib.import_module(f"apps.users.migrations.{name}")
        state = MigrationLoader(connection).project_state(("users", name))
        with self.captureOnCommitCallbacks(execute=True):
            migration.forget_deleted_members(state.apps, connection.schema_editor())

    def post_with(self, photo: Any) -> None:
        category = Forum.objects.create(name="C", slug="c", forum_type=Forum.CATEGORY)
        forum = Forum.objects.create(name="F", slug="f", parent=category)
        topic = Topic.objects.create(board=forum, title="T", slug="t", author=self.user)
        image = {"image": photo.pk, "decorative": True, "alt_text": ""}
        Post.objects.create(
            topic=topic,
            author=self.user,
            body=[{"type": "image", "value": image}],
        )
