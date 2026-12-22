"""Learners who had finished a lesson before the lesson tour shipped never see it."""

from itertools import batched
from typing import Any

from django.db import migrations

# Written out, not read from the model: a migration must not change with the code.
ALL_PARTS = ["opening", "question", "puzzle"]
BATCH_SIZE = 1000


def mark_lesson_tour_seen(apps: Any, schema_editor: Any) -> None:
    UserProfile = apps.get_model("users", "UserProfile")
    Progress = apps.get_model("blog", "WagtailLessonProgress")
    finished = Progress.objects.values("user_id")

    UserProfile.objects.filter(user_id__in=finished).update(lesson_tour_seen=ALL_PARTS)

    without_profile = (
        finished.exclude(user_id__in=UserProfile.objects.values("user_id"))
        .values_list("user_id", flat=True)
        .order_by("user_id")
        .distinct()
    )
    for user_ids in batched(without_profile.iterator(), BATCH_SIZE):
        UserProfile.objects.bulk_create(
            [UserProfile(user_id=user_id, lesson_tour_seen=ALL_PARTS) for user_id in user_ids]
        )


class Migration(migrations.Migration):

    dependencies = [
        ("users", "0016_userprofile_lesson_tour_seen"),
        ("blog", "0024_courseimportrecord"),
    ]

    operations = [
        migrations.RunPython(mark_lesson_tour_seen, migrations.RunPython.noop),
    ]
