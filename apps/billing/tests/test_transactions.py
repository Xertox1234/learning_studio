"""Stripe is called with no transaction open, and two checkouts leave one open session.

`TransactionTestCase`, because a `TestCase` wraps every test in a transaction.
"""

import threading
from collections.abc import Callable
from typing import Any
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import connection
from django.test import Client, TransactionTestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from apps.billing.models import Subscription

from .test_webhook import SECRET, event, signed_post, stripe_sub

User = get_user_model()

G = "apps.billing.gateway"
WAIT = 10


class FakeStripe:
    """The gateway calls that checkout makes, kept in memory.

    Every call fails the test when the caller has a transaction open.
    """

    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.customers = 0
        self.sessions: dict[str, str] = {}
        self.live: list[dict[str, Any]] = []
        self.in_transaction: list[str] = []
        self.before_create: Callable[[], None] = lambda: None
        self.after_create: Callable[[], None] = lambda: None

    def note(self, name: str) -> None:
        if connection.in_atomic_block:
            self.in_transaction.append(name)

    def create_customer(self, user: Any) -> str:
        self.note("create_customer")
        with self.lock:
            self.customers += 1
            return f"cus_{self.customers}"

    def list_live_subscriptions(self, customer_id: str) -> list[dict[str, Any]]:
        self.note("list_live_subscriptions")
        return self.live

    def expire_open_checkout_sessions(self, customer_id: str) -> None:
        self.note("expire_open_checkout_sessions")
        with self.lock:
            self.sessions = dict.fromkeys(self.sessions, "expired")

    def expire_checkout_session(self, session_id: str) -> None:
        self.note("expire_checkout_session")
        with self.lock:
            self.sessions[session_id] = "expired"

    def create_checkout_session(self, key: str, **params: Any) -> dict[str, Any]:
        self.note("create_checkout_session")
        self.before_create()
        with self.lock:
            session_id = f"cs_{len(self.sessions) + 1}"
            self.sessions[session_id] = "open"
        self.after_create()
        return {"id": session_id, "url": f"https://c/{session_id}"}

    def open_sessions(self) -> list[str]:
        return [key for key, status in self.sessions.items() if status == "open"]


@override_settings(
    STRIPE_SECRET_KEY="sk_test_x",
    STRIPE_WEBHOOK_SECRET=SECRET,
    STRIPE_PRICE_IDS=["price_1"],
    STRIPE_AUTOMATIC_TAX=False,
)
class TransactionTests(TransactionTestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.user = User.objects.create_user(
            username="pay", email="pay@example.com", password="pw-12345-xyz"
        )
        self.stripe = FakeStripe()
        for name in (
            "create_customer",
            "list_live_subscriptions",
            "expire_open_checkout_sessions",
            "expire_checkout_session",
            "create_checkout_session",
        ):
            patcher = mock.patch(f"{G}.{name}", getattr(self.stripe, name))
            patcher.start()
            self.addCleanup(patcher.stop)

    def checkout(self) -> Any:
        api = APIClient()
        api.force_authenticate(self.user)
        return api.post(reverse("api:billing-checkout"), {"price_id": "price_1"}, format="json")

    def two_checkouts(self) -> list[Any]:
        responses: list[Any] = []

        def run() -> None:
            try:
                responses.append(self.checkout())
            finally:
                connection.close()

        threads = [threading.Thread(target=run) for _ in range(2)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(WAIT * 2)
        assert len(responses) == 2
        return responses

    def assert_one_open_session(self, responses: list[Any]) -> None:
        assert [r.status_code for r in responses] == [200, 200]
        assert len(self.stripe.sessions) == 2
        (still_open,) = self.stripe.open_sessions()
        assert f"https://c/{still_open}" in [r.json()["url"] for r in responses]
        assert Subscription.objects.filter(user=self.user).count() == 1
        assert self.stripe.in_transaction == []

    def test_two_checkouts_at_once_leave_one_open_session(self) -> None:
        # Both have expired the open sessions before either makes its own, so
        # neither expiry can catch the other's session.
        self.stripe.before_create = threading.Barrier(2, timeout=WAIT).wait  # type: ignore[assignment]
        self.assert_one_open_session(self.two_checkouts())

    def test_overtaken_checkout_closes_its_session(self) -> None:
        # A second, complete checkout runs while the first waits for Stripe.
        inner: list[Any] = []

        def overtake() -> None:
            self.stripe.before_create = lambda: None
            inner.append(self.checkout())

        self.stripe.before_create = overtake
        outer = self.checkout()
        self.assert_one_open_session([outer, *inner])
        (still_open,) = self.stripe.open_sessions()
        assert inner[0].json()["url"] == f"https://c/{still_open}"

    def test_subscription_that_arrives_during_checkout_closes_the_session(self) -> None:
        def subscribe() -> None:
            Subscription.objects.filter(user=self.user).update(status="active")

        self.stripe.after_create = subscribe
        response = self.checkout()
        assert response.status_code == 409
        assert response.json() == {"detail": "already subscribed; use Manage billing"}
        assert self.stripe.open_sessions() == []

    def test_live_subscription_is_synced_after_the_call(self) -> None:
        self.stripe.live = [stripe_sub(self.user.pk)]
        assert self.checkout().status_code == 409
        assert Subscription.objects.get(user=self.user).status == "active"
        assert self.stripe.in_transaction == []

    def test_webhook_asks_stripe_with_no_transaction_open(self) -> None:
        end = stripe_sub(self.user.pk)["items"]["data"][0]["current_period_end"]
        answers: dict[str, Any] = {
            "retrieve_subscription": stripe_sub(self.user.pk),
            "retrieve_charge": {"id": "ch_1", "payment_intent": "pi_1", "refunded": False},
            "list_disputes": [{"id": "dp_1", "status": "lost"}],
            "invoice_for_payment": {
                "parent": {"subscription_details": {"subscription": "sub_123"}},
                "lines": {
                    "data": [
                        {
                            "period": {"end": end},
                            "parent": {"subscription_item_details": {"proration": False}},
                        }
                    ]
                },
            },
        }
        called: list[str] = []

        def answer(name: str) -> Callable[[str], Any]:
            def call(_id: str) -> Any:
                called.append(name)
                self.stripe.note(name)
                return answers[name]

            return call

        for name in answers:
            patcher = mock.patch(f"{G}.{name}", answer(name))
            patcher.start()
            self.addCleanup(patcher.stop)
        for n, (kind, obj_id) in enumerate(
            [
                ("customer.subscription.updated", "sub_123"),
                ("charge.dispute.funds_withdrawn", "dp_1"),
            ]
        ):
            response = signed_post(
                Client(), event(f"evt_{n}", kind, {"id": obj_id, "charge": "ch_1"})
            )
            assert response.status_code == 200
        assert set(called) == set(answers)
        assert self.stripe.in_transaction == []
