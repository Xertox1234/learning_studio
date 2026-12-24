"""Tests for the Stripe webhook: signed, idempotent, driven by a fresh retrieve."""

import hashlib
import hmac
import json
import time
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest import mock

import stripe
from django.contrib.auth import get_user_model
from django.test import Client, TestCase, override_settings

from apps.billing import gateway
from apps.billing.models import StripeEvent, Subscription

User = get_user_model()

URL = "/api/v1/billing/webhook/"
SECRET = "whsec_test"


def signed_post(client: Client, payload: dict[str, Any] | str, secret: str = SECRET) -> Any:
    body = payload if isinstance(payload, str) else json.dumps(payload)
    ts = int(time.time())
    sig = hmac.new(secret.encode(), f"{ts}.{body}".encode(), hashlib.sha256).hexdigest()
    return client.post(
        URL,
        data=body,
        content_type="application/json",
        HTTP_STRIPE_SIGNATURE=f"t={ts},v1={sig}",
    )


def event(event_id: str, event_type: str, obj: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": event_id,
        "object": "event",
        "type": event_type,
        "data": {"object": obj},
    }


def stripe_sub(
    user_id: int | None, status: str = "active", period_end: int | None = None
) -> dict[str, Any]:
    if period_end is None:
        period_end = int((datetime.now(UTC) + timedelta(days=30)).timestamp())
    return {
        "id": "sub_123",
        "customer": "cus_123",
        "status": status,
        "cancel_at_period_end": False,
        "cancel_at": None,
        "metadata": {"user_id": str(user_id)} if user_id is not None else {},
        "items": {"data": [{"price": {"id": "price_1"}, "current_period_end": period_end}]},
    }


@override_settings(STRIPE_SECRET_KEY="sk_test_x", STRIPE_WEBHOOK_SECRET=SECRET)
class WebhookTests(TestCase):
    def setUp(self) -> None:
        self.user = User.objects.create_user(
            username="payer", email="payer@example.com", password="pw-12345-xyz"
        )
        self.client = Client()
        patcher = mock.patch("apps.billing.gateway.retrieve_subscription")
        self.retrieve = patcher.start()
        self.addCleanup(patcher.stop)
        self.retrieve.return_value = stripe_sub(self.user.pk)

    def test_bad_signature_400(self) -> None:
        resp = signed_post(
            self.client,
            event("evt_1", "customer.subscription.updated", {"id": "sub_123"}),
            secret="whsec_wrong",
        )
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(StripeEvent.objects.count(), 0)

    def test_garbage_payload_400(self) -> None:
        # Correctly signed, so verification passes and JSON parsing fails.
        with mock.patch(
            "apps.billing.views.gateway.construct_event",
            wraps=gateway.construct_event,
        ) as construct:
            resp = signed_post(self.client, "not json")
        self.assertEqual(resp.status_code, 400)
        payload, header = construct.call_args.args
        self.assertTrue(stripe.WebhookSignature.verify_header("not json", header, SECRET))
        with self.assertRaises(ValueError):
            gateway.construct_event(payload, header)
        self.assertEqual(StripeEvent.objects.count(), 0)

    @override_settings(STRIPE_WEBHOOK_SECRET="")
    def test_no_webhook_secret_503(self) -> None:
        resp = signed_post(
            self.client,
            event("evt_1", "customer.subscription.updated", {"id": "sub_123"}),
        )
        self.assertEqual(resp.status_code, 503)

    def test_get_not_allowed(self) -> None:
        self.assertEqual(self.client.get(URL).status_code, 405)

    def test_duplicate_event_applied_once(self) -> None:
        ev = event("evt_dup", "customer.subscription.updated", {"id": "sub_123"})
        self.assertEqual(signed_post(self.client, ev).status_code, 200)
        self.assertEqual(signed_post(self.client, ev).status_code, 200)
        self.assertEqual(self.retrieve.call_count, 1)
        self.assertEqual(StripeEvent.objects.filter(event_id="evt_dup").count(), 1)

    def test_subscription_updated_sets_date(self) -> None:
        resp = signed_post(
            self.client,
            event("evt_1", "customer.subscription.updated", {"id": "sub_123"}),
        )
        self.assertEqual(resp.status_code, 200)
        self.retrieve.assert_called_once_with("sub_123")
        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.subscribed_until)
        self.assertEqual(Subscription.objects.get(user=self.user).status, "active")

    def test_checkout_completed_uses_session_subscription(self) -> None:
        resp = signed_post(
            self.client,
            event(
                "evt_2",
                "checkout.session.completed",
                {"id": "cs_1", "subscription": "sub_123"},
            ),
        )
        self.assertEqual(resp.status_code, 200)
        self.retrieve.assert_called_once_with("sub_123")
        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.subscribed_until)

    def test_checkout_completed_without_subscription_200(self) -> None:
        resp = signed_post(
            self.client,
            event(
                "evt_2b",
                "checkout.session.completed",
                {"id": "cs_1", "subscription": None},
            ),
        )
        self.assertEqual(resp.status_code, 200)
        self.retrieve.assert_not_called()

    def test_invoice_paid_reads_parent_subscription_details(self) -> None:
        invoice = {
            "id": "in_1",
            "parent": {"subscription_details": {"subscription": "sub_123"}},
        }
        resp = signed_post(self.client, event("evt_3", "invoice.paid", invoice))
        self.assertEqual(resp.status_code, 200)
        self.retrieve.assert_called_once_with("sub_123")
        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.subscribed_until)

    def test_invoice_paid_falls_back_to_top_level_subscription(self) -> None:
        invoice = {"id": "in_2", "parent": None, "subscription": "sub_123"}
        resp = signed_post(self.client, event("evt_3b", "invoice.paid", invoice))
        self.assertEqual(resp.status_code, 200)
        self.retrieve.assert_called_once_with("sub_123")

    def test_deleted_or_inactive_user_not_synced(self) -> None:
        Subscription.objects.create(user=self.user, stripe_customer_id="cus_123")
        for n, (field, value) in enumerate([("is_deleted", True), ("is_active", False)]):
            with self.subTest(field):
                User.objects.all_with_deleted().filter(pk=self.user.pk).update(
                    **{"is_deleted": False, "is_active": True, field: value}
                )
                with self.assertLogs("apps.billing", level="INFO"):
                    resp = signed_post(
                        self.client,
                        event(
                            f"evt_d{n}",
                            "customer.subscription.updated",
                            {"id": "sub_123"},
                        ),
                    )
                self.assertEqual(resp.status_code, 200)
                row = Subscription.objects.get(stripe_customer_id="cus_123")
                self.assertEqual(row.status, "")
                self.assertIsNone(
                    User.objects.all_with_deleted().get(pk=self.user.pk).subscribed_until
                )

    def test_missing_subscription_at_stripe_logged_and_200(self) -> None:
        self.retrieve.side_effect = stripe.InvalidRequestError(
            "No such subscription", "id", code="resource_missing"
        )
        with self.assertLogs("apps.billing", level="WARNING"):
            resp = signed_post(
                self.client,
                event("evt_m", "customer.subscription.updated", {"id": "sub_gone"}),
            )
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(StripeEvent.objects.filter(event_id="evt_m").exists())

    def test_other_stripe_error_500(self) -> None:
        self.retrieve.side_effect = stripe.InvalidRequestError(
            "Bad request", "id", code="parameter_invalid"
        )
        client = Client(raise_request_exception=False)
        resp = signed_post(
            client, event("evt_e", "customer.subscription.updated", {"id": "sub_123"})
        )
        self.assertEqual(resp.status_code, 500)
        self.assertFalse(StripeEvent.objects.filter(event_id="evt_e").exists())

    def test_subscription_deleted_keeps_date(self) -> None:
        signed_post(
            self.client,
            event("evt_a", "customer.subscription.updated", {"id": "sub_123"}),
        )
        self.user.refresh_from_db()
        before = self.user.subscribed_until
        self.retrieve.return_value = stripe_sub(self.user.pk, status="canceled")
        resp = signed_post(
            self.client,
            event("evt_b", "customer.subscription.deleted", {"id": "sub_123"}),
        )
        self.assertEqual(resp.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.subscribed_until, before)
        self.assertEqual(Subscription.objects.get(user=self.user).status, "canceled")

    def test_out_of_order_events_end_in_stripe_state(self) -> None:
        self.retrieve.return_value = stripe_sub(self.user.pk, status="canceled")
        first = signed_post(
            self.client,
            event("evt_new", "customer.subscription.deleted", {"id": "sub_123"}),
        )
        second = signed_post(
            self.client,
            event(
                "evt_old",
                "customer.subscription.updated",
                {"id": "sub_123", "status": "active"},
            ),
        )
        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(Subscription.objects.get(user=self.user).status, "canceled")

    def test_late_event_for_old_subscription_keeps_live_row(self) -> None:
        self.retrieve.return_value = {**stripe_sub(self.user.pk), "id": "sub_new"}
        signed_post(
            self.client,
            event("evt_n", "customer.subscription.updated", {"id": "sub_new"}),
        )
        self.retrieve.return_value = {
            **stripe_sub(self.user.pk, status="canceled"),
            "id": "sub_old",
        }
        resp = signed_post(
            self.client,
            event("evt_o", "customer.subscription.deleted", {"id": "sub_old"}),
        )
        self.assertEqual(resp.status_code, 200)
        row = Subscription.objects.get(user=self.user)
        self.assertEqual(row.stripe_subscription_id, "sub_new")
        self.assertEqual(row.status, "active")

    def test_unknown_customer_is_refused_until_a_retry_finds_the_user(self) -> None:
        self.retrieve.return_value = stripe_sub(None)
        ev = event("evt_u", "customer.subscription.updated", {"id": "sub_123"})
        with self.assertLogs("apps.billing", level="ERROR"):
            resp = signed_post(self.client, ev)
        self.assertEqual(resp.status_code, 404)
        self.assertEqual(Subscription.objects.count(), 0)
        self.assertFalse(StripeEvent.objects.filter(event_id="evt_u").exists())

        # Stripe sends the same event again, after someone linked the customer.
        self.retrieve.return_value = stripe_sub(self.user.pk)
        self.assertEqual(signed_post(self.client, ev).status_code, 200)
        self.assertEqual(Subscription.objects.get(user=self.user).status, "active")
        self.assertTrue(StripeEvent.objects.filter(event_id="evt_u").exists())

    def test_ended_subscription_of_a_deleted_account_is_not_retried(self) -> None:
        # Deleting an account cancels at Stripe and drops our row, so the event
        # that follows never finds a user.
        self.user.soft_delete()
        self.retrieve.return_value = stripe_sub(self.user.pk, status="canceled")
        resp = signed_post(
            self.client, event("evt_g", "customer.subscription.deleted", {"id": "sub_123"})
        )
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(StripeEvent.objects.filter(event_id="evt_g").exists())
        self.assertEqual(Subscription.objects.count(), 0)

    def test_unhandled_event_200(self) -> None:
        resp = signed_post(self.client, event("evt_x", "customer.created", {"id": "cus_1"}))
        self.assertEqual(resp.status_code, 200)
        self.retrieve.assert_not_called()

    def test_failure_rolls_back_event_so_stripe_retries(self) -> None:
        self.retrieve.side_effect = RuntimeError("stripe down")
        client = Client(raise_request_exception=False)
        resp = signed_post(
            client, event("evt_f", "customer.subscription.updated", {"id": "sub_123"})
        )
        self.assertEqual(resp.status_code, 500)
        self.assertFalse(StripeEvent.objects.filter(event_id="evt_f").exists())

    def test_failure_while_writing_rolls_back_event(self) -> None:
        client = Client(raise_request_exception=False)
        with mock.patch(
            "apps.billing.views.sync_stripe_subscription", side_effect=RuntimeError("db")
        ):
            resp = signed_post(
                client, event("evt_w", "customer.subscription.updated", {"id": "sub_123"})
            )
        self.assertEqual(resp.status_code, 500)
        self.assertFalse(StripeEvent.objects.filter(event_id="evt_w").exists())

    def test_csrf_exempt(self) -> None:
        client = Client(enforce_csrf_checks=True)
        resp = signed_post(
            client, event("evt_c", "customer.subscription.updated", {"id": "sub_123"})
        )
        self.assertEqual(resp.status_code, 200)
