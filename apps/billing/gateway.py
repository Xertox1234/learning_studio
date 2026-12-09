"""Every call to Stripe goes through this module, so tests can mock it."""

from typing import TYPE_CHECKING, Any

import stripe
from django.conf import settings

if TYPE_CHECKING:
    from apps.users.models import User as UserModel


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


def list_prices(ids: list[str]) -> list[dict[str, Any]]:
    """Each configured price with its product expanded, as plain dicts."""
    prices: list[dict[str, Any]] = []
    for price_id in ids:
        price = client().v1.prices.retrieve(price_id, params={"expand": ["product"]})
        prices.append(price.to_dict())
    return prices


def create_customer(user: "UserModel") -> str:
    """A new Stripe customer for the user; returns its id."""
    customer = client().v1.customers.create(
        params={"email": user.email, "metadata": {"user_id": str(user.pk)}}
    )
    return str(customer.id)


def create_checkout_session(idempotency_key: str, **params: Any) -> dict[str, Any]:
    """A subscription Checkout Session, as a plain dict."""
    session = client().v1.checkout.sessions.create(
        params=params,  # type: ignore[arg-type]
        options={"idempotency_key": idempotency_key},
    )
    data: dict[str, Any] = session.to_dict()
    return data


def retrieve_checkout_session(session_id: str) -> dict[str, Any]:
    """A Checkout Session with its subscription expanded, as a plain dict."""
    session = client().v1.checkout.sessions.retrieve(
        session_id, params={"expand": ["subscription"]}
    )
    data: dict[str, Any] = session.to_dict()
    return data


def create_portal_session(customer_id: str, return_url: str) -> str:
    """A billing-portal session for the customer; returns its URL."""
    session = client().v1.billing_portal.sessions.create(
        params={"customer": customer_id, "return_url": return_url}
    )
    return str(session.url)


def list_live_subscriptions(customer_id: str) -> list[dict[str, Any]]:
    """The customer's subscriptions that still bill or could still be paid, as plain dicts."""
    from .sync import CHECKOUT_BLOCKED

    subs = client().v1.subscriptions.list(params={"customer": customer_id, "status": "all"})
    return [sub.to_dict() for sub in subs.auto_paging_iter() if sub.status in CHECKOUT_BLOCKED]


def expire_open_checkout_sessions(customer_id: str) -> None:
    """Expire every open Checkout Session of the customer, so none of them can still be paid."""
    stripe_client = client()
    sessions = stripe_client.v1.checkout.sessions.list(
        params={"customer": customer_id, "status": "open"}
    )
    for session in sessions.auto_paging_iter():
        stripe_client.v1.checkout.sessions.expire(session.id)


def cancel_subscription_now(subscription_id: str) -> None:
    """End the subscription at once, with no refund. Stripe keeps its records."""
    client().v1.subscriptions.cancel(subscription_id)
