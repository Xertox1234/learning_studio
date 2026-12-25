"""What base.py gives a deployment that sets nothing, and what development changes."""

from __future__ import annotations

import runpy
import subprocess  # nosec B404
import sys
from pathlib import Path
from typing import Any
from unittest.mock import patch

from django.conf import settings
from django.test import SimpleTestCase, override_settings

from learning_community.settings import base, development

UNSET = object()


def base_settings(**environment: Any) -> dict[str, Any]:
    """Run base.py as if only ``environment`` were set: no .env file, no variables."""
    environment = {"SECRET_KEY": "a-key-for-this-test-only", **environment}

    def config(name: str, default: Any = UNSET, cast: Any = None) -> Any:
        value = environment.get(name, default)
        if value is UNSET:
            raise AssertionError(f"{name} has no default")
        return cast(value) if cast else value

    with patch("decouple.config", config):
        return runpy.run_path(str(Path(base.__file__)))


class BaseSettingsDefaultsTests(SimpleTestCase):
    def test_debug_is_off(self) -> None:
        self.assertIs(base_settings()["DEBUG"], False)

    def test_cookies_are_https_only(self) -> None:
        values = base_settings()
        self.assertIs(values["SESSION_COOKIE_SECURE"], True)
        self.assertIs(values["CSRF_COOKIE_SECURE"], True)
        self.assertIs(values["SIMPLE_JWT"]["AUTH_COOKIE_SECURE"], True)

    def test_email_backend_comes_from_the_environment(self) -> None:
        smtp = "django.core.mail.backends.smtp.EmailBackend"
        self.assertEqual(base_settings(EMAIL_BACKEND=smtp)["EMAIL_BACKEND"], smtp)
        self.assertEqual(
            base_settings()["EMAIL_BACKEND"], "django.core.mail.backends.console.EmailBackend"
        )

    def test_passwords_keep_djangos_own_hash(self) -> None:
        self.assertNotIn("PASSWORD_HASHERS", base_settings())


class DevelopmentSettingsTests(SimpleTestCase):
    def test_works_over_plain_http(self) -> None:
        self.assertIs(development.DEBUG, True)
        self.assertIs(development.SESSION_COOKIE_SECURE, False)
        self.assertIs(development.CSRF_COOKIE_SECURE, False)
        self.assertIs(development.SIMPLE_JWT["AUTH_COOKIE_SECURE"], False)

    def test_the_fast_password_hash_is_for_tests_only(self) -> None:
        self.assertEqual(
            settings.PASSWORD_HASHERS, ["django.contrib.auth.hashers.MD5PasswordHasher"]
        )
        # A process of its own, because importing the settings again here would change the lists
        # this one shares with base.py. Its arguments do not contain "test".
        code = (
            "from learning_community.settings import development as d; "
            "print(d.TESTING, hasattr(d, 'PASSWORD_HASHERS'))"
        )
        result = subprocess.run(  # nosec B603
            [sys.executable, "-c", code, "runserver"],
            cwd=settings.BASE_DIR,
            capture_output=True,
            text=True,
            check=True,
        )
        self.assertEqual(result.stdout.split()[-2:], ["False", "False"])


class SentryBeforeSendTests(SimpleTestCase):
    def test_follows_the_settings_in_use(self) -> None:
        event = {"message": "boom"}
        with override_settings(DEBUG=True, TESTING=False):
            self.assertIsNone(base.drop_events_in_debug(event, {}))
        with override_settings(DEBUG=False, TESTING=True):
            self.assertIsNone(base.drop_events_in_debug(event, {}))
        with override_settings(DEBUG=False, TESTING=False):
            self.assertEqual(base.drop_events_in_debug(event, {}), event)
