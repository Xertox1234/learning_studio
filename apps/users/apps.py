from django.apps import AppConfig


class UsersConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.users"
    verbose_name = "Users"

    def ready(self):
        import apps.users.models  # noqa: F401  (loads the signal handlers)
        import apps.users.signals  # noqa: F401
