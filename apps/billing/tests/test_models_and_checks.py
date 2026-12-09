"""Models, the key-pair system check and the unconfigured gateway."""

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings

from apps.billing import gateway
from apps.billing.checks import check_stripe_keys
from apps.billing.models import StripeEvent, Subscription

User = get_user_model()


class ModelTests(TestCase):
    def test_one_subscription_per_user(self) -> None:
        user = User.objects.create_user(
            username="a", email="a@example.com", password="x"
        )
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
