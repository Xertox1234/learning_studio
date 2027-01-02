"""Every job the server must run once a day, as one command for the host's scheduler."""

import logging
from typing import Any

from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError

logger = logging.getLogger(__name__)

# What each does is in CLAUDE.md, under "Scheduled jobs".
DAILY_JOBS = (
    "prune_tutor_chats",
    "prune_forum_notifications",
    "send_ai_access_emails",
    "sync_subscriptions",
)


class Command(BaseCommand):
    help = "Run every daily job. One that fails does not stop the others."

    def handle(self, *args: Any, **options: Any) -> None:
        failed = []
        for job in DAILY_JOBS:
            self.stdout.write(f"{job}:")
            try:
                call_command(job, stdout=self.stdout, stderr=self.stderr)
            except Exception:
                logger.exception("The daily job %s failed", job)
                failed.append(job)
        if failed:
            raise CommandError(f"Failed: {', '.join(failed)}")
