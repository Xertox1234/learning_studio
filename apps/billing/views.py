"""Billing endpoints. The webhook keeps access in step with Stripe."""

import logging
from collections.abc import Mapping
from typing import Any

import stripe
from django.conf import settings
from django.db import transaction
from django.http import HttpRequest, HttpResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from . import gateway
from .models import StripeEvent
from .sync import sync_stripe_subscription, user_for_customer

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
        return details.get("subscription")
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
        stripe_sub = gateway.retrieve_subscription(sub_id)
        user = user_for_customer(stripe_sub["customer"], stripe_sub.get("metadata"))
        if user is None:
            logger.warning(
                "Stripe event %s (%s): no user for customer %s",
                event_id,
                event_type,
                stripe_sub["customer"],
            )
            return HttpResponse(status=200)
        sync_stripe_subscription(stripe_sub, user)
    return HttpResponse(status=200)
