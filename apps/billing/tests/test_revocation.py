"""Refunds and disputes take AI access away; nothing else shortens it."""

from datetime import UTC, datetime, timedelta
from typing import Any
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.billing.models import PaidPeriod, StripeEvent, Subscription
from apps.billing.sync import sync_stripe_subscription
from apps.users.access import can_use_ai

from .test_webhook import SECRET, event, signed_post, stripe_sub

User = get_user_model()

G = "apps.billing.gateway"


def ts(moment: datetime) -> int:
    return int(moment.timestamp())


def line(end: datetime, proration: bool = False) -> dict[str, Any]:
    return {
        "period": {"start": ts(end - timedelta(days=30)), "end": ts(end)},
        "parent": {
            "type": "subscription_item_details",
            "subscription_item_details": {"proration": proration},
        },
    }


def invoice(*lines: dict[str, Any], sub_id: str = "sub_123") -> dict[str, Any]:
    return {
        "id": "in_1",
        "parent": {"subscription_details": {"subscription": sub_id}},
        "lines": {"data": list(lines)},
    }


@override_settings(STRIPE_SECRET_KEY="sk_test_x", STRIPE_WEBHOOK_SECRET=SECRET)
class RevocationTests(TestCase):
    def setUp(self) -> None:
        self.user = User.objects.create_user(
            username="payer", email="payer@example.com", password="pw-12345-xyz"
        )
        # Past the free trial, so only the subscription gives access.
        User.objects.filter(pk=self.user.pk).update(date_joined=timezone.now() - timedelta(days=9))
        self.end = datetime.now(UTC).replace(microsecond=0) + timedelta(days=30)
        self.sub = stripe_sub(self.user.pk, period_end=ts(self.end))
        self.charge: dict[str, Any] = {
            "id": "ch_1",
            "payment_intent": "pi_1",
            "refunded": True,
        }
        self.dispute: dict[str, Any] = {"id": "dp_1", "status": "needs_response"}
        self.retrieve = self.patch("retrieve_subscription", self.sub)
        self.patch("retrieve_charge", self.charge)
        self.disputes = self.patch("list_disputes", [])
        self.invoice = self.patch("invoice_for_payment", invoice(line(self.end)))
        self.sent = 0

    def patch(self, name: str, value: Any) -> mock.Mock:
        patcher = mock.patch(f"{G}.{name}", return_value=value)
        self.addCleanup(patcher.stop)
        patched: mock.Mock = patcher.start()
        return patched

    def subscribe(self) -> None:
        sync_stripe_subscription(self.sub, self.user)
        assert self.has_access()

    def has_access(self) -> bool:
        self.user.refresh_from_db()
        return can_use_ai(self.user)

    def grant(self, until: datetime) -> None:
        User.objects.filter(pk=self.user.pk).update(subscribed_until=until)

    def send(self, event_type: str, obj_id: str = "ch_1") -> None:
        self.sent += 1
        assert self.post(event_type, obj_id).status_code == 200

    def post(self, event_type: str, obj_id: str = "ch_1") -> Any:
        # A dispute names its charge; the other objects are looked up by id.
        obj = {"id": obj_id, "charge": obj_id}
        return signed_post(self.client, event(f"evt_{self.sent}", event_type, obj))

    def refund(self) -> None:
        self.send("charge.refunded")

    def withdraw(self) -> None:
        self.disputes.return_value = [self.dispute]
        self.send("charge.dispute.funds_withdrawn")

    def reinstate(self) -> None:
        self.dispute["status"] = "won"
        self.disputes.return_value = [self.dispute]
        self.send("charge.dispute.funds_reinstated")

    def test_full_refund_ends_access_now(self) -> None:
        self.subscribe()
        self.refund()
        assert not self.has_access()
        # A date, not None: the trial emails go to accounts that never had one.
        assert self.user.subscribed_until is not None

    def test_refund_after_cancellation_ends_access(self) -> None:
        self.subscribe()
        self.sub["status"] = "canceled"
        self.refund()
        assert not self.has_access()

    def test_no_later_sync_gives_the_refunded_period_back(self) -> None:
        self.subscribe()
        self.refund()
        self.send("customer.subscription.updated", "sub_123")
        assert not self.has_access()
        api = APIClient()
        api.force_authenticate(self.user)
        session = {"client_reference_id": str(self.user.pk), "subscription": self.sub}
        with mock.patch(f"{G}.retrieve_checkout_session", return_value=session):
            response = api.post(
                reverse("api:billing-checkout-confirm"), {"session_id": "cs_1"}, format="json"
            )
        assert response.json() == {"status": "active", "can_use_ai": False}
        assert not self.has_access()

    def test_refund_that_arrives_before_the_payment_event(self) -> None:
        self.refund()
        assert not self.has_access()
        self.send("customer.subscription.created", "sub_123")
        assert not self.has_access()

    def test_paid_renewal_after_a_refund_gives_access(self) -> None:
        self.subscribe()
        self.refund()
        renewed = self.end + timedelta(days=30)
        self.retrieve.return_value = stripe_sub(self.user.pk, period_end=ts(renewed))
        self.send("customer.subscription.updated", "sub_123")
        assert self.has_access()
        assert self.user.subscribed_until == renewed

    def test_new_shorter_subscription_after_a_refund_gives_access(self) -> None:
        self.subscribe()
        self.refund()
        end = self.end - timedelta(days=10)
        self.retrieve.return_value = {
            **stripe_sub(self.user.pk, period_end=ts(end)),
            "id": "sub_new",
        }
        self.send("customer.subscription.created", "sub_new")
        assert self.has_access()
        assert self.user.subscribed_until == end

    def test_refund_of_an_old_invoice_keeps_the_current_period(self) -> None:
        self.subscribe()
        self.invoice.return_value = invoice(line(self.end - timedelta(days=30)))
        self.refund()
        assert self.has_access()
        assert self.user.subscribed_until == self.end

    def test_refunding_a_long_period_keeps_another_paid_one(self) -> None:
        # Moved from a year to a month: the date still holds the year's end.
        self.subscribe()
        year = self.end + timedelta(days=300)
        self.grant(year)
        self.invoice.return_value = invoice(line(year))
        self.refund()
        assert self.has_access()
        assert self.user.subscribed_until == self.end

    def test_refund_keeps_the_paid_time_of_another_cancelled_subscription(self) -> None:
        sync_stripe_subscription(self.sub, self.user)
        end = self.end - timedelta(days=10)
        monthly = {**stripe_sub(self.user.pk, period_end=ts(end)), "id": "sub_new"}
        sync_stripe_subscription(monthly, self.user)
        sync_stripe_subscription({**monthly, "status": "canceled"}, self.user)
        self.sub["status"] = "canceled"
        # The refund is for the first subscription, sub_123.
        self.refund()
        assert self.has_access()
        assert self.user.subscribed_until == end

    def test_refund_does_not_keep_an_unpaid_renewal(self) -> None:
        sync_stripe_subscription(self.sub, self.user)
        end = self.end - timedelta(days=10)
        monthly = {**stripe_sub(self.user.pk, period_end=ts(end)), "id": "sub_new"}
        sync_stripe_subscription(monthly, self.user)
        sync_stripe_subscription({**monthly, "status": "past_due"}, self.user)
        self.sub["status"] = "canceled"
        self.refund()
        assert not self.has_access()

    def test_partial_refund_never_gives_a_revoked_period_back(self) -> None:
        self.subscribe()
        self.refund()
        self.charge["refunded"] = False
        self.refund()
        assert not self.has_access()

    def test_partial_refund_ignores_a_dispute_on_the_payment(self) -> None:
        self.subscribe()
        self.charge["refunded"] = False
        self.disputes.return_value = [{"id": "dp_1", "status": "prevented"}]
        self.refund()
        assert self.has_access()

    def test_staff_date_after_the_period_is_kept(self) -> None:
        self.subscribe()
        later = self.end + timedelta(days=100)
        self.grant(later)
        self.refund()
        assert self.has_access()
        assert self.user.subscribed_until == later

    def test_staff_date_set_after_the_refund_is_kept(self) -> None:
        self.subscribe()
        self.refund()
        granted = timezone.now() + timedelta(days=5)
        self.grant(granted)
        self.send("customer.subscription.updated", "sub_123")
        assert self.has_access()
        assert self.user.subscribed_until == granted

    def test_partial_refund_changes_nothing(self) -> None:
        self.subscribe()
        self.charge["refunded"] = False
        self.refund()
        assert self.has_access()
        assert not PaidPeriod.objects.filter(revoked=True).exists()

    def test_refund_of_a_proration_or_a_one_off_payment_changes_nothing(self) -> None:
        self.subscribe()
        for paid in (invoice(line(self.end, proration=True)), None):
            with self.subTest(paid=paid):
                self.invoice.return_value = paid
                self.refund()
                assert self.has_access()

    def test_lost_money_in_a_dispute_ends_access(self) -> None:
        self.subscribe()
        self.charge["refunded"] = False
        self.withdraw()
        assert not self.has_access()

    def test_won_dispute_gives_the_period_back(self) -> None:
        self.subscribe()
        self.charge["refunded"] = False
        self.withdraw()
        self.reinstate()
        assert self.has_access()
        # The first event, delivered late, must not take it away again.
        self.withdraw()
        assert self.has_access()

    def test_won_dispute_on_a_refunded_payment_stays_revoked(self) -> None:
        self.subscribe()
        self.reinstate()
        assert not self.has_access()

    def test_won_dispute_gives_the_period_back_after_the_subscription_ended(self) -> None:
        self.subscribe()
        self.charge["refunded"] = False
        self.withdraw()
        self.sub["status"] = "canceled"
        self.send("customer.subscription.deleted", "sub_123")
        assert not self.has_access()
        self.reinstate()
        assert self.has_access()
        assert self.user.subscribed_until == self.end

    def test_an_answer_older_than_another_webhooks_is_not_written(self) -> None:
        # While this event reads "refunded", another webhook writes the period.
        self.subscribe()

        def overtaken(sub_id: str) -> dict[str, Any]:
            PaidPeriod.objects.create(stripe_subscription_id=sub_id, period_end=self.end, version=1)
            return self.sub

        self.retrieve.side_effect = overtaken
        assert self.post("charge.refunded").status_code == 503
        assert not StripeEvent.objects.exists()
        assert self.has_access()
        # Stripe sends it again, and it reads the state afresh.
        self.retrieve.side_effect = None
        assert self.post("charge.refunded").status_code == 200
        assert not self.has_access()

    def test_inquiry_changes_nothing(self) -> None:
        self.subscribe()
        self.charge["refunded"] = False
        self.dispute["status"] = "warning_needs_response"
        self.withdraw()
        assert self.has_access()

    def test_refund_reaches_a_deleted_account(self) -> None:
        self.subscribe()
        with (
            mock.patch(f"{G}.is_configured", return_value=True),
            mock.patch(f"{G}.cancel_subscription_now"),
        ):
            self.user.soft_delete()
        self.sub["status"] = "canceled"
        self.refund()
        user = User.objects.all_with_deleted().get(pk=self.user.pk)
        user.restore()
        assert not self.has_access()

    def test_refund_reaches_a_deactivated_account(self) -> None:
        self.subscribe()
        User.objects.filter(pk=self.user.pk).update(is_active=False)
        self.refund()
        assert not self.has_access()
        assert StripeEvent.objects.count() == 1
        assert Subscription.objects.get(user=self.user).status == "active"
