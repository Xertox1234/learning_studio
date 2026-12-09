"""System checks for billing."""

from __future__ import annotations

from typing import Any, Optional, Sequence

from django.apps import AppConfig
from django.conf import settings
from django.core.checks import CheckMessage, Warning, register


@register()
def check_stripe_keys(
    app_configs: Optional[Sequence[AppConfig]] = None, **kwargs: Any
) -> list[CheckMessage]:
    """Warn when only one of the secret key and the webhook secret is set."""
    if bool(settings.STRIPE_SECRET_KEY) == bool(settings.STRIPE_WEBHOOK_SECRET):
        return []
    return [
        Warning(
            "Only one of STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET is set.",
            hint="Set both: without the webhook secret paid subscriptions are never recorded.",
            id="billing.W001",
        )
    ]
