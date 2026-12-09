"""Tests for the daily `sync_subscriptions` command."""

from datetime import UTC, datetime, timedelta
from io import StringIO
from typing import Any
from unittest import mock

import stripe
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase

from apps.billing.models import Subscription

User = get_user_model()


def stripe_sub(
    sub_id: str, customer: str, status: str, end: datetime
) -> dict[str, Any]:
    return {
        "id": sub_id,
        "customer": customer,
        "status": status,
        "cancel_at_period_end": False,
        "cancel_at": None,
        "items": {
            "data": [
                {"price": {"id": "price_1"}, "current_period_end": int(end.timestamp())}
            ]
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
    def test_sync_command_updates_row(
        self, retrieve: mock.Mock, _cfg: mock.Mock
    ) -> None:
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
    def test_sync_command_continues_after_error(
        self, retrieve: mock.Mock, _cfg: mock.Mock
    ) -> None:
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
    def test_sync_command_without_keys(
        self, retrieve: mock.Mock, _cfg: mock.Mock
    ) -> None:
        self.make_row(1)
        out = self.run_command()
        retrieve.assert_not_called()
        assert "Stripe is not configured." in out
