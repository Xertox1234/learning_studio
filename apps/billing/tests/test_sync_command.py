"""Tests for the daily `sync_subscriptions` command."""

from datetime import UTC, datetime, timedelta
from io import StringIO
from typing import Any
from unittest import mock

import stripe
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase

from apps.billing.models import Subscription, SubscriptionAccess
from apps.billing.sync import sync_stripe_subscription

User = get_user_model()


def stripe_sub(sub_id: str, customer: str, status: str, end: datetime) -> dict[str, Any]:
    return {
        "id": sub_id,
        "customer": customer,
        "status": status,
        "cancel_at_period_end": False,
        "cancel_at": None,
        "items": {
            "data": [{"price": {"id": "price_1"}, "current_period_end": int(end.timestamp())}]
        },
    }


class SyncCommandTests(TestCase):
    def make_row(self, n: int, status: str = "past_due") -> Subscription:
        user = User.objects.create_user(
            username=f"u{n}", email=f"u{n}@example.com", password="pw-12345-xyz"
        )
        return Subscription.objects.create(
            user=user,
            stripe_customer_id=f"cus_{n}",
            stripe_subscription_id=f"sub_{n}",
            status=status,
        )

    def run_command(self) -> str:
        out = StringIO()
        call_command("sync_subscriptions", stdout=out)
        return out.getvalue()

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.retrieve_subscription")
    def test_sync_command_updates_row(self, retrieve: mock.Mock, _cfg: mock.Mock) -> None:
        row = self.make_row(1)
        end = datetime.now(UTC) + timedelta(days=30)
        retrieve.return_value = stripe_sub("sub_1", "cus_1", "active", end)
        out = self.run_command()
        row.refresh_from_db()
        row.user.refresh_from_db()
        retrieve.assert_called_once_with("sub_1")
        assert row.status == "active"
        assert row.current_period_end == end.replace(microsecond=0)
        assert row.user.subscribed_until == end.replace(microsecond=0)
        assert "Synced 1 subscriptions." in out

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.retrieve_subscription")
    def test_sync_command_continues_after_error(self, retrieve: mock.Mock, _cfg: mock.Mock) -> None:
        first = self.make_row(1)
        second = self.make_row(2)
        end = datetime.now(UTC) + timedelta(days=30)

        def fake(sub_id: str) -> dict[str, Any]:
            if sub_id == "sub_1":
                raise stripe.APIConnectionError("boom")
            return stripe_sub("sub_2", "cus_2", "active", end)

        retrieve.side_effect = fake
        with self.assertLogs("apps.billing", level="ERROR"):
            out = self.run_command()
        first.refresh_from_db()
        second.refresh_from_db()
        assert first.status == "past_due"
        assert second.status == "active"
        assert "Synced 1 subscriptions." in out

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.retrieve_subscription")
    def test_sync_command_continues_after_unexpected_error(
        self, retrieve: mock.Mock, _cfg: mock.Mock
    ) -> None:
        self.make_row(1)
        second = self.make_row(2)
        end = datetime.now(UTC) + timedelta(days=30)

        def fake(sub_id: str) -> dict[str, Any]:
            if sub_id == "sub_1":
                return {"id": "sub_1"}  # no "customer": sync raises KeyError
            return stripe_sub("sub_2", "cus_2", "active", end)

        retrieve.side_effect = fake
        with self.assertLogs("apps.billing", level="ERROR") as logs:
            out = self.run_command()
        assert logs.records[0].exc_info is not None
        assert logs.records[0].exc_info[0] is KeyError
        second.refresh_from_db()
        assert second.status == "active"
        assert "Synced 1 subscriptions." in out

    @mock.patch("apps.billing.gateway.is_configured", return_value=False)
    @mock.patch("apps.billing.gateway.retrieve_subscription")
    def test_sync_command_without_keys(self, retrieve: mock.Mock, _cfg: mock.Mock) -> None:
        self.make_row(1)
        out = self.run_command()
        retrieve.assert_not_called()
        assert "Stripe is not configured." in out

    def replaced(self, paid: bool, days: int = 30, name: str = "sub_old") -> SubscriptionAccess:
        """An earlier subscription of the user whose current one is sub_1."""
        row = Subscription.objects.filter(stripe_subscription_id="sub_1").first()
        return SubscriptionAccess.objects.create(
            user=(row or self.make_row(1, status="active")).user,
            stripe_subscription_id=name,
            access_until=datetime.now(UTC).replace(microsecond=0) + timedelta(days=days),
            paid=paid,
        )

    def answers(self, access: SubscriptionAccess, status: str, invoice: str) -> Any:
        """Stripe's answers: the replaced subscription with its last invoice, and sub_1."""
        end = access.access_until
        lines = [
            {
                "period": {"end": int(end.timestamp())},
                "parent": {"subscription_item_details": {"proration": False}},
            }
        ]
        old = stripe_sub("sub_old", "cus_1", status, end)
        old["latest_invoice"] = {"status": invoice, "lines": {"data": lines}}
        current = stripe_sub("sub_1", "cus_1", "active", end - timedelta(days=5))
        return {"sub_old": old, "sub_1": current}.__getitem__

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.retrieve_subscription")
    def test_a_replaced_subscription_wrongly_stored_as_paid_is_corrected(
        self, retrieve: mock.Mock, _cfg: mock.Mock
    ) -> None:
        # As migration 0003 stored one that was cancelled with its renewal unpaid.
        access = self.replaced(paid=True)
        retrieve.side_effect = self.answers(access, "canceled", "void")
        out = self.run_command()
        access.refresh_from_db()
        assert not access.paid
        assert "Synced 2 subscriptions." in out

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.retrieve_subscription")
    def test_a_replaced_subscription_wrongly_stored_as_unpaid_is_corrected(
        self, retrieve: mock.Mock, _cfg: mock.Mock
    ) -> None:
        access = self.replaced(paid=False)
        retrieve.side_effect = self.answers(access, "canceled", "paid")
        self.run_command()
        access.refresh_from_db()
        assert access.paid

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.retrieve_subscription")
    def test_a_replaced_subscription_never_takes_the_users_row(
        self, retrieve: mock.Mock, _cfg: mock.Mock
    ) -> None:
        access = self.replaced(paid=True)
        retrieve.side_effect = self.answers(access, "active", "paid")
        self.run_command()
        row = Subscription.objects.get()
        row.user.refresh_from_db()
        assert row.stripe_subscription_id == "sub_1"
        assert row.user.subscribed_until == access.access_until - timedelta(days=5)

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.retrieve_subscription")
    def test_a_replaced_subscription_whose_time_is_over_is_not_asked_about(
        self, retrieve: mock.Mock, _cfg: mock.Mock
    ) -> None:
        self.replaced(paid=True, days=-1)
        end = datetime.now(UTC) + timedelta(days=30)
        retrieve.return_value = stripe_sub("sub_1", "cus_1", "active", end)
        self.run_command()
        retrieve.assert_called_once_with("sub_1")

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.retrieve_subscription")
    def test_a_webhook_that_wrote_meanwhile_is_not_undone(
        self, retrieve: mock.Mock, _cfg: mock.Mock
    ) -> None:
        row = self.make_row(1, status="active")
        end = datetime.now(UTC).replace(microsecond=0) + timedelta(days=30)

        def overtaken(sub_id: str) -> dict[str, Any]:
            sync_stripe_subscription(stripe_sub("sub_1", "cus_1", "active", end), row.user)
            return stripe_sub("sub_1", "cus_1", "past_due", end)

        retrieve.side_effect = overtaken
        self.run_command()
        assert SubscriptionAccess.objects.get().paid
        assert Subscription.objects.get().status == "active"
