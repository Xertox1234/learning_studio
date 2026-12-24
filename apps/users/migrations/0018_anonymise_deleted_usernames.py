"""Accounts already soft-deleted lose their username and forum name too."""

import secrets
from typing import Any

from django.db import migrations


def anonymise_deleted_usernames(apps: Any, schema_editor: Any) -> None:
    alias = schema_editor.connection.alias
    # Not .objects: that manager hides exactly these accounts.
    deleted = (
        apps.get_model("users", "User")._base_manager.using(alias).filter(is_deleted=True)
    )
    for pk in list(deleted.values_list("pk", flat=True)):
        # Written out, not imported: as apps.users.models.deleted_username().
        deleted.filter(pk=pk).update(username=f"deleted_user_{secrets.token_hex(8)}")
    ForumProfile = apps.get_model("wagtail_forum", "ForumProfile")
    ForumProfile.objects.using(alias).filter(user__is_deleted=True).update(display_name="")


class Migration(migrations.Migration):

    dependencies = [
        ("users", "0017_mark_lesson_tour_seen"),
        ("wagtail_forum", "0002_forumprofile"),
    ]

    operations = [
        # The old names are gone, so going back changes nothing.
        migrations.RunPython(anonymise_deleted_usernames, migrations.RunPython.noop),
    ]
