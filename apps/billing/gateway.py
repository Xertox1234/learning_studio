"""Every call to Stripe goes through this module, so tests can mock it."""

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
