"""
Request-level tests for the endpoint that runs arbitrary code:
`v1/execute/` (`execute_code`).

They cover login, input validation, the per-user rate limit and CSRF for
logins by session cookie and by JWT cookie. The executor is always mocked:
with a Docker daemon running, an unpatched call starts a real container.
"""

from typing import Any
from unittest.mock import MagicMock, patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.learning.docker_executor import CachedCodeExecutor
from apps.learning.tests.test_execute_code_script import run_main

User = get_user_model()

EXECUTOR = "apps.api.services.code_execution_service.get_code_executor"
EXECUTE_URL_NAMES = ("api:execute-code",)
REFUSED = status.HTTP_429_TOO_MANY_REQUESTS


def fake_executor() -> MagicMock:
    """An executor whose every run succeeds without touching Docker."""
    # spec limits the mock to the one method the service calls: a bare
    # MagicMock would hand back another mock for any other name, and the
    # JSON renderer never finishes serialising one.
    executor = MagicMock(spec=["execute_code"])
    executor.execute_code.return_value = {
        "success": True,
        "stdout": "ok\n",
        "stderr": "",
        "execution_time": 0.01,
    }
    return executor


def frozen_ratelimit_clock() -> Any:
    """Hold django-ratelimit's clock still.

    It counts in fixed one-minute windows, so requests that straddle a window
    boundary would be counted separately. Only the `time` name inside
    django_ratelimit.core is replaced; the rest of the process keeps real time.
    """
    clock = MagicMock(spec=["time"])
    clock.time.return_value = 1_800_000_000.0
    return patch("django_ratelimit.core.time", clock)


@override_settings(RATELIMIT_ENABLE=True)
class CodeExecutionEndpointTests(TestCase):
    """Login, validation and rate limiting on both code-running endpoints."""

    def setUp(self) -> None:
        # Rate-limit counters live in the cache, and the per-IP counter is
        # shared by every request a test client makes.
        cache.clear()
        self.addCleanup(cache.clear)
        patcher = patch(EXECUTOR, return_value=fake_executor())
        self.get_executor = patcher.start()
        self.addCleanup(patcher.stop)
        self.user = User.objects.create_user(
            username="runner", email="runner@example.com", password="testpass123"
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def post(self, url_name: str, code: Any) -> Any:
        return self.client.post(reverse(url_name), {"code": code}, format="json")

    def test_anonymous_request_is_refused_and_runs_nothing(self) -> None:
        for url_name in EXECUTE_URL_NAMES:
            with self.subTest(url_name=url_name):
                response = APIClient().post(reverse(url_name), {"code": "print(1)"}, format="json")
                self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.get_executor.assert_not_called()

    def test_logged_in_request_runs_the_code(self) -> None:
        for url_name in EXECUTE_URL_NAMES:
            with self.subTest(url_name=url_name):
                response = self.post(url_name, "print(1)")
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertTrue(response.data["success"])

    def test_empty_code_is_rejected(self) -> None:
        for url_name in EXECUTE_URL_NAMES:
            with self.subTest(url_name=url_name):
                response = self.post(url_name, "")
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.get_executor.assert_not_called()

    def test_executor_reporting_a_system_error_is_a_503(self) -> None:
        # The executor reports an outage as a result, not an exception.
        self.get_executor.return_value.execute_code.return_value = {
            "success": False,
            "error": "Unexpected error: daemon socket refused",
            "error_type": "system",
        }
        for url_name in EXECUTE_URL_NAMES:
            with self.subTest(url_name=url_name):
                response = self.post(url_name, "print(1)")
                self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
                self.assertNotIn("daemon socket", response.content.decode())

    def test_executor_that_raises_is_a_503(self) -> None:
        self.get_executor.return_value.execute_code.side_effect = RuntimeError(
            "daemon socket refused"
        )
        for url_name in EXECUTE_URL_NAMES:
            with self.subTest(url_name=url_name):
                response = self.post(url_name, "print(1)")
                self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
                self.assertNotIn("daemon socket", response.content.decode())

    def test_code_with_a_nul_reaches_no_executor(self) -> None:
        # One endpoint's serializer refuses it (400); the other reports a
        # failed run. Neither is an outage.
        for url_name in EXECUTE_URL_NAMES:
            with self.subTest(url_name=url_name):
                response = self.post(url_name, "print(1)\x00")
                self.assertIn(
                    response.status_code,
                    (status.HTTP_200_OK, status.HTTP_400_BAD_REQUEST),
                )
                self.assertNotEqual(response.json().get("success"), True)
        self.get_executor.assert_not_called()

    def test_a_run_that_fails_on_its_own_is_not_an_outage(self) -> None:
        self.get_executor.return_value.execute_code.return_value = {
            "success": False,
            "error": "Time limit exceeded",
            "error_type": "timeout",
            "stdout": "",
            "stderr": "",
        }
        for url_name in EXECUTE_URL_NAMES:
            with self.subTest(url_name=url_name):
                response = self.post(url_name, "while True: pass")
                self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_code_that_raised_is_a_failed_run_with_its_output(self) -> None:
        # The real in-container script's result, read by the real executor;
        # only the Docker client is a stand-in.
        code = "print('before')\nprint(missing_name)"
        container = MagicMock()
        container.wait.return_value = {"StatusCode": 0}
        container.logs.return_value = [run_main(code, []).stdout.encode()]
        with patch("apps.learning.docker_executor.docker") as docker:
            docker.from_env.return_value.containers.run.return_value = container
            self.get_executor.return_value = CachedCodeExecutor()
            response = self.post("api:execute-code", code)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIs(response.data["success"], False)
        self.assertEqual(response.data["stdout"], "before\n")
        self.assertIn("missing_name", response.data["stderr"])

    def test_code_that_is_not_a_string_is_rejected(self) -> None:
        response = self.post("api:execute-code", ["print(1)"])
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.get_executor.assert_not_called()

    def test_body_that_is_not_a_json_object_is_rejected(self) -> None:
        urls = [reverse(name) for name in EXECUTE_URL_NAMES]
        for url in urls:
            with self.subTest(url=url):
                response = self.client.post(url, ["print(1)"], format="json")
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.get_executor.assert_not_called()

    def test_a_language_other_than_python_is_rejected(self) -> None:
        response = self.client.post(
            reverse("api:execute-code"),
            {"code": "console.log(1)", "language": "javascript"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.get_executor.assert_not_called()

    def test_code_at_the_length_limit_runs(self) -> None:
        for url_name in EXECUTE_URL_NAMES:
            with self.subTest(url_name=url_name):
                response = self.post(url_name, "x" * 10000)
                self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_code_over_the_length_limit_is_rejected(self) -> None:
        for url_name in EXECUTE_URL_NAMES:
            with self.subTest(url_name=url_name):
                response = self.post(url_name, "x" * 10001)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.get_executor.assert_not_called()

    def test_eleventh_request_in_a_minute_is_refused(self) -> None:
        for url_name in EXECUTE_URL_NAMES:
            with self.subTest(url_name=url_name):
                cache.clear()
                self.get_executor.reset_mock()
                with frozen_ratelimit_clock():
                    for _ in range(10):
                        self.assertEqual(
                            self.post(url_name, "print(1)").status_code,
                            status.HTTP_200_OK,
                        )
                    response = self.post(url_name, "print(1)")
                self.assertEqual(response.status_code, REFUSED)
                self.assertEqual(self.get_executor.call_count, 10)

    def test_rate_limit_is_counted_per_user(self) -> None:
        other = User.objects.create_user(
            username="other", email="other@example.com", password="testpass123"
        )
        client = APIClient()
        client.force_authenticate(user=other)
        with frozen_ratelimit_clock():
            for _ in range(10):
                self.assertEqual(
                    self.post("api:execute-code", "print(1)").status_code,
                    status.HTTP_200_OK,
                )
            self.assertEqual(self.post("api:execute-code", "print(1)").status_code, REFUSED)
            response = client.post(reverse("api:execute-code"), {"code": "print(1)"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)


class OldAIAssistantRemovedTests(TestCase):
    """The old floating assistant's endpoint is gone; the tutor is the only AI help."""

    def test_ai_assistance_route_is_gone(self) -> None:
        from django.urls import NoReverseMatch

        with self.assertRaises(NoReverseMatch):
            reverse("api:ai-assistance")


class RatelimitedOutsideDrfTests(TestCase):
    """The 429 for a Ratelimited that is raised outside a DRF view."""

    def test_middleware_answers_a_ratelimited_exception_with_429(self) -> None:
        from django.test import RequestFactory
        from django_ratelimit.exceptions import Ratelimited
        from django_ratelimit.middleware import RatelimitMiddleware

        middleware = RatelimitMiddleware(lambda request: None)
        response = middleware.process_exception(RequestFactory().post("/"), Ratelimited())
        self.assertEqual(response.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertIn(b"Rate limit exceeded", response.content)


@override_settings(RATELIMIT_ENABLE=True)
class CodeExecutionCsrfTests(TestCase):
    """CSRF on the code-running endpoints, by how the request is logged in."""

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        patcher = patch(EXECUTOR, return_value=fake_executor())
        self.get_executor = patcher.start()
        self.addCleanup(patcher.stop)
        self.user = User.objects.create_user(
            username="runner", email="runner@example.com", password="testpass123"
        )
        self.client = APIClient(enforce_csrf_checks=True)

    def test_session_login_without_csrf_token_is_refused(self) -> None:
        self.client.force_login(self.user)
        for url_name in EXECUTE_URL_NAMES:
            with self.subTest(url_name=url_name):
                response = self.client.post(reverse(url_name), {"code": "print(1)"}, format="json")
                self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
                self.assertIn("CSRF", str(response.data.get("detail", "")))
        self.get_executor.assert_not_called()

    def log_in_by_jwt_cookie(self) -> str:
        """Log in through the API; returns the CSRF token the response issued."""
        response = self.client.post(
            reverse("api:auth-login"),
            {"email": "runner@example.com", "password": "testpass123"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.content)
        self.assertIn("access_token", self.client.cookies)
        return self.client.cookies[settings.CSRF_COOKIE_NAME].value

    def test_jwt_cookie_login_without_csrf_token_is_refused(self) -> None:
        self.log_in_by_jwt_cookie()
        for url_name in EXECUTE_URL_NAMES:
            with self.subTest(url_name=url_name):
                response = self.client.post(reverse(url_name), {"code": "print(1)"}, format="json")
                self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
                self.assertIn("CSRF", str(response.data.get("detail", "")))
        self.get_executor.assert_not_called()

    def test_jwt_cookie_login_with_csrf_token_runs_the_code(self) -> None:
        token = self.log_in_by_jwt_cookie()
        for url_name in EXECUTE_URL_NAMES:
            with self.subTest(url_name=url_name):
                response = self.client.post(
                    reverse(url_name),
                    {"code": "print(1)"},
                    format="json",
                    headers={"x-csrftoken": token},
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_jwt_cookie_login_can_still_read_without_a_token(self) -> None:
        self.log_in_by_jwt_cookie()
        response = self.client.get(reverse("api:current-user"))
        self.assertNotEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_authorization_header_needs_no_csrf_token(self) -> None:
        # No other site can make a browser send this header, so there is
        # nothing for a CSRF token to protect.
        from rest_framework_simplejwt.tokens import AccessToken

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(self.user)}")
        response = self.client.post(
            reverse("api:execute-code"), {"code": "print(1)"}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_refresh_without_csrf_token_is_refused(self) -> None:
        self.log_in_by_jwt_cookie()
        response = self.client.post(reverse("api:auth-refresh"), {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_refresh_with_csrf_token_issues_a_new_access_cookie(self) -> None:
        token = self.log_in_by_jwt_cookie()
        response = self.client.post(
            reverse("api:auth-refresh"), {}, format="json", headers={"x-csrftoken": token}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access_token", response.cookies)

    def test_refresh_for_a_deleted_user_is_a_401_not_a_500(self) -> None:
        token = self.log_in_by_jwt_cookie()
        self.user.delete()
        response = self.client.post(
            reverse("api:auth-refresh"), {}, format="json", headers={"x-csrftoken": token}
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        for name in ("access_token", "refresh_token"):
            self.assertEqual(response.cookies[name].value, "")

    def test_api_response_issues_the_csrf_cookie_to_a_signed_out_visitor(self) -> None:
        client = APIClient()
        self.assertIn(settings.CSRF_COOKIE_NAME, client.get(reverse("api:current-user")).cookies)
        # Not re-sent once the client holds it.
        self.assertNotIn(settings.CSRF_COOKIE_NAME, client.get(reverse("api:current-user")).cookies)

    def test_another_projects_csrf_cookie_does_not_stop_ours(self) -> None:
        # Every project on localhost shares one set of cookies, whatever its port.
        self.client.cookies["csrftoken"] = "a" * 32
        token = self.log_in_by_jwt_cookie()
        response = self.client.post(
            reverse("api:auth-refresh"), {}, format="json", headers={"x-csrftoken": token}
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_the_react_app_reads_the_cookie_django_sets(self) -> None:
        source = (settings.BASE_DIR / "frontend/src/utils/csrfCookie.ts").read_text()
        self.assertIn(f"CSRF_COOKIE_NAME = '{settings.CSRF_COOKIE_NAME}'", source)
