"""Turn Stripe subscription state into local rows and `User.subscribed_until`.

`apply_subscription` is the only writer of `subscribed_until` in the billing code.
"""

from collections.abc import Mapping
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from django.contrib.auth import get_user_model
from django.db import transaction

from .models import Subscription

if TYPE_CHECKING:
    from apps.users.models import User as UserModel

User = get_user_model()

# Statuses that give AI access. Everything else leaves the user's date alone.
ACCESS_STATUSES = frozenset({"active", "trialing"})

# Statuses where the customer still holds a live Stripe subscription, so a new
# Checkout would create a second one.
BLOCKS_NEW_CHECKOUT = ACCESS_STATUSES | frozenset({"past_due", "unpaid", "paused"})

# What the checkout endpoint refuses on: also "incomplete", a subscription whose
# first payment Stripe can still collect. The frontend keeps BLOCKS_NEW_CHECKOUT.
CHECKOUT_BLOCKED = BLOCKS_NEW_CHECKOUT | frozenset({"incomplete"})


def period_end_of(stripe_sub: Mapping[str, Any]) -> datetime | None:
    """Latest `current_period_end` across the subscription's items, as aware UTC."""
    items = (stripe_sub.get("items") or {}).get("data") or []
    stamps = [
        item["current_period_end"] for item in items if item.get("current_period_end") is not None
    ]
    if not stamps:
        return None
    return datetime.fromtimestamp(max(stamps), tz=UTC)


def apply_subscription(sub: Subscription) -> None:
    """Extend the user's access to the period end; never shorten it."""
    if sub.status not in ACCESS_STATUSES or sub.current_period_end is None:
        return
    user = sub.user
    existing = user.subscribed_until
    user.subscribed_until = (
        max(existing, sub.current_period_end) if existing else sub.current_period_end
    )
    user.save(update_fields=["subscribed_until"])


def sync_stripe_subscription(stripe_sub: Mapping[str, Any], user: "UserModel") -> Subscription:
    """Copy a Stripe subscription onto the user's row and apply it."""
    with transaction.atomic():
        sub, _ = Subscription.objects.select_for_update().get_or_create(
            user=user, defaults={"stripe_customer_id": stripe_sub["customer"]}
        )
        other = sub.stripe_subscription_id not in (None, stripe_sub["id"])
        if other and sub.status in CHECKOUT_BLOCKED and stripe_sub["status"] not in ACCESS_STATUSES:
            # A late event for an old, dead subscription must not overwrite the
            # row of a live one. A dead row gives way to any other subscription.
            return sub
        items = (stripe_sub.get("items") or {}).get("data") or []
        sub.user = user
        sub.stripe_customer_id = stripe_sub["customer"]
        sub.stripe_subscription_id = stripe_sub["id"]
        sub.status = stripe_sub["status"]
        sub.price_id = ((items[0].get("price") or {}).get("id") or "") if items else ""
        period_end = period_end_of(stripe_sub)
        if period_end is not None:
            sub.current_period_end = period_end
        sub.cancel_at_period_end = bool(
            stripe_sub.get("cancel_at_period_end") or stripe_sub.get("cancel_at") is not None
        )
        sub.had_subscription = True
        sub.save()
        apply_subscription(sub)
    return sub


def user_for_customer(customer_id: str, metadata: Mapping[str, str] | None) -> "UserModel | None":
    """The user a Stripe customer belongs to: stored row first, then metadata."""
    row = Subscription.objects.select_related("user").filter(stripe_customer_id=customer_id).first()
    if row is not None:
        return row.user
    raw = (metadata or {}).get("user_id")
    if raw is None:
        return None
    try:
        pk = int(raw)
    except (TypeError, ValueError):
        return None
    return User._default_manager.filter(pk=pk, is_active=True).first()
