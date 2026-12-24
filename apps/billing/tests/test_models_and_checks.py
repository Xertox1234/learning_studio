"""Models, the key-pair system check and the unconfigured gateway."""

from unittest import mock

import stripe
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings

from apps.billing import gateway
from apps.billing.checks import check_frontend_base_url, check_stripe_keys
from apps.billing.models import StripeEvent, Subscription

User = get_user_model()


class ModelTests(TestCase):
    def test_one_subscription_per_user(self) -> None:
        user = User.objects.create_user(username="a", email="a@example.com", password="x")
        Subscription.objects.create(user=user, stripe_customer_id="cus_1")
        with self.assertRaises(IntegrityError), transaction.atomic():
            Subscription.objects.create(user=user, stripe_customer_id="cus_2")

    def test_event_id_unique(self) -> None:
        StripeEvent.objects.create(event_id="evt_1")
        with self.assertRaises(IntegrityError), transaction.atomic():
            StripeEvent.objects.create(event_id="evt_1")


class CheckTests(TestCase):
    @override_settings(STRIPE_SECRET_KEY="sk_test_x", STRIPE_WEBHOOK_SECRET="")
    def test_check_warns_when_only_secret_key_set(self) -> None:
        messages = check_stripe_keys(None)
        self.assertEqual([m.id for m in messages], ["billing.W001"])

    @override_settings(STRIPE_SECRET_KEY="", STRIPE_WEBHOOK_SECRET="whsec_x")
    def test_check_warns_when_only_webhook_secret_set(self) -> None:
        self.assertEqual([m.id for m in check_stripe_keys(None)], ["billing.W001"])

    @override_settings(STRIPE_SECRET_KEY="sk_test_x", STRIPE_WEBHOOK_SECRET="whsec_x")
    def test_check_quiet_with_both(self) -> None:
        self.assertEqual(check_stripe_keys(None), [])

    @override_settings(STRIPE_SECRET_KEY="", STRIPE_WEBHOOK_SECRET="")
    def test_check_quiet_with_neither(self) -> None:
        self.assertEqual(check_stripe_keys(None), [])


class FrontendUrlCheckTests(TestCase):
    @override_settings(
        STRIPE_SECRET_KEY="sk_live_x", DEBUG=False, FRONTEND_BASE_URL="http://localhost:3000"
    )
    def test_warns_for_localhost_in_production(self) -> None:
        self.assertEqual([m.id for m in check_frontend_base_url(None)], ["billing.W002"])

    @override_settings(
        STRIPE_SECRET_KEY="sk_live_x", DEBUG=False, FRONTEND_BASE_URL="http://127.0.0.1:3000"
    )
    def test_warns_for_loopback_address(self) -> None:
        self.assertEqual([m.id for m in check_frontend_base_url(None)], ["billing.W002"])

    @override_settings(
        STRIPE_SECRET_KEY="sk_live_x", DEBUG=False, FRONTEND_BASE_URL="https://app.example"
    )
    def test_quiet_for_real_host(self) -> None:
        self.assertEqual(check_frontend_base_url(None), [])

    @override_settings(
        STRIPE_SECRET_KEY="sk_test_x", DEBUG=True, FRONTEND_BASE_URL="http://localhost:3000"
    )
    def test_quiet_in_debug(self) -> None:
        self.assertEqual(check_frontend_base_url(None), [])

    @override_settings(STRIPE_SECRET_KEY="", DEBUG=False, FRONTEND_BASE_URL="http://localhost:3000")
    def test_quiet_without_stripe(self) -> None:
        self.assertEqual(check_frontend_base_url(None), [])


class GatewayTests(TestCase):
    @override_settings(STRIPE_SECRET_KEY="")
    def test_gateway_not_configured(self) -> None:
        self.assertFalse(gateway.is_configured())
        with self.assertRaises(gateway.NotConfigured):
            gateway.client()

    @override_settings(STRIPE_SECRET_KEY="sk_test_x")
    def test_gateway_configured(self) -> None:
        self.assertTrue(gateway.is_configured())
        self.assertIsNotNone(gateway.client())

    def test_expire_session_accepts_only_an_already_expired_one(self) -> None:
        refused = stripe.InvalidRequestError("not open", "session")
        with mock.patch("apps.billing.gateway.client") as client:
            sessions = client.return_value.v1.checkout.sessions
            sessions.expire.side_effect = refused
            sessions.retrieve.return_value.status = "expired"
            gateway.expire_checkout_session("cs_1")
            sessions.retrieve.return_value.status = "complete"
            with self.assertRaises(stripe.InvalidRequestError):
                gateway.expire_checkout_session("cs_1")

    def test_invoice_for_payment(self) -> None:
        found = stripe.InvoicePayment.construct_from(
            {"id": "inpay_1", "invoice": {"id": "in_1", "lines": {"data": []}}}, None
        )
        with mock.patch("apps.billing.gateway.client") as client:
            payments = client.return_value.v1.invoice_payments.list
            payments.return_value.data = [found]
            self.assertEqual(
                gateway.invoice_for_payment("pi_1"), {"id": "in_1", "lines": {"data": []}}
            )
            found.invoice.lines.has_more = True
            line = stripe.InvoiceLineItem.construct_from({"id": "il_11"}, None)
            pages = client.return_value.v1.invoices.line_items.list
            pages.return_value.auto_paging_iter.return_value = [line]
            invoice = gateway.invoice_for_payment("pi_1")
            assert invoice is not None
            self.assertEqual(invoice["lines"]["data"], [{"id": "il_11"}])
            payments.return_value.data = []
            self.assertIsNone(gateway.invoice_for_payment("pi_1"))
