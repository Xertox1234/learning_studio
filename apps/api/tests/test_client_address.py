"""
The client address used by `@ratelimit(key="ip")` and the code-execution
audit log, read through NUM_PROXIES as the DRF throttles read it.
"""

from typing import Any
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.api.client_address import client_ip, loggable
from apps.api.tests.test_code_execution_endpoints import (
    EXECUTOR,
    fake_executor,
    frozen_ratelimit_clock,
)

User = get_user_model()

PROXY = "10.0.0.5"


def with_proxies(count: int) -> Any:
    return override_settings(REST_FRAMEWORK={**settings.REST_FRAMEWORK, "NUM_PROXIES": count})


class ClientIpTests(SimpleTestCase):
    def request(self, forwarded: str | None = None) -> Any:
        request = RequestFactory().get("/", REMOTE_ADDR=PROXY)
        if forwarded is not None:
            request.META["HTTP_X_FORWARDED_FOR"] = forwarded
        return request

    def test_without_proxies_the_header_is_ignored(self) -> None:
        with with_proxies(0):
            self.assertEqual(client_ip(self.request("198.51.100.7")), PROXY)

    def test_behind_one_proxy_the_last_forwarded_address_is_used(self) -> None:
        # The client wrote the first entry; the proxy appended the second.
        with with_proxies(1):
            self.assertEqual(client_ip(self.request("1.2.3.4, 198.51.100.7")), "198.51.100.7")

    def test_a_forwarded_value_that_is_not_an_address_falls_back(self) -> None:
        with with_proxies(1):
            self.assertEqual(client_ip(self.request("not-an-address")), PROXY)

    def test_without_the_header_remote_addr_is_used(self) -> None:
        with with_proxies(1):
            self.assertEqual(client_ip(self.request()), PROXY)

    def test_ratelimit_reads_this_function(self) -> None:
        self.assertEqual(settings.RATELIMIT_IP_META_KEY, "apps.api.client_address.client_ip")


class LoggableTests(SimpleTestCase):
    def test_control_characters_are_dropped(self) -> None:
        self.assertEqual(loggable("agent\r\nFORGED: line\x1b[31m"), "agentFORGED: line[31m")

    def test_text_is_cut_to_the_limit(self) -> None:
        self.assertEqual(loggable("x" * 500), "x" * 100)
        self.assertEqual(loggable("abcdef", limit=3), "abc")


@override_settings(RATELIMIT_ENABLE=True)
class IpRateLimitBehindProxyTests(TestCase):
    """The registration limit (3/m by address) on a site behind one proxy."""

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)

    def register_from(self, forwarded: str) -> int:
        response = APIClient().post(
            reverse("api:auth-register"),
            # Consent given, so the request reaches the rate limit; the view
            # then refuses it for its missing fields.
            {"accepted_terms": True},
            format="json",
            REMOTE_ADDR=PROXY,
            HTTP_X_FORWARDED_FOR=forwarded,
        )
        return int(response.status_code)

    def test_each_client_behind_the_proxy_has_its_own_counter(self) -> None:
        with with_proxies(1), frozen_ratelimit_clock():
            for _ in range(3):
                self.assertNotEqual(
                    self.register_from("198.51.100.1"), status.HTTP_429_TOO_MANY_REQUESTS
                )
            self.assertEqual(self.register_from("198.51.100.1"), status.HTTP_429_TOO_MANY_REQUESTS)
            self.assertNotEqual(
                self.register_from("198.51.100.2"), status.HTTP_429_TOO_MANY_REQUESTS
            )

    def test_a_made_up_header_does_not_reset_the_counter(self) -> None:
        # The client's own X-Forwarded-For entry comes before the proxy's.
        with with_proxies(1), frozen_ratelimit_clock():
            for n in range(3):
                self.register_from(f"203.0.113.{n}, 198.51.100.1")
            self.assertEqual(
                self.register_from("203.0.113.99, 198.51.100.1"),
                status.HTTP_429_TOO_MANY_REQUESTS,
            )


@override_settings(RATELIMIT_ENABLE=True)
class CodeExecutionAuditLogTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        patcher = patch(EXECUTOR, return_value=fake_executor())
        patcher.start()
        self.addCleanup(patcher.stop)
        self.user = User.objects.create_user(
            username="auditor", email="auditor@example.com", password="testpass123"
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_audit_line_has_the_client_address_and_one_line_of_user_agent(self) -> None:
        with (
            with_proxies(1),
            self.assertLogs("apps.api.views.code_execution", level="INFO") as logs,
        ):
            response = self.client.post(
                reverse("api:execute-code"),
                {"code": "print(1)"},
                format="json",
                REMOTE_ADDR=PROXY,
                headers={
                    "x-forwarded-for": "198.51.100.7",
                    "user-agent": "agent\nCODE_EXECUTION_AUDIT: user_id=1 forged",
                },
            )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        [audit] = [line for line in logs.output if "CODE_EXECUTION_AUDIT" in line]
        self.assertIn("ip=198.51.100.7", audit)
        self.assertNotIn(PROXY, audit)
        self.assertNotIn("\n", audit)
