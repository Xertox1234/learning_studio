"""The switches and settings of the live site (docs/deployment-railway.md)."""

from __future__ import annotations

import json
import os
import subprocess  # nosec B404
import sys
from io import StringIO
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock, patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import OperationalError
from django.http import HttpRequest, HttpResponse
from django.test import Client, RequestFactory, SimpleTestCase, TestCase, override_settings
from rest_framework.test import APIClient

from apps.api.checks import check_runner_image
from apps.api.client_address import client_ip
from apps.api.services.code_execution_service import (
    CodeExecutionService,
    CodeExecutionUnavailable,
    check_docker_availability,
)
from apps.frontend.tests import BuiltAppTestCase
from apps.learning.management.commands.run_daily_jobs import DAILY_JOBS
from apps.users.adapters import AccountAdapter
from learning_community.body_limit import MAX_BODY, MAX_EDITOR_BODY, BodyLimitMiddleware
from learning_community.real_ip import RealIPMiddleware

EXECUTOR = "apps.api.services.code_execution_service.get_code_executor"
PLAYGROUND_TAG = 'name="learning-studio:playground" content="off"'

PRODUCTION = {
    "SECRET_KEY": "a-key-for-this-test-only-0123456789-abcdefghijklmnop",
    "ALLOWED_HOSTS": "example.com",
    "DB_NAME": "x",
    "DB_USER": "x",
    "DB_PASSWORD": "x",
}
R2 = {
    "R2_BUCKET": "uploads",
    "R2_PUBLIC_HOST": "media.example.com",
    "R2_ENDPOINT_URL": "https://account.r2.cloudflarestorage.com",
    "R2_ACCESS_KEY_ID": "id",
    "R2_SECRET_ACCESS_KEY": "secret",
}


def production(expression: str, **environment: str) -> Any:
    """An expression's value under the production settings, in a process of its own."""
    code = (
        "import django, json; django.setup(); from django.conf import settings as s; "
        "from django.core.files.storage import default_storage as store; "
        f"print(json.dumps({expression}))"
    )
    done = subprocess.run(  # nosec B603
        [sys.executable, "-c", code],
        cwd=settings.BASE_DIR,
        env={
            "PATH": os.environ["PATH"],
            "DJANGO_SETTINGS_MODULE": "learning_community.settings.production",
            **PRODUCTION,
            **environment,
        },
        capture_output=True,
        text=True,
        check=False,
    )
    if done.returncode:
        raise AssertionError(done.stderr)
    return json.loads(done.stdout.splitlines()[-1])


class ProductionSettingsTests(SimpleTestCase):
    def test_uploads_go_to_r2_when_a_bucket_is_named(self) -> None:
        url, policy = production(
            "[store.url('lesson_videos/a.mp4'), s.CONTENT_SECURITY_POLICY['DIRECTIVES']['media-src']]",
            **R2,
        )
        self.assertEqual(url, "https://media.example.com/lesson_videos/a.mp4")
        self.assertIn("https://media.example.com", policy)

    def test_a_deleted_picture_soon_leaves_the_shared_cache(self) -> None:
        options = production("s.STORAGES['default']['OPTIONS']", **R2)
        self.assertIn("s-maxage=300", options["object_parameters"]["CacheControl"])

    def test_documents_go_through_wagtails_access_check(self) -> None:
        self.assertEqual(production("s.WAGTAILDOCS_SERVE_METHOD", **R2), "serve_view")

    def test_the_body_limit_comes_last(self) -> None:
        # After sign-in is known, and before the CSRF check reads the body.
        name = "learning_community.body_limit.BodyLimitMiddleware"
        self.assertEqual(production("s.MIDDLEWARE")[-1], name)

    def test_uploads_stay_on_the_disk_without_one(self) -> None:
        self.assertEqual(production("store.url('a.png')"), "/media/a.png")

    def test_the_client_address_header_is_trusted_only_when_asked(self) -> None:
        name = "learning_community.real_ip.RealIPMiddleware"
        self.assertNotIn(name, production("s.MIDDLEWARE"))
        self.assertEqual(production("s.MIDDLEWARE", CLIENT_IP_FROM_X_REAL_IP="True")[0], name)

    def test_the_health_check_is_not_sent_to_https(self) -> None:
        # Railway asks over plain HTTP. No database here, so the answer is a 503, not a redirect.
        codes = production(
            "[__import__('django.test', fromlist=['Client']).Client()"
            ".get(p, headers={'host': 'example.com'}).status_code for p in ('/healthz/', '/login/')]",
            DB_HOST="127.0.0.1",
            DB_PORT="1",
        )
        self.assertEqual(codes, [503, 301])


class RealIPTests(SimpleTestCase):
    def address(self, **headers: str) -> str:
        seen: list[str] = []

        def view(request: HttpRequest) -> HttpResponse:
            seen.extend([client_ip(request), AccountAdapter().get_client_ip(request)])
            return HttpResponse()

        with override_settings(
            REST_FRAMEWORK={**settings.REST_FRAMEWORK, "NUM_PROXIES": 1},
        ):
            RealIPMiddleware(view)(RequestFactory(headers=headers).get("/"))
        # allauth has rate limits of its own.
        self.assertEqual(seen[0], seen[1])
        return seen[0]

    def test_the_edges_header_wins_over_what_a_visitor_claims(self) -> None:
        self.assertEqual(
            self.address(**{"x-real-ip": "203.0.113.9", "x-forwarded-for": "1.1.1.1, 100.64.0.2"}),
            "203.0.113.9",
        )

    def test_a_claim_without_the_edges_header_is_ignored(self) -> None:
        self.assertEqual(self.address(**{"x-forwarded-for": "1.1.1.1"}), "127.0.0.1")


class BodyLimitTests(SimpleTestCase):
    def status(self, length: object, *, editor: bool = False) -> int:
        request = RequestFactory().post("/")
        request.META["CONTENT_LENGTH"] = str(length)
        request.user = MagicMock(**{"has_perm.return_value": editor})
        return BodyLimitMiddleware(lambda _: HttpResponse())(request).status_code

    def test_visitors(self) -> None:
        self.assertEqual(self.status(MAX_BODY), 200)
        self.assertEqual(self.status(MAX_BODY + 1), 413)
        self.assertEqual(self.status("nonsense"), 200)

    def test_editors_can_send_a_lesson_video(self) -> None:
        self.assertEqual(self.status(MAX_EDITOR_BODY, editor=True), 200)
        self.assertEqual(self.status(MAX_EDITOR_BODY + 1, editor=True), 413)

    @override_settings(
        MIDDLEWARE=[*settings.MIDDLEWARE, "learning_community.body_limit.BodyLimitMiddleware"]
    )
    def test_refused_before_the_body_is_read(self) -> None:
        # The CSRF check reads the body; it would answer 403.
        client = Client(enforce_csrf_checks=True)
        response = client.post("/accounts/login/", {"a": "b"}, CONTENT_LENGTH=str(MAX_BODY + 1))
        self.assertEqual(response.status_code, 413)


class HealthTests(TestCase):
    def test_answers_when_the_database_does(self) -> None:
        self.assertEqual(self.client.get("/healthz/").status_code, 200)

    def test_503_when_it_does_not(self) -> None:
        with patch(
            "apps.frontend.views.connection.ensure_connection", side_effect=OperationalError
        ):
            self.assertEqual(self.client.get("/healthz/").status_code, 503)


@override_settings(CODE_EXECUTION_ENABLED=False)
class CodeExecutionOffTests(TestCase):
    def test_run_says_so_and_nothing_runs(self) -> None:
        client = APIClient()
        client.force_authenticate(get_user_model().objects.create_user("ada"))
        with patch(EXECUTOR) as executor:
            response = client.post("/api/v1/execute/", {"code": "print(1)"}, format="json")
        self.assertEqual(response.status_code, 503)
        self.assertIn("isn't available on this site yet", response.json()["error"])
        executor.assert_not_called()

    def test_the_service_refuses_too(self) -> None:
        with patch(EXECUTOR) as executor, self.assertRaises(CodeExecutionUnavailable):
            CodeExecutionService.execute_code("print(1)")
        executor.assert_not_called()

    def test_the_site_starts_without_docker(self) -> None:
        with patch("docker.from_env", side_effect=Exception("no Docker")) as docker:
            self.assertEqual(check_docker_availability(None) + check_runner_image(None), [])
        docker.assert_not_called()


class PlaygroundSwitchTests(BuiltAppTestCase):
    def test_on(self) -> None:
        self.assertEqual(self.client.get("/playground/").status_code, 200)
        self.assertNotContains(self.client.get("/"), PLAYGROUND_TAG)
        self.assertContains(self.client.get("/accounts/password/reset/"), 'href="/playground/"')

    @override_settings(PLAYGROUND_ENABLED=False)
    def test_off(self) -> None:
        self.assertEqual(self.client.get("/playground/").status_code, 404)
        self.assertEqual(self.client.get("/api/v1/wagtail/playground/").status_code, 404)
        # Every page of the React app is told, a fallback one included.
        self.assertContains(self.client.get("/"), PLAYGROUND_TAG, count=1)
        self.assertContains(
            self.client.get("/dashboard", headers={"accept": "text/html"}), PLAYGROUND_TAG
        )
        self.assertNotContains(self.client.get("/accounts/password/reset/"), 'href="/playground/"')


class DailyJobsTests(TestCase):
    def test_runs_every_job(self) -> None:
        out = StringIO()
        call_command("run_daily_jobs", stdout=out)
        for job in DAILY_JOBS:
            self.assertIn(f"{job}:", out.getvalue())

    def test_one_failure_does_not_stop_the_rest_but_is_reported(self) -> None:
        ran = []

        def run(job: str, **_: Any) -> None:
            ran.append(job)
            if job == DAILY_JOBS[0]:
                raise RuntimeError("broken")

        with (
            patch("apps.learning.management.commands.run_daily_jobs.call_command", run),
            self.assertLogs("apps.learning.management.commands.run_daily_jobs", "ERROR"),
            self.assertRaisesMessage(CommandError, DAILY_JOBS[0]),
        ):
            call_command("run_daily_jobs", stdout=StringIO())
        self.assertEqual(ran, list(DAILY_JOBS))

    def test_every_job_the_notes_list_is_run(self) -> None:
        notes = Path(settings.BASE_DIR, "CLAUDE.md").read_text(encoding="utf-8")
        listed = notes.split("**Scheduled jobs.**")[1].split("\n- **")[0]
        for job in DAILY_JOBS:
            self.assertIn(f"`manage.py {job}`", listed)
