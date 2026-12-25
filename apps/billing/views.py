"""Billing endpoints. The webhook keeps access in step with Stripe."""

import logging
import uuid
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import TYPE_CHECKING, Any, cast

import stripe
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import transaction
from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST
from django_ratelimit.decorators import ratelimit
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from apps.users.access import can_use_ai

from . import gateway
from .checkout import trial_end_for
from .deletion import DEAD_STATUSES
from .models import StripeEvent, Subscription
from .sync import (
    CHECKOUT_BLOCKED,
    AccessState,
    StaleReadError,
    access_state,
    account_named_in,
    cut_revoked_access,
    paid_period_end,
    period_version,
    restore_access,
    set_period_revoked,
    sync_stripe_subscription,
    user_for_customer,
)

User = get_user_model()

if TYPE_CHECKING:
    from apps.users.models import User as UserModel

logger = logging.getLogger(__name__)

SUBSCRIPTION_EVENTS = frozenset(
    {
        "checkout.session.completed",
        "customer.subscription.created",
        "customer.subscription.updated",
        "customer.subscription.deleted",
        "invoice.paid",
    }
)

# A payment taken back, or given back after a won dispute. The dispute events are
# the ones where money moves.
REFUND_EVENT = "charge.refunded"
REINSTATED_EVENT = "charge.dispute.funds_reinstated"
DISPUTE_EVENTS = frozenset({"charge.dispute.funds_withdrawn", REINSTATED_EVENT})

HANDLED_EVENTS = SUBSCRIPTION_EVENTS | DISPUTE_EVENTS | {REFUND_EVENT}


@dataclass(frozen=True)
class PaymentState:
    """The period a refunded or disputed payment was for, and whether it is taken back."""

    period_end: datetime
    revoked: bool
    # The version of the period's row before Stripe was asked.
    seen_version: int


@dataclass(frozen=True)
class StripeFacts:
    """What Stripe says now about the subscription an event concerns."""

    subscription: dict[str, Any]
    # The subscription's access row before Stripe was asked.
    seen_access: AccessState
    # Set for refunds and disputes only.
    payment: PaymentState | None = None


def subscription_id_from(event_obj: Mapping[str, Any], event_type: str) -> str | None:
    """The Stripe subscription id an event is about, or None."""
    if event_type.startswith("customer.subscription."):
        return event_obj.get("id")
    if event_type == "checkout.session.completed":
        return event_obj.get("subscription")
    if event_type == "invoice.paid":
        details = (event_obj.get("parent") or {}).get("subscription_details") or {}
        return details.get("subscription") or event_obj.get("subscription")
    return None


def _is_taken_back(charge_id: str, event_type: str | None = None) -> bool:
    """Whether a payment was refunded in full or lost to a dispute, as Stripe has it now.

    `event_type` is given for the payment the event is about.
    """
    # `refunded` is false after a partial refund.
    if gateway.retrieve_charge(charge_id).get("refunded"):
        return True
    if event_type == REFUND_EVENT:
        return False
    # A "warning_" status is an inquiry: no money has moved.
    return any(
        dispute["status"] != "won" and not dispute["status"].startswith("warning_")
        for dispute in gateway.list_disputes(charge_id)
    )


def _payment_facts(charge_id: str, event_type: str) -> StripeFacts | None:
    """What a refund or dispute of this charge means, or None to leave access alone."""
    charge = gateway.retrieve_charge(charge_id)
    invoice = None
    if charge.get("payment_intent"):
        invoice = gateway.invoice_for_payment(charge["payment_intent"])
    elif charge.get("customer"):
        invoice = gateway.invoice_for_charge(charge_id, charge["customer"])
    if invoice is None:
        return None
    sub_id = subscription_id_from(invoice, "invoice.paid")
    period_end = paid_period_end(invoice)
    if not sub_id or period_end is None:
        return None
    # The version first, then the state that can change.
    seen_version = period_version(sub_id, period_end)
    # A payment made outside Stripe (None) counts as money that is still there.
    revoked = _is_taken_back(charge_id, event_type) and all(
        other is not None and _is_taken_back(other) for other in invoice.get("other_charges", [])
    )
    if not revoked and event_type != REINSTATED_EVENT:
        # Only a won dispute gives a period back, not a partial refund.
        return None
    payment = PaymentState(period_end, revoked, seen_version)
    return _subscription_facts(sub_id, payment)


def _subscription_facts(sub_id: str, payment: PaymentState | None = None) -> StripeFacts:
    seen = access_state(sub_id)
    return StripeFacts(gateway.retrieve_subscription(sub_id), seen, payment)


def _facts_for(event_obj: Mapping[str, Any], event_type: str) -> StripeFacts | None:
    """Everything the webhook needs from Stripe, or None when there is nothing to do."""
    if event_type == REFUND_EVENT:
        return _payment_facts(event_obj["id"], event_type)
    if event_type in DISPUTE_EVENTS:
        return _payment_facts(event_obj["charge"], event_type)
    sub_id = subscription_id_from(event_obj, event_type)
    return _subscription_facts(sub_id) if sub_id else None


@csrf_exempt
@require_POST
def webhook(request: HttpRequest) -> HttpResponse:
    """Apply a Stripe event once.

    Stripe is asked first, with no transaction open; then one transaction stores
    the event and applies it. If either part raises, no event row is left, the
    response is a 500 and Stripe retries.
    """
    if not settings.STRIPE_WEBHOOK_SECRET:
        return HttpResponse(status=503)
    try:
        event = gateway.construct_event(request.body, request.headers.get("Stripe-Signature", ""))
    except (stripe.SignatureVerificationError, ValueError):
        return HttpResponse(status=400)

    event_id = event["id"]
    event_type = event["type"]
    # Saves the calls for a repeat; the insert below is what decides.
    if StripeEvent.objects.filter(event_id=event_id).exists():
        return HttpResponse(status=200)
    facts = None
    if event_type in HANDLED_EVENTS:
        try:
            facts = _facts_for(event["data"]["object"], event_type)
        except stripe.InvalidRequestError as exc:
            if exc.code != "resource_missing":
                raise
            # Gone at Stripe: a retry would never succeed, so keep the event.
            logger.warning(
                "Stripe event %s (%s): its object no longer exists", event_id, event_type
            )
        else:
            if facts is None:
                logger.info("Stripe event %s (%s): nothing to apply", event_id, event_type)

    try:
        with transaction.atomic():
            _, created = StripeEvent.objects.get_or_create(event_id=event_id)
            if created and facts is not None and not _apply_facts(facts, event_id, event_type):
                # Nobody to give a live subscription to. Forget the event and
                # answer with an error: Stripe retries for days and shows the
                # failure in its dashboard, where adding `user_id` to the
                # subscription's metadata lets a retry succeed.
                transaction.set_rollback(True)
                return HttpResponse(status=404)
    except StaleReadError:
        logger.info("Stripe event %s (%s): overtaken; Stripe will retry", event_id, event_type)
        return HttpResponse(status=503)
    return HttpResponse(status=200)


def _apply_facts(facts: StripeFacts, event_id: str, event_type: str) -> bool:
    """Write what Stripe said. False when a live subscription has no user."""
    stripe_sub = facts.subscription
    payment = facts.payment
    lifted = False
    if payment is not None:
        # Before the sync, so that it cannot grant the period again.
        lifted = set_period_revoked(
            stripe_sub["id"], payment.period_end, payment.revoked, payment.seen_version
        )
    user = user_for_customer(stripe_sub["customer"], stripe_sub.get("metadata"))
    if user is None and payment is not None:
        # A closed account keeps its date, and may be restored later.
        user = account_named_in(stripe_sub.get("metadata"))
    if user is not None:
        # The base manager also finds soft-deleted accounts.
        user = User._base_manager.select_for_update().filter(pk=user.pk).first()
    if user is None:
        # An ended subscription gives nothing, so nothing is lost by dropping it.
        # Deleting an account ends its subscription and sends such an event.
        ended = stripe_sub["status"] in DEAD_STATUSES
        logger.log(
            logging.INFO if ended else logging.ERROR,
            "Stripe event %s (%s): no user for customer %s",
            event_id,
            event_type,
            stripe_sub["customer"],
        )
        return ended
    if user.is_deleted or not user.is_active:
        logger.info(
            "Stripe event %s (%s): user %s is deleted or inactive; not synced",
            event_id,
            event_type,
            user.pk,
        )
    else:
        sync_stripe_subscription(stripe_sub, user, facts.seen_access)
        user.refresh_from_db(fields=["subscribed_until"])
    # Closed accounts too: one may be opened again later.
    if payment is not None and payment.revoked:
        cut_revoked_access(user, payment.period_end, timezone.now())
    elif payment is not None and lifted:
        restore_access(user, payment.period_end)
    return True


PLANS_CACHE_SECONDS = 600
NOT_CONFIGURED = {"configured": False}


def _body(request: Request) -> dict[str, Any]:
    data = request.data
    return data if isinstance(data, dict) else {}


def _user(request: Request) -> "UserModel":
    return cast("UserModel", request.user)


def _not_configured() -> Response:
    return Response(NOT_CONFIGURED, status=status.HTTP_503_SERVICE_UNAVAILABLE)


ALREADY_SUBSCRIBED = {"detail": "already subscribed; use Manage billing"}


def _provider_error(exc: stripe.StripeError) -> Response:
    # Log the class only: Stripe error text can carry request details.
    logger.error("Stripe call failed: %s", type(exc).__name__)
    return Response({"detail": "payment provider error"}, status=status.HTTP_502_BAD_GATEWAY)


def _plan(price: Mapping[str, Any]) -> dict[str, Any]:
    recurring = price.get("recurring") or {}
    product = price.get("product") or {}
    return {
        "id": price["id"],
        "product_name": product.get("name") if isinstance(product, Mapping) else None,
        "unit_amount": price.get("unit_amount"),
        "currency": price.get("currency"),
        "interval": recurring.get("interval"),
        "interval_count": recurring.get("interval_count"),
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def plans(request: Request) -> Response:
    if not gateway.is_configured():
        return _not_configured()
    ids: list[str] = list(settings.STRIPE_PRICE_IDS)
    if not ids:
        return Response({"configured": True, "plans": []})
    key = "billing:plans:" + ",".join(ids)
    cached = cache.get(key)
    if cached is not None:
        return Response(cached)
    try:
        prices = gateway.list_prices(ids)
    except stripe.StripeError as exc:
        return _provider_error(exc)
    body = {"configured": True, "plans": [_plan(p) for p in prices]}
    cache.set(key, body, PLANS_CACHE_SECONDS)
    return Response(body)


def _claim_checkout(user: "UserModel", customer_id: str, attempt: str) -> Subscription | None:
    """The user's billing row, marked with this attempt; None if already subscribed."""
    with transaction.atomic():
        locked = User.objects.select_for_update().get(pk=user.pk)
        # Another request may have stored its customer first: that one is kept,
        # and this one's stays unused at Stripe.
        row, _ = Subscription.objects.get_or_create(
            user=locked, defaults={"stripe_customer_id": customer_id}
        )
        if row.status in CHECKOUT_BLOCKED:
            return None
        row.checkout_attempt = attempt
        row.save(update_fields=["checkout_attempt"])
    return row


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="10/m", method="POST", block=True)
def checkout(request: Request) -> Response:
    if not gateway.is_configured():
        return _not_configured()
    price_id = _body(request).get("price_id")
    if not isinstance(price_id, str) or price_id not in settings.STRIPE_PRICE_IDS:
        return Response({"detail": "unknown price"}, status=status.HTTP_400_BAD_REQUEST)
    user = _user(request)
    now = timezone.now()
    attempt = uuid.uuid4().hex
    # No lock is held while Stripe answers. Two requests still cannot both leave
    # an open session: each marks the row before it asks Stripe to expire the open
    # ones, and looks at the mark again once its own session exists. Either the
    # newer request marked the row after the older one's session was created, and
    # expires it, or the older one sees the newer mark and closes its own. No URL
    # leaves before that look, so a request that dies midway leaves nothing payable.
    try:
        existing = Subscription.objects.filter(user=user).first()
        if existing is not None and existing.status in CHECKOUT_BLOCKED:
            return Response(ALREADY_SUBSCRIBED, status=status.HTTP_409_CONFLICT)
        customer_id = existing.stripe_customer_id if existing else gateway.create_customer(user)
        row = _claim_checkout(user, customer_id, attempt)
        if row is None:
            return Response(ALREADY_SUBSCRIBED, status=status.HTTP_409_CONFLICT)
        live = gateway.list_live_subscriptions(row.stripe_customer_id)
        if live:
            # Stripe knows of a subscription our row has missed.
            sync_stripe_subscription(live[0], user)
            return Response(ALREADY_SUBSCRIBED, status=status.HTTP_409_CONFLICT)
        gateway.expire_open_checkout_sessions(row.stripe_customer_id)
        subscription_data: dict[str, Any] = {"metadata": {"user_id": str(user.pk)}}
        trial_end = trial_end_for(row.user, row, now)
        if trial_end is not None:
            subscription_data["trial_end"] = trial_end
        params: dict[str, Any] = {
            "mode": "subscription",
            "customer": row.stripe_customer_id,
            "client_reference_id": str(user.pk),
            "line_items": [{"price": price_id, "quantity": 1}],
            "subscription_data": subscription_data,
            "success_url": (
                f"{settings.FRONTEND_BASE_URL}/subscribe/done?session_id={{CHECKOUT_SESSION_ID}}"
            ),
            "cancel_url": f"{settings.FRONTEND_BASE_URL}/subscribe",
        }
        if settings.STRIPE_AUTOMATIC_TAX:
            params["automatic_tax"] = {"enabled": True}
        # A fresh key per attempt: a repeated key would replay a session
        # that the expiry above has just closed.
        session = gateway.create_checkout_session(f"checkout-{user.pk}-{attempt}", **params)
        # No row any more means the account was deleted meanwhile.
        current = Subscription.objects.filter(user=user).first()
        subscribed = current is not None and current.status in CHECKOUT_BLOCKED
        if current is None or subscribed or current.checkout_attempt != attempt:
            gateway.expire_checkout_session(session["id"])
        if subscribed:
            return Response(ALREADY_SUBSCRIBED, status=status.HTTP_409_CONFLICT)
    except stripe.StripeError as exc:
        return _provider_error(exc)
    # An overtaken request gets its closed session's URL: the newer one has the open one.
    return Response({"url": session["url"]})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="10/m", method="POST", block=True)
def checkout_confirm(request: Request) -> Response:
    if not gateway.is_configured():
        return _not_configured()
    session_id = _body(request).get("session_id")
    if not isinstance(session_id, str) or not session_id:
        return Response({"detail": "session_id is required"}, status=status.HTTP_400_BAD_REQUEST)
    user = _user(request)
    try:
        session = gateway.retrieve_checkout_session(session_id)
        if session.get("client_reference_id") != str(user.pk):
            return Response({"detail": "forbidden"}, status=status.HTTP_403_FORBIDDEN)
        stripe_sub = session.get("subscription")
        if isinstance(stripe_sub, dict):
            sync_stripe_subscription(stripe_sub, user)
    except stripe.StripeError as exc:
        return _provider_error(exc)
    row = Subscription.objects.filter(user=user).first()
    fresh = User.objects.get(pk=user.pk)
    return Response(
        {
            "status": (row.status or None) if row else None,
            "can_use_ai": can_use_ai(fresh, timezone.now()),
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="10/m", method="POST", block=True)
def portal(request: Request) -> Response:
    if not gateway.is_configured():
        return _not_configured()
    row = Subscription.objects.filter(user=_user(request)).first()
    if row is None:
        return Response({"detail": "no billing account"}, status=status.HTTP_404_NOT_FOUND)
    try:
        url = gateway.create_portal_session(
            row.stripe_customer_id, f"{settings.FRONTEND_BASE_URL}/subscribe"
        )
    except stripe.StripeError as exc:
        return _provider_error(exc)
    return Response({"url": url})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def billing_status(request: Request) -> Response:
    if not gateway.is_configured():
        return _not_configured()
    row = Subscription.objects.filter(user=_user(request)).first()
    if row is None or not row.status:
        return Response({"status": None})
    end = row.current_period_end
    return Response(
        {
            "status": row.status,
            "current_period_end": end.isoformat() if end else None,
            "cancel_at_period_end": row.cancel_at_period_end,
            "price_id": row.price_id,
        }
    )
