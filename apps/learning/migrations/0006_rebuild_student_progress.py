"""
Rebuild each learner's exercise progress from their submissions.

Until now nothing on the server wrote `StudentProgress`: its attempts, best
score and completion held defaults or whatever a client had sent. From here
on the submit endpoint keeps them, so start every row from the submissions
that exist.
"""

from typing import Any

from django.db import migrations
from django.db.models import Count, Max, Min, Q

FINISHED = ('passed', 'failed', 'error', 'timeout', 'memory_exceeded')


def rebuild(apps: Any, schema_editor: Any) -> None:
    Submission = apps.get_model('learning', 'Submission')
    StudentProgress = apps.get_model('learning', 'StudentProgress')

    # A row with no submissions behind it has recorded nothing.
    StudentProgress.objects.update(
        total_attempts=0, best_score=0, completed=False, completed_at=None,
    )

    totals = (
        Submission.objects
        .filter(status__in=FINISHED)
        .order_by()
        .values('user_id', 'exercise_id')
        .annotate(
            attempts=Count('id'),
            best=Max('score'),
            first=Min('submitted_at'),
            last=Max('submitted_at'),
            first_pass=Min('submitted_at', filter=Q(status='passed')),
        )
    )
    for row in totals.iterator():
        progress, _ = StudentProgress.objects.get_or_create(
            user_id=row['user_id'], exercise_id=row['exercise_id'],
        )
        # update(), not save(): `last_attempt_at` is auto_now.
        StudentProgress.objects.filter(pk=progress.pk).update(
            started=True,
            started_at=progress.started_at or row['first'],
            total_attempts=row['attempts'],
            best_score=min(row['best'] or 0, 100),
            completed=row['first_pass'] is not None,
            completed_at=row['first_pass'],
            last_attempt_at=row['last'],
        )


class Migration(migrations.Migration):

    dependencies = [
        ('learning', '0005_alter_course_banner_image_alter_course_thumbnail_and_more'),
    ]

    operations = [
        migrations.RunPython(rebuild, migrations.RunPython.noop),
    ]
