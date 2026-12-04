"""App config for the forum host integration."""

from django.apps import AppConfig


class ForumHostAppConfig(AppConfig):
    """Wires the shared ``wagtail_forum`` package into this project.

    The package deliberately leaves three things to its host: the moderation
    bootstrap, authentication and rate limiting. This app supplies them.
    It must be listed after ``wagtail_forum`` in ``INSTALLED_APPS``.
    """

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.forum_host"
    label = "forum_host"
    verbose_name = "Forum Host Integration"

    def ready(self) -> None:
        from . import checks  # noqa: F401  (registers the system check)
        from .bootstrap import connect

        connect()
