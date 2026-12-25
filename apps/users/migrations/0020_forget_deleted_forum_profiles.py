"""Accounts already soft-deleted lose their forum details and photo too.

Written out, not imported: as apps.users.models.forget_forum_profile().
"""

from functools import partial
from typing import Any

from django.db import migrations, transaction

# The collection wagtail_forum keeps members' uploads in.
FORUM_COLLECTION = "Forum Images"


def forget_deleted_members(apps: Any, schema_editor: Any) -> None:
    alias = schema_editor.connection.alias
    profiles = apps.get_model("wagtail_forum", "ForumProfile").objects.using(alias)
    Image = apps.get_model("wagtailimages", "Image")
    references = apps.get_model("wagtailcore", "ReferenceIndex").objects.using(alias)

    for profile in profiles.filter(user__is_deleted=True).iterator():
        photo = (
            Image.objects.using(alias)
            .filter(
                pk=profile.avatar_id,
                uploaded_by_user_id=profile.user_id,
                collection__name=FORUM_COLLECTION,
            )
            .first()
        )
        profiles.filter(pk=profile.pk).update(
            display_name="", title="", bio="", signature="", fcm_token="", avatar=None
        )
        # A historical model's update tells Wagtail's index nothing.
        references.filter(
            base_content_type__app_label="wagtail_forum",
            base_content_type__model="forumprofile",
            object_id=str(profile.pk),
            model_path="avatar",
        ).delete()
        if photo is None:
            continue
        shown = references.filter(
            to_content_type__app_label="wagtailimages",
            to_content_type__model="image",
            to_object_id=str(photo.pk),
        )
        if shown.exists():
            continue
        # Nor does deleting one delete its files.
        files = [photo.file, *(rendition.file for rendition in photo.renditions.all())]
        photo.delete()
        for file in files:
            transaction.on_commit(
                partial(file.storage.delete, file.name),
                using=alias,
                robust=True,
            )


class Migration(migrations.Migration):

    dependencies = [
        ("users", "0019_case_insensitive_identifiers"),
        ("wagtailcore", "0078_referenceindex"),
        ("wagtailimages", "0027_image_description"),
        ("wagtail_forum", "0020_forumprofile_title"),
    ]

    operations = [
        # The details are gone, so going back changes nothing.
        migrations.RunPython(forget_deleted_members, migrations.RunPython.noop),
    ]
