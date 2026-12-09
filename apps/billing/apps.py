"""App config for Stripe billing."""

from django.apps import AppConfig


class BillingConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.billing"
    label = "billing"
    verbose_name = "Billing"

    def ready(self) -> None:
        from django.contrib.auth import get_user_model
        from django.db.models.signals import pre_delete

        from . import checks  # noqa: F401  (registers the system checks)
        from .deletion import cancel_before_user_delete

        pre_delete.connect(
            cancel_before_user_delete,
            sender=get_user_model(),
            dispatch_uid="billing-cancel-before-user-delete",
        )
