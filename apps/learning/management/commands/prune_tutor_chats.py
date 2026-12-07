"""Delete tutor conversations older than the retention period."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from django.core.management.base import BaseCommand, CommandParser
from django.utils import timezone

from apps.learning.models import TutorExchange


class Command(BaseCommand):
    help = "Delete tutor chat rows older than --days (default 90). Run it daily."

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("--days", type=int, default=90)

    def handle(self, *args: Any, **options: Any) -> None:
        cutoff = timezone.now() - timedelta(days=options["days"])
        deleted, _ = TutorExchange.objects.filter(created_at__lt=cutoff).delete()
        self.stdout.write(f"Deleted {deleted} tutor chat rows from before {cutoff:%Y-%m-%d}.")
