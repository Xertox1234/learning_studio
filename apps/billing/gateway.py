"""Every call to Stripe goes through this module, so tests can mock it."""

from typing import Any

import stripe
from django.conf import settings


class NotConfigured(Exception):
    """STRIPE_SECRET_KEY is not set."""


def is_configured() -> bool:
    return bool(settings.STRIPE_SECRET_KEY)


def client() -> stripe.StripeClient:
    if not is_configured():
        raise NotConfigured("STRIPE_SECRET_KEY is not set")
    return stripe.StripeClient(settings.STRIPE_SECRET_KEY)


def construct_event(payload: bytes, sig_header: str) -> dict[str, Any]:
    """Verify the webhook signature and parse the event, as a plain dict.

    Raises `stripe.SignatureVerificationError` (bad signature) or `ValueError` (bad payload).
    """
    event = stripe.Webhook.construct_event(
        payload, sig_header, settings.STRIPE_WEBHOOK_SECRET
    )
    data: dict[str, Any] = event.to_dict()
    return data


def retrieve_subscription(subscription_id: str) -> dict[str, Any]:
    """A subscription fetched fresh from Stripe, as a plain dict."""
    sub = client().v1.subscriptions.retrieve(subscription_id)
    data: dict[str, Any] = sub.to_dict()
    return data
