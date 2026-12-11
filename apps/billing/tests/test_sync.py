"""Tests for apps.billing.sync: the single writer of User.subscribed_until."""

from datetime import UTC, datetime, timedelta
from typing import Any

from django.contrib.auth import get_user_model
from django.test import TestCase

from apps.billing.models import Subscription
from apps.billing.sync import (
    apply_subscription,
    period_end_of,
    sync_stripe_subscription,
    user_for_customer,
)

User = get_user_model()


def ts(dt: datetime) -> int:
    return int(dt.timestamp())


def stripe_sub(
    status: str = "active",
    period_end: int | None = None,
    cancel_at_period_end: bool = False,
    cancel_at: int | None = None,
    items: int = 1,
) -> dict[str, Any]:
    if period_end is None:
        period_end = ts(datetime.now(UTC) + timedelta(days=30))
    return {
        "id": "sub_123",
        "customer": "cus_123",
        "status": status,
        "cancel_at_period_end": cancel_at_period_end,
        "cancel_at": cancel_at,
        "items": {
            "data": [
                {"price": {"id": f"price_{i}"}, "current_period_end": period_end}
                for i in range(items)
            ]
        },
    }


class SyncTests(TestCase):
    def setUp(self) -> None:
        self.user = User.objects.create_user(
            username="pay", email="pay@example.com", password="pw-12345-xyz"
        )

    def sync(self, **kwargs: Any) -> Subscription:
        return sync_stripe_subscription(stripe_sub(**kwargs), self.user)

    def test_active_sets_date_to_period_end(self) -> None:
        end = ts(datetime.now(UTC) + timedelta(days=30))
        self.sync(period_end=end)
        self.user.refresh_from_db()
        assert self.user.subscribed_until == datetime.fromtimestamp(end, tz=UTC)

    def test_trialing_sets_date(self) -> None:
        self.sync(status="trialing")
        self.user.refresh_from_db()
        assert self.user.subscribed_until is not None

    def test_renewal_moves_date_forward(self) -> None:
        first = ts(datetime.now(UTC) + timedelta(days=30))
        second = ts(datetime.now(UTC) + timedelta(days=60))
        self.sync(period_end=first)
        self.sync(period_end=second)
        self.user.refresh_from_db()
        assert self.user.subscribed_until == datetime.fromtimestamp(second, tz=UTC)

    def test_stale_other_subscription_does_not_overwrite(self) -> None:
        new = {**stripe_sub(), "id": "sub_new"}
        sync_stripe_subscription(new, self.user)
        old = {**stripe_sub(status="canceled"), "id": "sub_old"}
        row = sync_stripe_subscription(old, self.user)
        row.refresh_from_db()
        assert row.stripe_subscription_id == "sub_new"
        assert row.status == "active"

    def test_new_active_subscription_replaces_row(self) -> None:
        sync_stripe_subscription({**stripe_sub(status="canceled"), "id": "sub_old"}, self.user)
        row = sync_stripe_subscription({**stripe_sub(), "id": "sub_new"}, self.user)
        row.refresh_from_db()
        assert row.stripe_subscription_id == "sub_new"
        assert row.status == "active"

    def test_live_unpaid_subscription_replaces_dead_row(self) -> None:
        for status in ("past_due", "unpaid", "paused", "incomplete"):
            with self.subTest(status):
                Subscription.objects.all().delete()
                sync_stripe_subscription(
                    {**stripe_sub(status="canceled"), "id": "sub_old"}, self.user
                )
                row = sync_stripe_subscription(
                    {**stripe_sub(status=status), "id": f"sub_{status}"}, self.user
                )
                row.refresh_from_db()
                assert row.stripe_subscription_id == f"sub_{status}"
                assert row.status == status

    def test_late_dead_event_keeps_incomplete_row(self) -> None:
        sync_stripe_subscription({**stripe_sub(status="incomplete"), "id": "sub_new"}, self.user)
        row = sync_stripe_subscription(
            {**stripe_sub(status="canceled"), "id": "sub_old"}, self.user
        )
        row.refresh_from_db()
        assert row.stripe_subscription_id == "sub_new"
        assert row.status == "incomplete"

    def test_never_shortens_staff_date(self) -> None:
        long = datetime.now(UTC).replace(microsecond=0) + timedelta(days=365)
        self.user.subscribed_until = long
        self.user.save(update_fields=["subscribed_until"])
        self.sync(period_end=ts(datetime.now(UTC) + timedelta(days=30)))
        self.user.refresh_from_db()
        assert self.user.subscribed_until == long

    def test_cancel_at_period_end_keeps_date_and_flags_row(self) -> None:
        end = ts(datetime.now(UTC) + timedelta(days=30))
        row = self.sync(period_end=end, cancel_at_period_end=True)
        self.user.refresh_from_db()
        assert row.cancel_at_period_end is True
        assert self.user.subscribed_until == datetime.fromtimestamp(end, tz=UTC)

    def test_cancel_at_only_counts_as_cancelled(self) -> None:
        end = ts(datetime.now(UTC) + timedelta(days=30))
        row = self.sync(period_end=end, cancel_at=end)
        assert row.cancel_at_period_end is True

    def test_sets_had_subscription(self) -> None:
        row = self.sync()
        assert row.had_subscription is True
        assert row.stripe_subscription_id == "sub_123"
        assert row.stripe_customer_id == "cus_123"
        assert row.price_id == "price_0"

    def test_period_end_of_no_items_is_none(self) -> None:
        assert period_end_of(stripe_sub(items=0)) is None

    def test_sync_with_no_items_leaves_date(self) -> None:
        end = ts(datetime.now(UTC) + timedelta(days=30))
        self.sync(period_end=end)
        self.user.refresh_from_db()
        before = self.user.subscribed_until
        row = self.sync(items=0)
        self.user.refresh_from_db()
        assert self.user.subscribed_until == before
        assert row.current_period_end == before
        assert row.price_id == ""

    def test_period_end_uses_latest_item(self) -> None:
        early = ts(datetime.now(UTC) + timedelta(days=10))
        late = ts(datetime.now(UTC) + timedelta(days=40))
        sub = stripe_sub(items=2)
        sub["items"]["data"][0]["current_period_end"] = early
        sub["items"]["data"][1]["current_period_end"] = late
        assert period_end_of(sub) == datetime.fromtimestamp(late, tz=UTC)

    def test_user_for_customer_prefers_stored_row(self) -> None:
        other = User.objects.create_user(
            username="other", email="o@example.com", password="pw-12345-xyz"
        )
        self.sync()
        assert user_for_customer("cus_123", {"user_id": str(other.pk)}) == self.user

    def test_user_for_customer_falls_back_to_metadata(self) -> None:
        assert user_for_customer("cus_x", {"user_id": str(self.user.pk)}) == self.user

    def test_user_for_customer_metadata_ignores_inactive_and_bad_ids(self) -> None:
        assert user_for_customer("cus_x", {"user_id": "abc"}) is None
        self.user.is_active = False
        self.user.save(update_fields=["is_active"])
        assert user_for_customer("cus_x", {"user_id": str(self.user.pk)}) is None

    def test_user_for_customer_unknown_is_none(self) -> None:
        assert user_for_customer("cus_x", None) is None
        assert user_for_customer("cus_x", {}) is None

    def test_apply_subscription_without_period_end_is_noop(self) -> None:
        row = Subscription.objects.create(
            user=self.user, stripe_customer_id="cus_1", status="active"
        )
        apply_subscription(row)
        self.user.refresh_from_db()
        assert self.user.subscribed_until is None

    def test_non_access_status_leaves_date(self) -> None:
        existing = datetime.now(UTC).replace(microsecond=0) + timedelta(days=5)
        statuses = [
            "past_due",
            "unpaid",
            "incomplete",
            "incomplete_expired",
            "paused",
            "canceled",
        ]
        for status in statuses:
            for start in (None, existing):
                with self.subTest(status=status, start=start):
                    self.user.subscribed_until = start
                    self.user.save(update_fields=["subscribed_until"])
                    Subscription.objects.filter(user=self.user).delete()
                    sync_stripe_subscription(stripe_sub(status=status), self.user)
                    self.user.refresh_from_db()
                    assert self.user.subscribed_until == start
