"""Remove code-executor containers that a run left behind."""

from typing import Any

from django.core.management.base import BaseCommand, CommandError, CommandParser

from apps.learning.docker_executor import STALE_AFTER_SECONDS, DockerCodeExecutor

# Below this a sweep could remove the container of a run in flight.
MIN_AGE_SECONDS = 120


class Command(BaseCommand):
    help = (
        "Remove code-executor containers older than --max-age seconds. "
        "Runs of learner code do this themselves every ten minutes; use this "
        "to clear a backlog at once."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument(
            '--max-age',
            type=int,
            default=STALE_AFTER_SECONDS,
            help=(
                f"Age in seconds (default {STALE_AFTER_SECONDS}, "
                f"minimum {MIN_AGE_SECONDS})."
            ),
        )

    def handle(self, *args: Any, **options: Any) -> None:
        max_age: int = options['max_age']
        if max_age < MIN_AGE_SECONDS:
            raise CommandError(f"--max-age must be at least {MIN_AGE_SECONDS} seconds.")
        try:
            removed = DockerCodeExecutor().cleanup_old_containers(max_age_seconds=max_age)
        except Exception as e:
            raise CommandError(f"Could not sweep executor containers: {e}") from e
        self.stdout.write(f"Removed {removed} executor container(s).")
