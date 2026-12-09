"""Billing endpoints. The webhook keeps access in step with Stripe."""

import logging
import uuid
from collections.abc import Mapping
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
from .models import StripeEvent, Subscription
from .sync import CHECKOUT_BLOCKED, sync_stripe_subscription, user_for_customer

User = get_user_model()

if TYPE_CHECKING:
    from apps.users.models import User as UserModel

logger = logging.getLogger(__name__)

HANDLED_EVENTS = frozenset(
    {
        "checkout.session.completed",
        "customer.subscription.created",
        "customer.subscription.updated",
        "customer.subscription.deleted",
        "invoice.paid",
    }
)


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


@csrf_exempt
@require_POST
def webhook(request: HttpRequest) -> HttpResponse:
    if not settings.STRIPE_WEBHOOK_SECRET:
        return HttpResponse(status=503)
    try:
        event = gateway.construct_event(
            request.body, request.headers.get("Stripe-Signature", "")
        )
    except (stripe.SignatureVerificationError, ValueError):
        return HttpResponse(status=400)

    event_id = event["id"]
    event_type = event["type"]
    # One transaction: if anything below raises, the event row rolls back, the
    # response is a 500 and Stripe retries.
    with transaction.atomic():
        _, created = StripeEvent.objects.get_or_create(event_id=event_id)
        if not created:
            return HttpResponse(status=200)
        if event_type not in HANDLED_EVENTS:
            return HttpResponse(status=200)
        sub_id = subscription_id_from(event["data"]["object"], event_type)
        if not sub_id:
            logger.info(
                "Stripe event %s (%s) has no subscription", event_id, event_type
            )
            return HttpResponse(status=200)
        try:
            stripe_sub = gateway.retrieve_subscription(sub_id)
        except stripe.InvalidRequestError as exc:
            if exc.code != "resource_missing":
                raise
            # Gone at Stripe: a retry would never succeed, so keep the event.
            logger.warning(
                "Stripe event %s (%s): subscription %s no longer exists",
                event_id,
                event_type,
                sub_id,
            )
            return HttpResponse(status=200)
        user = user_for_customer(stripe_sub["customer"], stripe_sub.get("metadata"))
        if user is None:
            logger.warning(
                "Stripe event %s (%s): no user for customer %s",
                event_id,
                event_type,
                stripe_sub["customer"],
            )
            return HttpResponse(status=200)
        if user.is_deleted or not user.is_active:
            logger.info(
                "Stripe event %s (%s): user %s is deleted or inactive; not synced",
                event_id,
                event_type,
                user.pk,
            )
            return HttpResponse(status=200)
        sync_stripe_subscription(stripe_sub, user)
    return HttpResponse(status=200)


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
    return Response(
        {"detail": "payment provider error"}, status=status.HTTP_502_BAD_GATEWAY
    )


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


def _customer_row(locked: "UserModel", row: Subscription | None) -> Subscription:
    """The user's billing row, creating the Stripe customer once. Caller holds the lock."""
    if row is None:
        row = Subscription.objects.create(
            user=locked,
            stripe_customer_id=gateway.create_customer(locked),
            status="",
            had_subscription=False,
        )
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
    try:
        with transaction.atomic():
            locked = User.objects.select_for_update().get(pk=user.pk)
            existing = Subscription.objects.filter(user=locked).first()
            if existing is not None and existing.status in CHECKOUT_BLOCKED:
                return Response(ALREADY_SUBSCRIBED, status=status.HTTP_409_CONFLICT)
            # Committed on its own, so a Stripe error below cannot orphan the customer.
            row = _customer_row(locked, existing)
        # The user lock is taken again so two requests cannot both leave an open
        # session: whichever runs second expires the first one's.
        with transaction.atomic():
            locked = User.objects.select_for_update().get(pk=user.pk)
            live = gateway.list_live_subscriptions(row.stripe_customer_id)
            if live:
                # Stripe knows of a subscription our row has missed.
                sync_stripe_subscription(live[0], locked)
                return Response(ALREADY_SUBSCRIBED, status=status.HTTP_409_CONFLICT)
            gateway.expire_open_checkout_sessions(row.stripe_customer_id)
            subscription_data: dict[str, Any] = {"metadata": {"user_id": str(user.pk)}}
            trial_end = trial_end_for(locked, row, now)
            if trial_end is not None:
                subscription_data["trial_end"] = trial_end
            params: dict[str, Any] = {
                "mode": "subscription",
                "customer": row.stripe_customer_id,
                "client_reference_id": str(user.pk),
                "line_items": [{"price": price_id, "quantity": 1}],
                "subscription_data": subscription_data,
                "success_url": (
                    f"{settings.FRONTEND_BASE_URL}/subscribe/done"
                    "?session_id={CHECKOUT_SESSION_ID}"
                ),
                "cancel_url": f"{settings.FRONTEND_BASE_URL}/subscribe",
            }
            if settings.STRIPE_AUTOMATIC_TAX:
                params["automatic_tax"] = {"enabled": True}
            # A fresh key per attempt: a repeated key would replay a session
            # that the expiry above has just closed.
            session = gateway.create_checkout_session(
                f"checkout-{user.pk}-{uuid.uuid4().hex}", **params
            )
    except stripe.StripeError as exc:
        return _provider_error(exc)
    return Response({"url": session["url"]})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="10/m", method="POST", block=True)
def checkout_confirm(request: Request) -> Response:
    if not gateway.is_configured():
        return _not_configured()
    session_id = _body(request).get("session_id")
    if not isinstance(session_id, str) or not session_id:
        return Response(
            {"detail": "session_id is required"}, status=status.HTTP_400_BAD_REQUEST
        )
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
        return Response(
            {"detail": "no billing account"}, status=status.HTTP_404_NOT_FOUND
        )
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
