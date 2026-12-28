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
    event = stripe.Webhook.construct_event(payload, sig_header, settings.STRIPE_WEBHOOK_SECRET)
    data: dict[str, Any] = event.to_dict()
    return data


def retrieve_subscription(subscription_id: str) -> dict[str, Any]:
    """A subscription fetched fresh from Stripe, with its latest invoice, as a plain dict."""
    sub = client().v1.subscriptions.retrieve(subscription_id)
    data: dict[str, Any] = sub.to_dict()
    if data.get("latest_invoice"):
        invoice = client().v1.invoices.retrieve(data["latest_invoice"])
        data["latest_invoice"] = _with_all_lines(invoice.to_dict())
    return data


def _with_all_lines(invoice: dict[str, Any]) -> dict[str, Any]:
    """The invoice with every line: only the first come with it, and prorations sort first."""
    if invoice["lines"].get("has_more"):
        lines = client().v1.invoices.line_items.list(invoice["id"], params={"limit": 100})
        invoice["lines"]["data"] = [line.to_dict() for line in lines.auto_paging_iter()]
    return invoice


def retrieve_charge(charge_id: str) -> dict[str, Any]:
    """A charge fetched fresh from Stripe, as a plain dict."""
    data: dict[str, Any] = client().v1.charges.retrieve(charge_id).to_dict()
    return data


def list_disputes(charge_id: str) -> list[dict[str, Any]]:
    """The disputes of a charge, as plain dicts."""
    disputes = client().v1.disputes.list(params={"charge": charge_id})
    return [dispute.to_dict() for dispute in disputes.auto_paging_iter()]


def invoice_for_payment(payment_intent_id: str) -> dict[str, Any] | None:
    """The invoice a payment intent paid, with all its lines; None when it paid no invoice.

    When other payments settled it too, the key `other_charges` is added: their
    charge ids, with None for a payment made outside Stripe.
    """
    payments = client().v1.invoice_payments.list(
        params={
            "payment": {"type": "payment_intent", "payment_intent": payment_intent_id},
            "expand": ["data.invoice"],
        }
    )
    if not payments.data:
        return None
    return _with_other_charges(payments.data[0].to_dict()["invoice"], payment_intent_id)


def invoice_for_charge(charge_id: str, customer_id: str) -> dict[str, Any] | None:
    """As `invoice_for_payment`, for a charge that has no payment intent.

    Stripe can't look an invoice up by its charge, so this reads the customer's
    paid invoices, newest first.
    """
    invoices = client().v1.invoices.list(
        params={
            "customer": customer_id,
            "status": "paid",
            "limit": 100,
            "expand": ["data.payments"],
        }
    )
    for item in invoices.auto_paging_iter():
        invoice = item.to_dict()
        payments = invoice.get("payments") or {}
        paid = payments.get("data") or []
        if payments.get("has_more"):
            paid = _paid_payments(invoice["id"])
        if any(payment["payment"].get("charge") == charge_id for payment in paid):
            return _with_other_charges(invoice, charge_id)
    return None


def _with_other_charges(invoice: dict[str, Any], own_id: str) -> dict[str, Any]:
    """The invoice with all its lines, and `other_charges` when there are any."""
    others = _other_charges(invoice["id"], own_id)
    if others:
        invoice["other_charges"] = others
    return _with_all_lines(invoice)


def _paid_payments(invoice_id: str) -> list[dict[str, Any]]:
    """An invoice's paid payments, with their payment intents, as plain dicts."""
    payments = client().v1.invoice_payments.list(
        params={
            "invoice": invoice_id,
            "status": "paid",
            "expand": ["data.payment.payment_intent"],
        }
    )
    return [payment.to_dict() for payment in payments.auto_paging_iter()]


def _other_charges(invoice_id: str, own_id: str) -> list[str | None]:
    """The charges of an invoice's paid payments, without the payment `own_id`.

    `own_id` is a payment intent's id, or a charge's when it has no intent.
    """
    charges: list[str | None] = []
    for paid in _paid_payments(invoice_id):
        intent = paid["payment"].get("payment_intent")
        # A payment made outside Stripe has neither an intent nor a charge.
        charge = paid["payment"].get("charge")
        if not paid["amount_paid"] or own_id == (intent["id"] if intent else charge):
            continue
        charges.append(intent["latest_charge"] if intent else charge)
    return charges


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


def update_customer_email(customer_id: str, email: str) -> None:
    """The address Stripe sends the customer's receipts to."""
    client().v1.customers.update(customer_id, params={"email": email})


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
    sessions = client().v1.checkout.sessions.list(
        params={"customer": customer_id, "status": "open"}
    )
    for session in sessions.auto_paging_iter():
        expire_checkout_session(session.id)


def expire_checkout_session(session_id: str) -> None:
    """Expire one Checkout Session. One that has already expired is fine."""
    sessions = client().v1.checkout.sessions
    try:
        sessions.expire(session_id)
    except stripe.InvalidRequestError:
        # Stripe refuses unless the session is open. Two checkout requests may
        # both close the same one; a completed one is still an error.
        if sessions.retrieve(session_id).status != "expired":
            raise


def cancel_subscription_now(subscription_id: str) -> None:
    """End the subscription at once, with no refund. Stripe keeps its records."""
    client().v1.subscriptions.cancel(subscription_id)
