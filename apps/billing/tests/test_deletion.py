"""Account deletion cancels the Stripe subscription first."""

from unittest import mock

import stripe
from django.contrib.auth import get_user_model
from django.core.exceptions import ImproperlyConfigured
from django.test import TestCase

from apps.billing.models import Subscription

User = get_user_model()


class DeletionTests(TestCase):
    def setUp(self) -> None:
        self.user = User.objects.create_user(
            username="gone", email="gone@example.com", password="pw-12345-xyz"
        )

    def make_row(
        self, status: str = "active", sub_id: str | None = "sub_9"
    ) -> Subscription:
        return Subscription.objects.create(
            user=self.user,
            stripe_customer_id="cus_9",
            stripe_subscription_id=sub_id,
            status=status,
        )

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.cancel_subscription_now")
    def test_soft_delete_cancels_and_removes_row(
        self, cancel: mock.Mock, _cfg: mock.Mock
    ) -> None:
        self.make_row()
        self.user.soft_delete()
        cancel.assert_called_once_with("sub_9")
        assert not Subscription.objects.filter(stripe_customer_id="cus_9").exists()
        self.user.refresh_from_db()
        assert self.user.is_deleted
        assert self.user.email.endswith("@deleted.local")

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.cancel_subscription_now")
    def test_soft_delete_without_subscription_skips_stripe(
        self, cancel: mock.Mock, _cfg: mock.Mock
    ) -> None:
        self.user.soft_delete()
        self.make_row(sub_id=None)
        user2 = User.objects.create_user(
            username="gone2", email="g2@example.com", password="pw-12345-xyz"
        )
        Subscription.objects.create(user=user2, stripe_customer_id="cus_10")
        user2.soft_delete()
        cancel.assert_not_called()
        assert not Subscription.objects.filter(user=user2).exists()

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.cancel_subscription_now")
    def test_soft_delete_stripe_error_keeps_account(
        self, cancel: mock.Mock, _cfg: mock.Mock
    ) -> None:
        self.make_row()
        cancel.side_effect = stripe.APIConnectionError("boom")
        with self.assertLogs("apps.billing", level="ERROR"):
            with self.assertRaises(stripe.StripeError):
                self.user.soft_delete()
        self.user.refresh_from_db()
        assert not self.user.is_deleted
        assert Subscription.objects.filter(stripe_customer_id="cus_9").exists()

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.cancel_subscription_now")
    def test_soft_delete_already_canceled_skips_stripe(
        self, cancel: mock.Mock, _cfg: mock.Mock
    ) -> None:
        for status in ("canceled", "incomplete_expired"):
            Subscription.objects.all().delete()
            self.make_row(status=status)
            user = User.objects.get(pk=self.user.pk)
            user.soft_delete()
            self.user.is_deleted = False
            User.objects.all_with_deleted().filter(pk=self.user.pk).update(
                is_deleted=False
            )
        cancel.assert_not_called()
        assert not Subscription.objects.exists()

    @mock.patch("apps.billing.gateway.is_configured", return_value=False)
    def test_soft_delete_unconfigured_with_live_subscription_refuses(
        self, _cfg: mock.Mock
    ) -> None:
        self.make_row()
        with self.assertRaises(ImproperlyConfigured):
            self.user.soft_delete()
        self.user.refresh_from_db()
        assert not self.user.is_deleted
        assert Subscription.objects.exists()
