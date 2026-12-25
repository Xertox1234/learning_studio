"""Turn Stripe subscription state into local rows and `User.subscribed_until`.

Only this module writes `subscribed_until` in the billing code. The policy:

- A sync (webhook, checkout, the daily command) only ever extends the date, so a
  date set by staff is never shortened, and a cancelled subscription keeps the
  period already paid for.
- The one exception is a payment taken back: refunded in full, or withdrawn by a
  dispute that is not won. The period it paid for is marked in `PaidPeriod`,
  which stops later syncs from granting it, and `cut_revoked_access` ends access
  now. A date later than that period (a staff grant, or a later paid period) stays.
  So does the paid time of the user's other subscriptions, cancelled ones too, but
  not a renewal that was never paid (`SubscriptionAccess`).
- When several payments settled one invoice, giving back some of them is a partial
  refund. The period ends once no payment is left.
- A partial refund, a refunded proration and a dispute inquiry (no money moved)
  change nothing. A dispute won later gives the period back.
- A refund that fails keeps access ended: Stripe returns the money to the seller,
  who still owes it to the customer.
- A staff date that falls inside the revoked period cannot be told from
  billing's own, so it ends too. Staff can set a date again afterwards, and no
  sync will shorten it.
"""

from collections.abc import Mapping
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any, NamedTuple

from django.contrib.auth import get_user_model
from django.db import transaction

from .models import PaidPeriod, Subscription, SubscriptionAccess

if TYPE_CHECKING:
    from apps.users.models import User as UserModel

User = get_user_model()


class StaleReadError(Exception):
    """Another request wrote this period while this one was asking Stripe."""


class AccessState(NamedTuple):
    """What a subscription's `SubscriptionAccess` row holds; both None without a row."""

    access_until: datetime | None = None
    paid: bool | None = None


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


def period_version(subscription_id: str, period_end: datetime) -> int:
    """The version of a period's row; 0 when there is none. Read before asking Stripe."""
    row = PaidPeriod.objects.filter(
        stripe_subscription_id=subscription_id, period_end=period_end
    ).first()
    return row.version if row else 0


def set_period_revoked(
    subscription_id: str, period_end: datetime, revoked: bool, seen_version: int
) -> bool:
    """Store whether a period is revoked. True when this lifts a revocation.

    Raises `StaleReadError` when the row has changed since `seen_version`, so that
    an older answer from Stripe never overwrites a newer one.
    """
    row, _ = PaidPeriod.objects.select_for_update().get_or_create(
        stripe_subscription_id=subscription_id, period_end=period_end
    )
    if row.version != seen_version:
        raise StaleReadError
    lifted = row.revoked and not revoked
    row.revoked = revoked
    row.version += 1
    row.save()
    return lifted


def _is_revoked(subscription_id: str, period_end: datetime) -> bool:
    return PaidPeriod.objects.filter(
        stripe_subscription_id=subscription_id, period_end=period_end, revoked=True
    ).exists()


def cut_revoked_access(user: "UserModel", period_end: datetime, now: datetime) -> None:
    """End access that came from a revoked period. The caller holds the user's lock.

    See the module docstring for what is left alone.
    """
    existing = user.subscribed_until
    if existing is None or existing > period_end or existing <= now:
        return
    # Other periods, paid for and not revoked, that are still running.
    running = SubscriptionAccess.objects.filter(user=user, paid=True, access_until__gt=now)
    kept = [
        row.access_until
        for row in running
        if not _is_revoked(row.stripe_subscription_id, row.access_until)
    ]
    user.subscribed_until = min(existing, max(kept, default=now))
    user.save(update_fields=["subscribed_until"])


def restore_access(user: "UserModel", period_end: datetime) -> None:
    """Give a period back after a won dispute, even if the subscription has ended since.

    The caller holds the user's lock.
    """
    existing = user.subscribed_until
    user.subscribed_until = max(existing, period_end) if existing else period_end
    user.save(update_fields=["subscribed_until"])


def apply_subscription(sub: Subscription) -> None:
    """Extend the user's access to the period end; never shorten it."""
    if sub.status not in ACCESS_STATUSES or sub.current_period_end is None:
        return
    sub_id = sub.stripe_subscription_id
    if sub_id is not None and _is_revoked(sub_id, sub.current_period_end):
        return
    user = sub.user
    existing = user.subscribed_until
    user.subscribed_until = (
        max(existing, sub.current_period_end) if existing else sub.current_period_end
    )
    user.save(update_fields=["subscribed_until"])


def _is_period_paid(stripe_sub: Mapping[str, Any], period_end: datetime) -> bool | None:
    """Whether the subscription's current period is paid; None when Stripe's answer does not say."""
    if stripe_sub["status"] in ("past_due", "unpaid"):
        return False
    invoice = stripe_sub.get("latest_invoice")
    if isinstance(invoice, str):
        # Only its id: the checkout calls do not fetch the invoice.
        return None
    # The latest invoice may also be for a proration.
    if invoice is not None and paid_period_end(invoice) == period_end:
        return bool(invoice["status"] == "paid")
    return True if stripe_sub["status"] in ACCESS_STATUSES else None


def access_state(subscription_id: str) -> AccessState:
    """The state of a subscription's access row. Read before asking Stripe."""
    row = SubscriptionAccess.objects.filter(stripe_subscription_id=subscription_id).first()
    return AccessState(row.access_until, row.paid) if row else AccessState()


def _record_access(
    stripe_sub: Mapping[str, Any], user: "UserModel", seen: AccessState | None
) -> None:
    """Keep the subscription's `SubscriptionAccess` row in step with Stripe.

    Raises `StaleReadError` when another request has changed the row since `seen`
    and this answer says something else: it may be the older one.
    """
    period_end = period_end_of(stripe_sub)
    if period_end is None:
        return
    paid = _is_period_paid(stripe_sub, period_end)
    rows = SubscriptionAccess.objects.filter(stripe_subscription_id=stripe_sub["id"])
    current = access_state(stripe_sub["id"])
    if seen is not None and current != seen and paid is not None and current != (period_end, paid):
        raise StaleReadError
    if stripe_sub["status"] in ACCESS_STATUSES:
        if paid is None:
            # Keep what is known of this period; Stripe calls the subscription good.
            paid = not rows.filter(access_until=period_end, paid=False).exists()
        SubscriptionAccess.objects.update_or_create(
            stripe_subscription_id=stripe_sub["id"],
            defaults={"user": user, "access_until": period_end, "paid": paid},
        )
    elif paid is not None:
        # No row means that it never gave access.
        rows.update(access_until=period_end, paid=paid)


def sync_replaced_subscription(
    stripe_sub: Mapping[str, Any], user: "UserModel", seen: AccessState
) -> None:
    """Correct the access row of a subscription that is no longer the user's current one.

    Nothing else is written: the user's `Subscription` row and date belong to the
    current one.
    """
    with transaction.atomic():
        # The base manager also finds soft-deleted accounts, which keep these rows.
        User._base_manager.select_for_update().get(pk=user.pk)
        _record_access(stripe_sub, user, seen)


def sync_stripe_subscription(
    stripe_sub: Mapping[str, Any], user: "UserModel", seen: AccessState | None = None
) -> Subscription:
    """Copy a Stripe subscription onto the user's row and apply it.

    With `seen`, the access row's state from before Stripe was asked, it raises
    `StaleReadError` rather than write an answer that another request overtook.
    """
    with transaction.atomic():
        # Read again under the lock: the caller's copy is from before its Stripe
        # call, and its date may have been changed since.
        user = User._default_manager.select_for_update().get(pk=user.pk)
        sub, _ = Subscription.objects.select_for_update().get_or_create(
            user=user, defaults={"stripe_customer_id": stripe_sub["customer"]}
        )
        # Before the return below: a late event may be the one that says whether an
        # older subscription's last period was paid.
        _record_access(stripe_sub, user, seen)
        other = sub.stripe_subscription_id not in (None, stripe_sub["id"])
        live = stripe_sub["status"] in CHECKOUT_BLOCKED
        gives_access = stripe_sub["status"] in ACCESS_STATUSES
        if other and not gives_access and (sub.status in CHECKOUT_BLOCKED or not live):
            # A late event for an old, dead subscription must not overwrite the
            # row of another one. A dead row gives way to any live subscription.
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
    user = account_named_in(metadata)
    return user if user is not None and user.is_active and not user.is_deleted else None


def account_named_in(metadata: Mapping[str, str] | None) -> "UserModel | None":
    """The account in a subscription's metadata, also when it is deleted or inactive."""
    raw = (metadata or {}).get("user_id")
    if raw is None:
        return None
    try:
        pk = int(raw)
    except (TypeError, ValueError):
        return None
    return User._base_manager.filter(pk=pk).first()
