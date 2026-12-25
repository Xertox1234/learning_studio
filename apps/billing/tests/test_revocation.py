"""Refunds and disputes take AI access away; nothing else shortens it."""

from datetime import UTC, datetime, timedelta
from typing import Any
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.billing.models import PaidPeriod, StripeEvent, Subscription, SubscriptionAccess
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


def renewal_invoice(status: str, end: datetime) -> dict[str, Any]:
    return {**invoice(line(end)), "status": status}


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
            "customer": "cus_1",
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

    # Case 1: an older, cancelled subscription still has paid time.

    def two_subscriptions(self) -> datetime:
        """sub_123 is cancelled with paid time left; sub_new, active, runs longer."""
        self.subscribe()
        self.sub["status"] = "canceled"
        self.send("customer.subscription.deleted", "sub_123")
        end = self.end + timedelta(days=20)
        newer = {**stripe_sub(self.user.pk, period_end=ts(end)), "id": "sub_new"}
        self.retrieve.side_effect = {"sub_123": self.sub, "sub_new": newer}.__getitem__
        self.send("customer.subscription.created", "sub_new")
        self.user.refresh_from_db()
        assert self.user.subscribed_until == end
        return end

    def test_refunding_the_newer_subscription_keeps_the_older_paid_time(self) -> None:
        end = self.two_subscriptions()
        self.invoice.return_value = invoice(line(end), sub_id="sub_new")
        self.refund()
        assert self.has_access()
        assert self.user.subscribed_until == self.end

    def test_refunding_both_subscriptions_ends_access(self) -> None:
        end = self.two_subscriptions()
        self.refund()
        assert self.has_access()
        assert self.user.subscribed_until == end
        self.invoice.return_value = invoice(line(end), sub_id="sub_new")
        self.refund()
        assert not self.has_access()

    # Case 2: several payments settled one invoice.

    def split_payment(self) -> dict[str, dict[str, Any]]:
        """ch_1 and ch_2 paid the invoice together. Returns the charges, by id."""
        self.subscribe()
        charges: dict[str, dict[str, Any]] = {
            name: {"id": name, "payment_intent": name.replace("ch", "pi"), "refunded": False}
            for name in ("ch_1", "ch_2")
        }
        self.charge_disputes: dict[str, list[dict[str, Any]]] = {"ch_1": [], "ch_2": []}

        def paid_invoice(payment_intent: str) -> dict[str, Any]:
            others = [c["id"] for c in charges.values() if c["payment_intent"] != payment_intent]
            return {**invoice(line(self.end)), "other_charges": others}

        self.patch("retrieve_charge", None).side_effect = charges.__getitem__
        self.disputes.side_effect = self.charge_disputes.__getitem__
        self.invoice.side_effect = paid_invoice
        return charges

    def test_refunding_one_of_two_payments_keeps_the_period(self) -> None:
        charges = self.split_payment()
        charges["ch_1"]["refunded"] = True
        self.send("charge.refunded", "ch_1")
        assert self.has_access()
        charges["ch_2"]["refunded"] = True
        self.send("charge.refunded", "ch_2")
        assert not self.has_access()

    def test_losing_a_dispute_on_one_of_two_payments_keeps_the_period(self) -> None:
        charges = self.split_payment()
        self.charge_disputes["ch_1"] = [{"id": "dp_1", "status": "lost"}]
        self.send("charge.dispute.funds_withdrawn", "ch_1")
        assert self.has_access()
        # The rest of the money goes back in another way.
        charges["ch_2"]["refunded"] = True
        self.send("charge.refunded", "ch_2")
        assert not self.has_access()

    def test_winning_one_of_two_lost_payments_gives_the_period_back(self) -> None:
        self.split_payment()
        for name in ("ch_1", "ch_2"):
            self.charge_disputes[name] = [{"id": f"dp_{name}", "status": "lost"}]
            self.send("charge.dispute.funds_withdrawn", name)
        assert not self.has_access()
        # Half of the invoice is paid again, as after refunding the other half.
        self.charge_disputes["ch_1"][0]["status"] = "won"
        self.send("charge.dispute.funds_reinstated", "ch_1")
        assert self.has_access()

    def test_won_dispute_with_no_money_left_stays_revoked(self) -> None:
        charges = self.split_payment()
        for name in ("ch_1", "ch_2"):
            charges[name]["refunded"] = True
            self.send("charge.refunded", name)
        self.charge_disputes["ch_1"] = [{"id": "dp_1", "status": "won"}]
        self.send("charge.dispute.funds_reinstated", "ch_1")
        assert not self.has_access()

    def test_money_paid_outside_stripe_keeps_the_period(self) -> None:
        self.subscribe()
        self.invoice.return_value = {**invoice(line(self.end)), "other_charges": [None]}
        self.refund()
        assert self.has_access()

    # Case 3: a renewal that was never paid, of a subscription cancelled since.

    def refund_a_year_after(self, *monthly: dict[str, Any]) -> None:
        """Sync a refundable year, then each state of a monthly subscription."""
        year = self.end + timedelta(days=300)
        sync_stripe_subscription(stripe_sub(self.user.pk, period_end=ts(year)), self.user)
        for state in monthly:
            sync_stripe_subscription(
                {**stripe_sub(self.user.pk, period_end=ts(self.end)), "id": "sub_new", **state},
                self.user,
            )
        self.sub["status"] = "canceled"
        self.invoice.return_value = invoice(line(year))
        self.refund()

    def test_refund_does_not_keep_an_unpaid_renewal_cancelled_since(self) -> None:
        self.refund_a_year_after(
            {"status": "active"}, {"status": "past_due"}, {"status": "canceled"}
        )
        assert not self.has_access()

    def test_refund_does_not_keep_a_renewal_cancelled_before_it_was_charged(self) -> None:
        # Stripe charges a renewal about an hour after it moves the period on.
        self.refund_a_year_after(
            {"status": "active", "latest_invoice": renewal_invoice("draft", self.end)},
            {"status": "canceled", "latest_invoice": renewal_invoice("draft", self.end)},
        )
        assert not self.has_access()

    def test_an_unpaid_renewal_stays_unpaid_when_only_its_invoice_id_is_known(self) -> None:
        # As when the page that confirms the checkout is loaded again.
        self.refund_a_year_after(
            {"status": "active", "latest_invoice": renewal_invoice("draft", self.end)},
            {"status": "active", "latest_invoice": "in_1"},
            {"status": "canceled"},
        )
        assert not self.has_access()

    def test_refund_keeps_a_renewal_paid_before_the_cancellation(self) -> None:
        self.refund_a_year_after(
            {"status": "active", "latest_invoice": renewal_invoice("draft", self.end)},
            {"status": "canceled", "latest_invoice": renewal_invoice("paid", self.end)},
        )
        assert self.has_access()
        assert self.user.subscribed_until == self.end

    def test_refund_keeps_a_renewal_paid_late(self) -> None:
        self.refund_a_year_after(
            {"status": "active"},
            {"status": "past_due"},
            {"status": "active"},
            {"status": "canceled"},
        )
        assert self.has_access()
        assert self.user.subscribed_until == self.end

    # A charge that Stripe made without a payment intent.

    def test_refund_of_a_charge_without_a_payment_intent_ends_access(self) -> None:
        self.subscribe()
        self.charge["payment_intent"] = None
        find = self.patch("invoice_for_charge", invoice(line(self.end)))
        self.refund()
        find.assert_called_once_with("ch_1", "cus_1")
        self.invoice.assert_not_called()
        assert not self.has_access()

    def test_refund_of_a_charge_with_no_intent_and_no_customer_changes_nothing(self) -> None:
        self.subscribe()
        self.charge.update(payment_intent=None, customer=None)
        find = self.patch("invoice_for_charge", invoice(line(self.end)))
        self.refund()
        find.assert_not_called()
        assert self.has_access()

    # Two webhooks about one subscription at once.

    def renew_while_another_webhook_writes(self, other_paid: bool) -> Any:
        """This event read a draft renewal invoice; the other one's write came first."""
        sync_stripe_subscription(self.sub, self.user)
        renewed = self.end + timedelta(days=30)

        def answer(status: str) -> dict[str, Any]:
            return {
                **stripe_sub(self.user.pk, period_end=ts(renewed)),
                "latest_invoice": renewal_invoice(status, renewed),
            }

        def overtaken(sub_id: str) -> dict[str, Any]:
            sync_stripe_subscription(answer("paid" if other_paid else "draft"), self.user)
            return answer("draft")

        self.retrieve.side_effect = overtaken
        response = self.post("customer.subscription.updated", "sub_123")
        self.retrieve.side_effect = None
        self.retrieve.return_value = answer("paid")
        return response

    def test_an_older_answer_does_not_mark_a_paid_renewal_unpaid(self) -> None:
        assert self.renew_while_another_webhook_writes(other_paid=True).status_code == 503
        assert SubscriptionAccess.objects.get().paid
        assert not StripeEvent.objects.exists()
        # Stripe sends it again, and it reads the state afresh.
        assert self.post("customer.subscription.updated", "sub_123").status_code == 200
        assert SubscriptionAccess.objects.get().paid

    def test_two_webhooks_with_the_same_answer_both_succeed(self) -> None:
        # Stripe sends several events for one renewal or checkout.
        assert self.renew_while_another_webhook_writes(other_paid=False).status_code == 200
        assert not SubscriptionAccess.objects.get().paid
