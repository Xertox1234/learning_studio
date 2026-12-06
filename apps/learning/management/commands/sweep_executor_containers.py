"""Remove code-executor containers that a run left behind."""

from typing import Any

from django.core.management.base import BaseCommand, CommandParser

from apps.learning.docker_executor import STALE_AFTER_SECONDS, DockerCodeExecutor


class Command(BaseCommand):
    help = (
        "Remove code-executor containers older than --max-age seconds. "
        "Runs of learner code do this themselves every few minutes; use this "
        "to clear a backlog at once."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument(
            '--max-age',
            type=int,
            default=STALE_AFTER_SECONDS,
            help=f"Age in seconds (default {STALE_AFTER_SECONDS}, minimum 120).",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        # Below two minutes it could remove the container of a run in flight.
        max_age = max(options['max_age'], 120)
        removed = DockerCodeExecutor().cleanup_old_containers(max_age_seconds=max_age)
        self.stdout.write(f"Removed {removed} executor container(s).")
