"""Turn Stripe subscription state into local rows and `User.subscribed_until`.

Only this module writes `subscribed_until` in the billing code. The policy:

- A sync (webhook, checkout, the daily command) only ever extends the date, so a
  date set by staff is never shortened, and a cancelled subscription keeps the
  period already paid for.
- The one exception is a payment taken back: refunded in full, or withdrawn by a
  dispute that is not won. The period it paid for is recorded in `RevokedPeriod`,
  which stops later syncs from granting it, and `cut_revoked_access` ends access
  now. A date later than that period (a staff grant, or a later paid period) stays.
- A partial refund, a refunded proration and a dispute inquiry (no money moved)
  change nothing. A dispute won later lifts the revocation.
- A staff date that falls inside the revoked period cannot be told from
  billing's own, so it ends too. Staff can set a date again afterwards, and no
  sync will shorten it.
"""

from collections.abc import Mapping
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any

from django.contrib.auth import get_user_model
from django.db import transaction

from .models import RevokedPeriod, Subscription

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


def paid_period_end(invoice: Mapping[str, Any]) -> datetime | None:
    """End of the full subscription period an invoice paid for, as aware UTC.

    None when it billed no full period: only prorations or one-off items.
    """
    stamps = []
    for line in (invoice.get("lines") or {}).get("data") or []:
        details = (line.get("parent") or {}).get("subscription_item_details")
        if details and not details.get("proration"):
            stamps.append(line["period"]["end"])
    if not stamps:
        return None
    return datetime.fromtimestamp(max(stamps), tz=UTC)


def set_period_revoked(subscription_id: str, period_end: datetime, revoked: bool) -> None:
    """Record that a period gives no access, or lift that after a won dispute."""
    if revoked:
        RevokedPeriod.objects.get_or_create(
            stripe_subscription_id=subscription_id, period_end=period_end
        )
    else:
        RevokedPeriod.objects.filter(
            stripe_subscription_id=subscription_id, period_end=period_end
        ).delete()


def _gives_access(sub: Subscription) -> bool:
    if sub.status not in ACCESS_STATUSES or sub.current_period_end is None:
        return False
    return not RevokedPeriod.objects.filter(
        stripe_subscription_id=sub.stripe_subscription_id, period_end=sub.current_period_end
    ).exists()


def cut_revoked_access(user: "UserModel", period_end: datetime, now: datetime) -> None:
    """End access that came from a revoked period. The caller holds the user's lock.

    See the module docstring for what is left alone.
    """
    existing = user.subscribed_until
    if existing is None or existing > period_end or existing <= now:
        return
    row = Subscription.objects.filter(user=user).first()
    until = now
    if row is not None and row.current_period_end is not None and _gives_access(row):
        # Another period, paid for and not revoked, is still running.
        until = max(now, row.current_period_end)
    user.subscribed_until = min(existing, until)
    user.save(update_fields=["subscribed_until"])


def apply_subscription(sub: Subscription) -> None:
    """Extend the user's access to the period end; never shorten it."""
    if sub.current_period_end is None or not _gives_access(sub):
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
        # Read again under the lock: the caller's copy is from before its Stripe
        # call, and its date may have been changed since.
        user = User._default_manager.select_for_update().get(pk=user.pk)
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
