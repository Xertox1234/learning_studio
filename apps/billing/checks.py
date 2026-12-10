"""System checks for billing."""

from __future__ import annotations

from typing import Any, Optional, Sequence
from urllib.parse import urlparse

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


LOCAL_HOSTS = frozenset({"localhost", "127.0.0.1"})


@register()
def check_frontend_base_url(
    app_configs: Optional[Sequence[AppConfig]] = None, **kwargs: Any
) -> list[CheckMessage]:
    """Warn when Stripe would send paying learners back to a localhost address."""
    if not settings.STRIPE_SECRET_KEY or settings.DEBUG:
        return []
    if urlparse(settings.FRONTEND_BASE_URL).hostname not in LOCAL_HOSTS:
        return []
    return [
        Warning(
            "FRONTEND_BASE_URL points at localhost while Stripe is configured and DEBUG is off.",
            hint="Set FRONTEND_BASE_URL to the site's public address; Checkout and "
            "Manage billing return learners there.",
            id="billing.W002",
        )
    ]
