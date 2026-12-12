"""Delete tutor and project AI conversations older than the retention period."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from django.core.management.base import BaseCommand, CommandParser
from django.db.models import Exists, OuterRef, Q
from django.utils import timezone

from apps.api.services.lesson_points import scoring_keys
from apps.blog.models import LessonPage, WagtailLessonProgress
from apps.learning.models import LessonScore, TutorExchange
from apps.projects.models import ProjectChatMessage, ProjectChatUsage


class Command(BaseCommand):
    # Nothing in the app runs this: schedule it daily on the server (cron or
    # the host's scheduler), as CLAUDE.md says under "What the code will not tell you".
    help = (
        "Delete tutor chat and project AI chat rows older than --days (default 90). "
        "Run it daily. "
        "Answered help on a lesson the learner has not finished loses its words "
        "but is kept, because it still lowers what the card is worth."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("--days", type=int, default=90)

    def handle(self, *args: Any, **options: Any) -> None:
        cutoff = timezone.now() - timedelta(days=options["days"])
        old = TutorExchange.objects.filter(created_at__lt=cutoff)
        # Help that will still be counted when the lesson is scored: answered,
        # on a quiz or puzzle card, in a lesson the learner has not finished.
        # Which cards score is read again on every run, so a kept row goes once
        # its card is no longer a quiz or puzzle, or the lesson is finished.
        unsettled = (
            old.filter(status=TutorExchange.Status.ANSWERED)
            .exclude(card_key="")
            .exclude(
                Exists(LessonScore.objects.filter(user=OuterRef("user"), page=OuterRef("page")))
            )
            .exclude(
                Exists(
                    WagtailLessonProgress.objects.filter(
                        user=OuterRef("user"), lesson=OuterRef("page")
                    )
                )
            )
        )
        scored = Q(pk__in=[])
        pages = LessonPage.objects.filter(pk__in=unsettled.values("page"))
        for page in pages:
            scored |= Q(page=page, card_key__in=scoring_keys(page))
        counted = unsettled.filter(scored)
        kept = counted.exclude(question="", reply="").update(
            question="", reply="", emotion="", gesture=""
        )
        deleted, _ = old.exclude(pk__in=counted.values("pk")).delete()
        project_deleted, _ = ProjectChatMessage.objects.filter(created_at__lt=cutoff).delete()
        ProjectChatUsage.objects.filter(day__lt=cutoff.date()).delete()
        self.stdout.write(
            f"Deleted {deleted} tutor chat rows from before {cutoff:%Y-%m-%d}; "
            f"emptied {kept} kept for an unfinished lesson's points. "
            f"Deleted {project_deleted} project AI chat rows."
        )
