"""System checks for the forum host.

The project requires PostgreSQL: `wagtail_forum` ships migrations written in
PostgreSQL's SQL dialect, and the enrollment and soft-delete code depends on
row locks (`select_for_update`) that SQLite does not have. This check reads
the final settings, so it also catches a settings module that overrides
`DATABASES` after `base.py`.
"""

from __future__ import annotations

from typing import Any, Optional, Sequence

from django.apps import AppConfig
from django.conf import settings
from django.core.checks import CheckMessage, Error, register

REQUIRED_ENGINE = "django.db.backends.postgresql"


# Deliberately untagged: checks tagged `database` only run during `migrate`
# or with `check --database`, and this one must also stop `runserver`.
# (`test` builds its database before running checks, so on a wrong engine it
# fails earlier, in the forum package's migrations.)
@register()
def check_database_is_postgresql(
    app_configs: Optional[Sequence[AppConfig]] = None,
    databases: Optional[Sequence[str]] = None,
    **kwargs: Any,
) -> list[CheckMessage]:
    """Fail when any configured database is not PostgreSQL."""
    errors: list[CheckMessage] = []
    for alias, database in settings.DATABASES.items():
        engine = database.get("ENGINE", "")
        if engine != REQUIRED_ENGINE:
            errors.append(
                Error(
                    f"Database '{alias}' uses '{engine}', but this project "
                    "requires PostgreSQL.",
                    hint=(
                        f"Set DATABASES['{alias}']['ENGINE'] to "
                        f"'{REQUIRED_ENGINE}' (see the Database section of "
                        "learning_community/settings/base.py)."
                    ),
                    id="forum_host.E001",
                )
            )
    return errors
