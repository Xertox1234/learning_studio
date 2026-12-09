"""Account deletion cancels the Stripe subscription first."""

from unittest import mock

import stripe
from django.contrib.auth import get_user_model
from django.core.exceptions import ImproperlyConfigured
from django.db import transaction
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
        self.make_row(sub_id=None)
        self.user.soft_delete()
        cancel.assert_not_called()
        assert not Subscription.objects.filter(stripe_customer_id="cus_9").exists()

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
        for n, status in enumerate(("canceled", "incomplete_expired")):
            with self.subTest(status):
                user = User.objects.create_user(
                    username=f"dead{n}", email=f"dead{n}@example.com", password="x"
                )
                Subscription.objects.create(
                    user=user,
                    stripe_customer_id=f"cus_dead{n}",
                    stripe_subscription_id=f"sub_dead{n}",
                    status=status,
                )
                user.soft_delete()
                assert not Subscription.objects.filter(user=user).exists()
        cancel.assert_not_called()

    # --- a stale local status (I3)
    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.retrieve_subscription")
    @mock.patch("apps.billing.gateway.cancel_subscription_now")
    def test_cancel_refused_but_already_ended_at_stripe_carries_on(
        self, cancel: mock.Mock, retrieve: mock.Mock, _cfg: mock.Mock
    ) -> None:
        for status in ("canceled", "incomplete_expired"):
            with self.subTest(status):
                user = User.objects.create_user(
                    username=f"stale-{status}", email=f"{status}@example.com", password="x"
                )
                Subscription.objects.create(
                    user=user,
                    stripe_customer_id=f"cus_{status}",
                    stripe_subscription_id=f"sub_{status}",
                    status="active",
                )
                cancel.side_effect = stripe.InvalidRequestError(
                    "already canceled", "id"
                )
                retrieve.return_value = {"id": f"sub_{status}", "status": status}
                user.soft_delete()
                retrieve.assert_called_with(f"sub_{status}")
                assert not Subscription.objects.filter(user=user).exists()
                user.refresh_from_db()
                assert user.is_deleted

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.retrieve_subscription")
    @mock.patch("apps.billing.gateway.cancel_subscription_now")
    def test_cancel_refused_and_missing_at_stripe_carries_on(
        self, cancel: mock.Mock, retrieve: mock.Mock, _cfg: mock.Mock
    ) -> None:
        self.make_row()
        cancel.side_effect = stripe.InvalidRequestError(
            "No such subscription", "id", code="resource_missing"
        )
        retrieve.side_effect = stripe.InvalidRequestError(
            "No such subscription", "id", code="resource_missing"
        )
        self.user.soft_delete()
        assert not Subscription.objects.filter(stripe_customer_id="cus_9").exists()
        self.user.refresh_from_db()
        assert self.user.is_deleted

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.retrieve_subscription")
    @mock.patch("apps.billing.gateway.cancel_subscription_now")
    def test_cancel_refused_while_still_live_keeps_account(
        self, cancel: mock.Mock, retrieve: mock.Mock, _cfg: mock.Mock
    ) -> None:
        self.make_row()
        cancel.side_effect = stripe.InvalidRequestError("nope", "id")
        retrieve.return_value = {"id": "sub_9", "status": "active"}
        with self.assertLogs("apps.billing", level="ERROR"):
            with self.assertRaises(stripe.InvalidRequestError):
                self.user.soft_delete()
        self.user.refresh_from_db()
        assert not self.user.is_deleted
        assert Subscription.objects.filter(stripe_customer_id="cus_9").exists()

    # --- deletion by any other route (I2)
    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.cancel_subscription_now")
    def test_hard_delete_cancels_at_stripe(
        self, cancel: mock.Mock, _cfg: mock.Mock
    ) -> None:
        self.make_row()
        pk = self.user.pk
        self.user.hard_delete()
        cancel.assert_called_once_with("sub_9")
        assert not User.objects.all_with_deleted().filter(pk=pk).exists()
        assert not Subscription.objects.exists()

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.cancel_subscription_now")
    def test_queryset_delete_cancels_at_stripe(
        self, cancel: mock.Mock, _cfg: mock.Mock
    ) -> None:
        self.make_row()
        pk = self.user.pk
        User.objects.filter(pk=pk).delete()
        cancel.assert_called_once_with("sub_9")
        assert not User.objects.all_with_deleted().filter(pk=pk).exists()
        assert not Subscription.objects.exists()

    @mock.patch("apps.billing.gateway.is_configured", return_value=True)
    @mock.patch("apps.billing.gateway.cancel_subscription_now")
    def test_delete_stripe_error_aborts_delete(
        self, cancel: mock.Mock, _cfg: mock.Mock
    ) -> None:
        self.make_row()
        pk = self.user.pk
        cancel.side_effect = stripe.APIConnectionError("boom")
        for label, delete in (
            ("hard_delete", self.user.hard_delete),
            ("queryset", lambda: User.objects.filter(pk=pk).delete()),
        ):
            with self.subTest(label):
                with self.assertLogs("apps.billing", level="ERROR"):
                    with self.assertRaises(stripe.StripeError), transaction.atomic():
                        delete()
                assert User.objects.all_with_deleted().filter(pk=pk).exists()
                assert Subscription.objects.filter(stripe_customer_id="cus_9").exists()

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
