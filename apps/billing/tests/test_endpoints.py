"""Tests for the plans, checkout, confirm, portal and status endpoints."""

from datetime import UTC, datetime, timedelta
from typing import Any
from unittest import mock

import stripe
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.billing.checkout import trial_end_for
from apps.billing.models import Subscription
from apps.billing.sync import sync_stripe_subscription
from apps.users.access import can_use_ai

User = get_user_model()

G = "apps.billing.gateway"
ENDPOINTS = [
    ("get", "api:billing-plans"),
    ("post", "api:billing-checkout"),
    ("post", "api:billing-checkout-confirm"),
    ("post", "api:billing-portal"),
    ("get", "api:billing-status"),
]
PRICE = {
    "id": "price_1",
    "unit_amount": 900,
    "currency": "gbp",
    "recurring": {"interval": "month", "interval_count": 1},
    "product": {"name": "Pro"},
}


def stripe_sub(status: str = "active", days: int = 30) -> dict[str, Any]:
    end = int((datetime.now(UTC) + timedelta(days=days)).timestamp())
    return {
        "id": "sub_1",
        "customer": "cus_1",
        "status": status,
        "items": {"data": [{"price": {"id": "price_1"}, "current_period_end": end}]},
    }


@override_settings(
    STRIPE_SECRET_KEY="sk_test_x",
    STRIPE_PRICE_IDS=["price_1"],
    FRONTEND_BASE_URL="https://app.example",
    STRIPE_AUTOMATIC_TAX=False,
)
class EndpointTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.user = User.objects.create_user(
            username="pay", email="pay@example.com", password="pw-12345-xyz"
        )
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        live = mock.patch(f"{G}.list_live_subscriptions", return_value=[])
        self.list_live = live.start()
        self.addCleanup(live.stop)
        expire = mock.patch(f"{G}.expire_open_checkout_sessions")
        self.expire_open = expire.start()
        self.addCleanup(expire.stop)

    def expire_trial(self, now: datetime | None = None) -> None:
        # Pass the test's pinned "now" when it patches the view's clock, so the
        # sign-up date and the clock the view reads agree.
        now = now or timezone.now()
        User.objects.filter(pk=self.user.pk).update(date_joined=now - timedelta(days=10))
        self.user.refresh_from_db()

    def checkout(self, price_id: str = "price_1") -> Any:
        return self.api.post(reverse("api:billing-checkout"), {"price_id": price_id}, format="json")

    # --- configuration and auth
    def test_all_endpoints_503_without_keys(self) -> None:
        for method, name in ENDPOINTS:
            with self.subTest(name), override_settings(STRIPE_SECRET_KEY=""):
                response = getattr(self.api, method)(reverse(name))
                assert response.status_code == 503
                assert response.json() == {"configured": False}

    def test_guest_gets_401_or_403(self) -> None:
        guest = APIClient()
        for method, name in ENDPOINTS:
            with self.subTest(name):
                response = getattr(guest, method)(reverse(name))
                assert response.status_code in (401, 403)

    # --- plans
    @mock.patch(f"{G}.list_prices", return_value=[PRICE])
    def test_plans_lists_configured_prices(self, lp: mock.Mock) -> None:
        response = self.api.get(reverse("api:billing-plans"))
        assert response.status_code == 200
        assert response.json() == {
            "configured": True,
            "plans": [
                {
                    "id": "price_1",
                    "product_name": "Pro",
                    "unit_amount": 900,
                    "currency": "gbp",
                    "interval": "month",
                    "interval_count": 1,
                }
            ],
        }
        lp.assert_called_once_with(["price_1"])

    @mock.patch(f"{G}.list_prices", return_value=[PRICE])
    def test_plans_cached(self, lp: mock.Mock) -> None:
        self.api.get(reverse("api:billing-plans"))
        self.api.get(reverse("api:billing-plans"))
        assert lp.call_count == 1

    @mock.patch(f"{G}.list_prices")
    def test_plans_empty_when_no_price_ids(self, lp: mock.Mock) -> None:
        with override_settings(STRIPE_PRICE_IDS=[]):
            response = self.api.get(reverse("api:billing-plans"))
        assert response.json() == {"configured": True, "plans": []}
        lp.assert_not_called()

    @mock.patch(f"{G}.list_prices", side_effect=stripe.APIConnectionError("down"))
    def test_plans_stripe_error_502(self, lp: mock.Mock) -> None:
        response = self.api.get(reverse("api:billing-plans"))
        assert response.status_code == 502
        assert response.json() == {"detail": "payment provider error"}

    # --- checkout
    @mock.patch(f"{G}.create_checkout_session")
    @mock.patch(f"{G}.create_customer", return_value="cus_1")
    def test_checkout_rejects_unknown_price_400(self, cc: mock.Mock, cs: mock.Mock) -> None:
        response = self.checkout("price_other")
        assert response.status_code == 400
        cc.assert_not_called()
        cs.assert_not_called()

    def _subscribe(self, status: str) -> None:
        Subscription.objects.create(
            user=self.user,
            stripe_customer_id="cus_1",
            stripe_subscription_id="sub_1",
            status=status,
            had_subscription=True,
        )

    @mock.patch(f"{G}.create_checkout_session")
    @mock.patch(f"{G}.create_customer")
    def test_checkout_409_when_active(self, cc: mock.Mock, cs: mock.Mock) -> None:
        self._subscribe("active")
        response = self.checkout()
        assert response.status_code == 409
        assert response.json() == {"detail": "already subscribed; use Manage billing"}
        cc.assert_not_called()
        cs.assert_not_called()

    @mock.patch(f"{G}.create_checkout_session")
    @mock.patch(f"{G}.create_customer")
    def test_checkout_409_when_trialing(self, cc: mock.Mock, cs: mock.Mock) -> None:
        self._subscribe("trialing")
        assert self.checkout().status_code == 409
        cs.assert_not_called()

    @mock.patch(f"{G}.create_checkout_session")
    @mock.patch(f"{G}.create_customer")
    def test_checkout_409_for_live_unpaid_states(self, cc: mock.Mock, cs: mock.Mock) -> None:
        for status in ("past_due", "unpaid", "paused", "incomplete"):
            with self.subTest(status):
                Subscription.objects.all().delete()
                self._subscribe(status)
                response = self.checkout()
                assert response.status_code == 409
                assert response.json() == {"detail": "already subscribed; use Manage billing"}
        cc.assert_not_called()
        cs.assert_not_called()

    @mock.patch(f"{G}.create_checkout_session", return_value={"url": "https://c/1"})
    @mock.patch(f"{G}.create_customer")
    def test_checkout_allowed_for_ended_subscriptions(self, cc: mock.Mock, cs: mock.Mock) -> None:
        for status in ("incomplete_expired", "canceled", ""):
            with self.subTest(status):
                Subscription.objects.all().delete()
                self._subscribe(status)
                assert self.checkout().status_code == 200
        cc.assert_not_called()

    @mock.patch(f"{G}.create_checkout_session", return_value={"url": "https://c/1"})
    @mock.patch(f"{G}.create_customer", return_value="cus_1")
    def test_checkout_creates_customer_once(self, cc: mock.Mock, cs: mock.Mock) -> None:
        assert self.checkout().json() == {"url": "https://c/1"}
        assert self.checkout().status_code == 200
        assert cc.call_count == 1
        row = Subscription.objects.get(user=self.user)
        assert row.stripe_customer_id == "cus_1"
        assert row.status == ""
        assert row.had_subscription is False

    @mock.patch(f"{G}.create_checkout_session")
    @mock.patch(f"{G}.create_customer")
    def test_checkout_409_when_stripe_has_a_live_subscription(
        self, cc: mock.Mock, cs: mock.Mock
    ) -> None:
        Subscription.objects.create(user=self.user, stripe_customer_id="cus_1", status="")
        self.list_live.return_value = [stripe_sub("active")]
        response = self.checkout()
        assert response.status_code == 409
        assert response.json() == {"detail": "already subscribed; use Manage billing"}
        self.list_live.assert_called_once_with("cus_1")
        cs.assert_not_called()
        self.expire_open.assert_not_called()
        row = Subscription.objects.get(user=self.user)
        assert row.status == "active"
        assert row.stripe_subscription_id == "sub_1"
        self.user.refresh_from_db()
        assert self.user.subscribed_until is not None

    @mock.patch(f"{G}.create_checkout_session")
    @mock.patch(f"{G}.create_customer")
    def test_checkout_409_syncs_live_unpaid_sub_over_canceled_row(
        self, cc: mock.Mock, cs: mock.Mock
    ) -> None:
        Subscription.objects.create(
            user=self.user,
            stripe_customer_id="cus_1",
            stripe_subscription_id="sub_old",
            status="canceled",
            had_subscription=True,
        )
        self.list_live.return_value = [stripe_sub("past_due")]
        assert self.checkout().status_code == 409
        cs.assert_not_called()
        row = Subscription.objects.get(user=self.user)
        assert row.stripe_subscription_id == "sub_1"
        assert row.status == "past_due"

    @mock.patch(f"{G}.create_customer", return_value="cus_1")
    def test_checkout_expires_open_sessions_before_creating(self, cc: mock.Mock) -> None:
        calls = mock.Mock()
        calls.attach_mock(self.expire_open, "expire")
        with mock.patch(f"{G}.create_checkout_session", return_value={"url": "https://c/1"}) as cs:
            calls.attach_mock(cs, "create")
            assert self.checkout().status_code == 200
        names = [c[0] for c in calls.mock_calls]
        assert names == ["expire", "create"]
        self.expire_open.assert_called_once_with("cus_1")

    @mock.patch(f"{G}.create_checkout_session", return_value={"url": "https://c/1"})
    @mock.patch(f"{G}.create_customer", return_value="cus_1")
    def test_checkout_idempotency_key_unique_per_attempt(
        self, cc: mock.Mock, cs: mock.Mock
    ) -> None:
        self.checkout()
        self.checkout()
        keys = [c.args[0] for c in cs.call_args_list]
        assert len(set(keys)) == 2
        assert all(k.startswith(f"checkout-{self.user.pk}-") for k in keys)

    @mock.patch(f"{G}.create_checkout_session", return_value={"url": "https://c/1"})
    @mock.patch(f"{G}.create_customer", return_value="cus_1")
    def test_checkout_params(self, cc: mock.Mock, cs: mock.Mock) -> None:
        now = datetime(2026, 12, 9, 10, 30, tzinfo=UTC)
        self.expire_trial(now)
        with mock.patch("apps.billing.views.timezone.now", return_value=now):
            self.checkout()
        args, kwargs = cs.call_args
        assert args[0].startswith(f"checkout-{self.user.pk}-")
        assert kwargs["mode"] == "subscription"
        assert kwargs["customer"] == "cus_1"
        assert kwargs["client_reference_id"] == str(self.user.pk)
        assert kwargs["line_items"] == [{"price": "price_1", "quantity": 1}]
        assert kwargs["subscription_data"] == {"metadata": {"user_id": str(self.user.pk)}}
        assert kwargs["success_url"] == (
            "https://app.example/subscribe/done?session_id={CHECKOUT_SESSION_ID}"
        )
        assert kwargs["cancel_url"] == "https://app.example/subscribe"
        assert "automatic_tax" not in kwargs

    @mock.patch(f"{G}.create_checkout_session", return_value={"url": "https://c/1"})
    @mock.patch(f"{G}.create_customer", return_value="cus_1")
    def test_checkout_automatic_tax(self, cc: mock.Mock, cs: mock.Mock) -> None:
        with override_settings(STRIPE_AUTOMATIC_TAX=True):
            self.checkout()
        assert cs.call_args.kwargs["automatic_tax"] == {"enabled": True}

    @mock.patch(f"{G}.create_checkout_session", return_value={"url": "https://c/1"})
    @mock.patch(f"{G}.create_customer", return_value="cus_1")
    def test_trial_end_set_when_72h_left(self, cc: mock.Mock, cs: mock.Mock) -> None:
        self.checkout()
        expected = int((self.user.date_joined + timedelta(days=3)).timestamp())
        assert cs.call_args.kwargs["subscription_data"]["trial_end"] == expected

    @mock.patch(f"{G}.create_checkout_session", return_value={"url": "https://c/1"})
    @mock.patch(f"{G}.create_customer", return_value="cus_1")
    def test_no_trial_end_when_under_48h(self, cc: mock.Mock, cs: mock.Mock) -> None:
        User.objects.filter(pk=self.user.pk).update(
            date_joined=timezone.now() - timedelta(hours=30)
        )
        self.checkout()
        assert "trial_end" not in cs.call_args.kwargs["subscription_data"]

    @mock.patch(f"{G}.create_checkout_session", return_value={"url": "https://c/1"})
    @mock.patch(f"{G}.create_customer", return_value="cus_1")
    def test_no_trial_end_after_previous_subscription(self, cc: mock.Mock, cs: mock.Mock) -> None:
        Subscription.objects.create(
            user=self.user,
            stripe_customer_id="cus_1",
            status="canceled",
            had_subscription=True,
        )
        self.checkout()
        assert "trial_end" not in cs.call_args.kwargs["subscription_data"]
        cc.assert_not_called()

    @mock.patch(f"{G}.create_checkout_session", return_value={"url": "https://c/1"})
    @mock.patch(f"{G}.create_customer", return_value="cus_1")
    def test_abandoned_session_keeps_trial(self, cc: mock.Mock, cs: mock.Mock) -> None:
        Subscription.objects.create(
            user=self.user, stripe_customer_id="cus_1", had_subscription=False
        )
        self.checkout()
        assert "trial_end" in cs.call_args.kwargs["subscription_data"]

    @mock.patch(f"{G}.create_customer", side_effect=stripe.APIConnectionError("x"))
    def test_checkout_stripe_error_502(self, cc: mock.Mock) -> None:
        response = self.checkout()
        assert response.status_code == 502
        assert response.json() == {"detail": "payment provider error"}

    def test_checkout_rate_limited(self) -> None:
        with mock.patch(f"{G}.create_customer", side_effect=stripe.APIError("x")):
            codes = [self.checkout().status_code for _ in range(11)]
        assert 429 not in codes[:10]
        assert codes[10] == 429

    # --- trial_end_for directly
    def test_trial_end_for_boundaries(self) -> None:
        now = datetime(2026, 12, 9, tzinfo=UTC)
        # 48 h 5 min left: allowed (5 min margin for Stripe's clock).
        user = User(date_joined=now - timedelta(hours=23, minutes=55))
        assert trial_end_for(user, None, now) == int(
            (now + timedelta(hours=48, minutes=5)).timestamp()
        )
        user.date_joined = now - timedelta(hours=23, minutes=55, seconds=1)  # under
        assert trial_end_for(user, None, now) is None
        user.date_joined = now - timedelta(hours=24)  # exactly 48 h: too close
        assert trial_end_for(user, None, now) is None
        fresh = User(date_joined=now)
        used = Subscription(had_subscription=True)
        assert trial_end_for(fresh, used, now) is None
        assert trial_end_for(fresh, Subscription(had_subscription=False), now) is not None

    # --- confirm
    def confirm(self, session_id: str | None = "cs_1") -> Any:
        body = {"session_id": session_id} if session_id is not None else {}
        return self.api.post(reverse("api:billing-checkout-confirm"), body, format="json")

    def test_confirm_missing_id_400(self) -> None:
        assert self.confirm(None).status_code == 400

    @mock.patch(f"{G}.retrieve_checkout_session")
    def test_confirm_other_users_session_403(self, rcs: mock.Mock) -> None:
        rcs.return_value = {
            "client_reference_id": str(self.user.pk + 1),
            "subscription": stripe_sub(),
        }
        response = self.confirm()
        assert response.status_code == 403
        assert "sub_1" not in response.content.decode()
        assert not Subscription.objects.filter(user=self.user).exists()

    @mock.patch(f"{G}.retrieve_checkout_session")
    def test_confirm_paid_session_flips_can_use_ai(self, rcs: mock.Mock) -> None:
        self.expire_trial()
        assert not can_use_ai(self.user)
        rcs.return_value = {
            "client_reference_id": str(self.user.pk),
            "subscription": stripe_sub("active"),
        }
        response = self.confirm()
        assert response.status_code == 200
        assert response.json() == {"status": "active", "can_use_ai": True}
        self.user.refresh_from_db()
        assert can_use_ai(self.user)

    @mock.patch(f"{G}.retrieve_checkout_session")
    def test_confirm_incomplete_session_does_not_flip(self, rcs: mock.Mock) -> None:
        self.expire_trial()
        rcs.return_value = {
            "client_reference_id": str(self.user.pk),
            "subscription": stripe_sub("incomplete"),
        }
        response = self.confirm()
        assert response.json() == {"status": "incomplete", "can_use_ai": False}
        self.user.refresh_from_db()
        assert not can_use_ai(self.user)

    @mock.patch(f"{G}.retrieve_checkout_session")
    def test_confirm_without_subscription_returns_row_status(self, rcs: mock.Mock) -> None:
        self.expire_trial()
        rcs.return_value = {
            "client_reference_id": str(self.user.pk),
            "subscription": None,
        }
        assert self.confirm().json() == {"status": None, "can_use_ai": False}
        Subscription.objects.create(user=self.user, stripe_customer_id="cus_1", status="past_due")
        assert self.confirm().json() == {"status": "past_due", "can_use_ai": False}

    @mock.patch(f"{G}.retrieve_checkout_session")
    def test_confirm_after_webhook_is_noop(self, rcs: mock.Mock) -> None:
        self.expire_trial()
        sub = stripe_sub("active")
        sync_stripe_subscription(sub, self.user)
        self.user.refresh_from_db()
        before = self.user.subscribed_until
        rcs.return_value = {
            "client_reference_id": str(self.user.pk),
            "subscription": sub,
        }
        assert self.confirm().status_code == 200
        self.user.refresh_from_db()
        assert Subscription.objects.filter(user=self.user).count() == 1
        assert self.user.subscribed_until == before

    @mock.patch(
        f"{G}.retrieve_checkout_session",
        side_effect=stripe.InvalidRequestError("x", "p"),
    )
    def test_confirm_stripe_error_502(self, rcs: mock.Mock) -> None:
        assert self.confirm().status_code == 502

    # --- portal
    def test_portal_404_without_customer(self) -> None:
        assert self.api.post(reverse("api:billing-portal")).status_code == 404

    @mock.patch(f"{G}.create_portal_session", return_value="https://portal/1")
    def test_portal_returns_url(self, cps: mock.Mock) -> None:
        Subscription.objects.create(user=self.user, stripe_customer_id="cus_1")
        response = self.api.post(reverse("api:billing-portal"))
        assert response.json() == {"url": "https://portal/1"}
        cps.assert_called_once_with("cus_1", "https://app.example/subscribe")

    # --- status
    def test_status_none(self) -> None:
        response = self.api.get(reverse("api:billing-status"))
        assert response.status_code == 200
        assert response.json() == {"status": None}

    def test_status_fields(self) -> None:
        end = datetime(2027, 1, 1, tzinfo=UTC)
        Subscription.objects.create(
            user=self.user,
            stripe_customer_id="cus_1",
            status="active",
            price_id="price_1",
            current_period_end=end,
            cancel_at_period_end=True,
        )
        data = self.api.get(reverse("api:billing-status")).json()
        assert data["status"] == "active"
        assert data["cancel_at_period_end"] is True
        assert data["price_id"] == "price_1"
        assert datetime.fromisoformat(data["current_period_end"].replace("Z", "+00:00")) == end

    def test_status_null_period_end(self) -> None:
        Subscription.objects.create(user=self.user, stripe_customer_id="cus_1", status="active")
        data = self.api.get(reverse("api:billing-status")).json()
        assert data["current_period_end"] is None
