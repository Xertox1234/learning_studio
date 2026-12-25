"""The requests `gateway` sends, made by the real Stripe SDK to a fake Stripe.

Every other billing test replaces the `gateway` functions, so none of them would
notice an SDK upgrade that renames a method or changes how a request is built.
Here only the network is fake: the SDK's own client, services and result
objects do the rest.
"""

import json
from typing import Any
from unittest import mock
from urllib.parse import parse_qsl, urlsplit

import stripe
from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, override_settings

from apps.billing import gateway

User = get_user_model()

REAL_CLIENT = stripe.StripeClient


class FakeStripe(stripe.HTTPClient):
    """Answers the SDK's requests from a table and records them.

    A request that is not in the table fails the test, so nothing can reach
    Stripe and a changed method or path is noticed.
    """

    name = "fake"

    def __init__(self, answers: dict[tuple[str, str], list[dict[str, Any]]]) -> None:
        super().__init__()
        self.answers = answers
        self.sent: list[tuple[str, str, dict[str, str]]] = []
        self.headers: list[dict[str, str]] = []

    def request(
        self, method: str, url: str, headers: Any, post_data: Any = None, **kwargs: Any
    ) -> tuple[str, int, dict[str, str]]:
        parts = urlsplit(url)
        if parts.netloc != "api.stripe.com":
            raise AssertionError(f"request to an unexpected host: {url}")
        call = (method.lower(), parts.path)
        self.sent.append((*call, dict(parse_qsl(parts.query) + parse_qsl(post_data or ""))))
        self.headers.append(dict(headers))
        if not self.answers.get(call):
            raise AssertionError(f"unexpected request to Stripe: {call}")
        return json.dumps(self.answers[call].pop(0)), 200, {}

    def close(self) -> None:
        pass


def page(url: str, *items: dict[str, Any], has_more: bool = False) -> dict[str, Any]:
    return {"object": "list", "url": url, "data": list(items), "has_more": has_more}


def subscription(sub_id: str, status: str) -> dict[str, Any]:
    return {
        "id": sub_id,
        "object": "subscription",
        "status": status,
        "customer": "cus_1",
        "metadata": {"user_id": "7"},
        "items": page(
            "/v1/subscription_items",
            {
                "id": "si_1",
                "object": "subscription_item",
                "current_period_end": 1_800_000_000,
                "price": {"id": "price_1", "object": "price"},
            },
        ),
    }


@override_settings(STRIPE_SECRET_KEY="sk_test_x")
class GatewayRequestTests(SimpleTestCase):
    def fake_stripe(self, *answers: tuple[str, str, dict[str, Any]]) -> FakeStripe:
        table: dict[tuple[str, str], list[dict[str, Any]]] = {}
        for method, path, body in answers:
            table.setdefault((method, path), []).append(body)
        fake = FakeStripe(table)

        def build(api_key: str) -> stripe.StripeClient:
            return REAL_CLIENT(api_key, http_client=fake)

        patcher = mock.patch.object(gateway.stripe, "StripeClient", build)
        patcher.start()
        self.addCleanup(patcher.stop)
        return fake

    def test_retrieve_subscription_returns_plain_data(self) -> None:
        body = subscription("sub_1", "active")
        fake = self.fake_stripe(("get", "/v1/subscriptions/sub_1", body))
        result = gateway.retrieve_subscription("sub_1")
        self.assertEqual(result, body)
        # sync.py reads it with dict methods, at every level.
        self.assertIs(type(result), dict)
        self.assertIs(type(result["items"]["data"][0]), dict)
        self.assertEqual(fake.sent, [("get", "/v1/subscriptions/sub_1", {})])
        self.assertEqual(fake.headers[0]["Authorization"], "Bearer sk_test_x")

    def test_list_prices_expands_each_product(self) -> None:
        bodies = [
            {
                "id": price_id,
                "object": "price",
                "unit_amount": 900,
                "product": {"id": "prod_1", "object": "product", "name": "Pro"},
            }
            for price_id in ("price_1", "price_2")
        ]
        fake = self.fake_stripe(
            ("get", "/v1/prices/price_1", bodies[0]), ("get", "/v1/prices/price_2", bodies[1])
        )
        self.assertEqual(gateway.list_prices(["price_1", "price_2"]), bodies)
        self.assertEqual(
            fake.sent,
            [
                ("get", "/v1/prices/price_1", {"expand[0]": "product"}),
                ("get", "/v1/prices/price_2", {"expand[0]": "product"}),
            ],
        )

    def test_create_customer_sends_the_email_and_user_id(self) -> None:
        fake = self.fake_stripe(("post", "/v1/customers", {"id": "cus_1", "object": "customer"}))
        user = User(pk=7, email="pay@example.com")
        self.assertEqual(gateway.create_customer(user), "cus_1")
        self.assertEqual(
            fake.sent,
            [("post", "/v1/customers", {"email": "pay@example.com", "metadata[user_id]": "7"})],
        )

    def test_create_checkout_session_sends_params_and_idempotency_key(self) -> None:
        body = {
            "id": "cs_1",
            "object": "checkout.session",
            "url": "https://checkout.stripe.com/c/pay/cs_1",
        }
        fake = self.fake_stripe(("post", "/v1/checkout/sessions", body))
        # The parameters views.py builds.
        result = gateway.create_checkout_session(
            "checkout-7-abc",
            mode="subscription",
            customer="cus_1",
            client_reference_id="7",
            line_items=[{"price": "price_1", "quantity": 1}],
            subscription_data={"metadata": {"user_id": "7"}, "trial_end": 1_800_000_000},
            success_url="https://app.example/subscribe/done?session_id={CHECKOUT_SESSION_ID}",
            cancel_url="https://app.example/subscribe",
            automatic_tax={"enabled": True},
        )
        self.assertEqual(result, body)
        self.assertEqual(
            fake.sent,
            [
                (
                    "post",
                    "/v1/checkout/sessions",
                    {
                        "mode": "subscription",
                        "customer": "cus_1",
                        "client_reference_id": "7",
                        "line_items[0][price]": "price_1",
                        "line_items[0][quantity]": "1",
                        "subscription_data[metadata][user_id]": "7",
                        "subscription_data[trial_end]": "1800000000",
                        "success_url": (
                            "https://app.example/subscribe/done?session_id={CHECKOUT_SESSION_ID}"
                        ),
                        "cancel_url": "https://app.example/subscribe",
                        "automatic_tax[enabled]": "true",
                    },
                )
            ],
        )
        self.assertEqual(fake.headers[0]["Idempotency-Key"], "checkout-7-abc")

    def test_retrieve_checkout_session_expands_the_subscription(self) -> None:
        body = {
            "id": "cs_1",
            "object": "checkout.session",
            "client_reference_id": "7",
            "subscription": subscription("sub_1", "trialing"),
        }
        fake = self.fake_stripe(("get", "/v1/checkout/sessions/cs_1", body))
        self.assertEqual(gateway.retrieve_checkout_session("cs_1"), body)
        self.assertEqual(
            fake.sent, [("get", "/v1/checkout/sessions/cs_1", {"expand[0]": "subscription"})]
        )

    def test_create_portal_session_returns_its_url(self) -> None:
        url = "https://billing.stripe.com/p/session/1"
        fake = self.fake_stripe(
            (
                "post",
                "/v1/billing_portal/sessions",
                {"id": "bps_1", "object": "billing_portal.session", "url": url},
            )
        )
        self.assertEqual(gateway.create_portal_session("cus_1", "https://app.example/x"), url)
        self.assertEqual(
            fake.sent,
            [
                (
                    "post",
                    "/v1/billing_portal/sessions",
                    {"customer": "cus_1", "return_url": "https://app.example/x"},
                )
            ],
        )

    def test_list_live_subscriptions_reads_every_page_and_drops_dead_ones(self) -> None:
        path = "/v1/subscriptions"
        active, unpaid_first = subscription("sub_1", "active"), subscription("sub_3", "incomplete")
        fake = self.fake_stripe(
            ("get", path, page(path, active, subscription("sub_2", "canceled"), has_more=True)),
            ("get", path, page(path, unpaid_first)),
        )
        self.assertEqual(gateway.list_live_subscriptions("cus_1"), [active, unpaid_first])
        self.assertEqual(
            fake.sent,
            [
                ("get", path, {"customer": "cus_1", "status": "all"}),
                ("get", path, {"customer": "cus_1", "status": "all", "starting_after": "sub_2"}),
            ],
        )

    def test_expire_open_checkout_sessions_expires_each_open_one(self) -> None:
        path = "/v1/checkout/sessions"
        first, second = ({"id": f"cs_{n}", "object": "checkout.session"} for n in (1, 2))
        fake = self.fake_stripe(
            ("get", path, page(path, first, second)),
            ("post", f"{path}/cs_1/expire", first),
            ("post", f"{path}/cs_2/expire", second),
        )
        gateway.expire_open_checkout_sessions("cus_1")
        self.assertEqual(
            fake.sent,
            [
                ("get", path, {"customer": "cus_1", "status": "open"}),
                ("post", f"{path}/cs_1/expire", {}),
                ("post", f"{path}/cs_2/expire", {}),
            ],
        )

    def test_cancel_subscription_now_ends_it_without_refund_params(self) -> None:
        fake = self.fake_stripe(
            ("delete", "/v1/subscriptions/sub_1", subscription("sub_1", "canceled"))
        )
        gateway.cancel_subscription_now("sub_1")
        self.assertEqual(fake.sent, [("delete", "/v1/subscriptions/sub_1", {})])

    def test_retrieve_subscription_fetches_the_latest_invoice(self) -> None:
        invoice = {
            "id": "in_1",
            "object": "invoice",
            "status": "open",
            "lines": page("/v1/invoices/in_1/lines", {"id": "il_1", "object": "line_item"}),
        }
        body = {**subscription("sub_1", "past_due"), "latest_invoice": "in_1"}
        self.fake_stripe(
            ("get", "/v1/subscriptions/sub_1", body), ("get", "/v1/invoices/in_1", invoice)
        )
        result = gateway.retrieve_subscription("sub_1")
        self.assertEqual(result, {**body, "latest_invoice": invoice})
        self.assertIs(type(result["latest_invoice"]["lines"]["data"][0]), dict)

    def test_invoice_for_payment_names_the_other_charges(self) -> None:
        def payment(n: int, amount: int = 500, **paid_by: Any) -> dict[str, Any]:
            return {
                "id": f"inpay_{n}",
                "object": "invoice_payment",
                "amount_paid": amount,
                "payment": paid_by,
            }

        def intent(n: int) -> dict[str, Any]:
            return {"id": f"pi_{n}", "object": "payment_intent", "latest_charge": f"ch_{n}"}

        path = "/v1/invoice_payments"
        invoice = {
            "id": "in_1",
            "object": "invoice",
            "lines": page("/v1/invoices/in_1/lines", {"id": "il_1", "object": "line_item"}),
        }
        own = {**payment(1, type="payment_intent", payment_intent="pi_1"), "invoice": invoice}
        fake = self.fake_stripe(
            ("get", path, page(path, own)),
            (
                "get",
                path,
                page(
                    path,
                    payment(1, type="payment_intent", payment_intent=intent(1)),
                    payment(2, type="payment_intent", payment_intent=intent(2)),
                    has_more=True,
                ),
            ),
            (
                "get",
                path,
                page(
                    path,
                    payment(3, type="charge", charge="ch_3"),
                    payment(4, type="payment_record", payment_record="pr_4"),
                    payment(5, amount=0, type="payment_intent", payment_intent=intent(5)),
                ),
            ),
        )
        self.assertEqual(
            gateway.invoice_for_payment("pi_1"),
            {**invoice, "other_charges": ["ch_2", "ch_3", None]},
        )
        listed = {"invoice": "in_1", "status": "paid", "expand[0]": "data.payment.payment_intent"}
        self.assertEqual(
            fake.sent,
            [
                (
                    "get",
                    path,
                    {
                        "payment[type]": "payment_intent",
                        "payment[payment_intent]": "pi_1",
                        "expand[0]": "data.invoice",
                    },
                ),
                ("get", path, listed),
                ("get", path, {**listed, "starting_after": "inpay_2"}),
            ],
        )

    def test_invoice_for_charge_looks_through_the_customers_paid_invoices(self) -> None:
        def payment(n: int, **paid_by: Any) -> dict[str, Any]:
            return {
                "id": f"inpay_{n}",
                "object": "invoice_payment",
                "amount_paid": 500,
                "payment": paid_by,
            }

        def invoice(n: int, *payments: dict[str, Any], more: bool = False) -> dict[str, Any]:
            lines = page(f"/v1/invoices/in_{n}/lines", {"id": f"il_{n}", "object": "line_item"})
            return {
                "id": f"in_{n}",
                "object": "invoice",
                "lines": lines,
                "payments": page("/v1/invoice_payments", *payments, has_more=more),
            }

        by_intent = payment(1, type="payment_intent", payment_intent="pi_1")
        own = payment(3, type="charge", charge="ch_3")
        other = payment(4, type="charge", charge="ch_4")
        # Only the first payments come with an invoice.
        found = invoice(2, payment(2, type="charge", charge="ch_2"), more=True)
        path = "/v1/invoice_payments"
        rest = page(path, payment(2, type="charge", charge="ch_2"), own, other)
        fake = self.fake_stripe(
            ("get", "/v1/invoices", page("/v1/invoices", invoice(1, by_intent), found)),
            ("get", path, rest),
            ("get", path, rest),
        )
        self.assertEqual(
            gateway.invoice_for_charge("ch_3", "cus_1"),
            {**found, "other_charges": ["ch_2", "ch_4"]},
        )
        listed = {"customer": "cus_1", "status": "paid", "limit": "100"}
        self.assertEqual(
            fake.sent[0], ("get", "/v1/invoices", {**listed, "expand[0]": "data.payments"})
        )
        self.assertEqual(fake.sent[1][2]["invoice"], "in_2")

    def test_invoice_for_charge_that_paid_no_invoice(self) -> None:
        self.fake_stripe(("get", "/v1/invoices", page("/v1/invoices")))
        self.assertIsNone(gateway.invoice_for_charge("ch_1", "cus_1"))
