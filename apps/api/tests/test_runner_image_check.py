"""Tests for the system check that warns when the code runner image is missing."""

import os
import subprocess  # nosec B404  # fixed argv below, no shell
import sys
from unittest.mock import patch

from django.conf import settings
from django.core.checks import WARNING, CheckMessage
from django.test import SimpleTestCase, override_settings

import docker
from apps.api.checks import check_runner_image
from apps.learning.docker_executor import DockerCodeExecutor


class RunnerImageCheckTests(SimpleTestCase):
    def setUp(self) -> None:
        patcher = patch("docker.from_env")
        self.from_env = patcher.start()
        self.addCleanup(patcher.stop)
        self.images = self.from_env.return_value.images

    def assert_one_warning(self, messages: list[CheckMessage], check_id: str) -> str:
        """Exactly one message, too mild to stop a command; returns its text."""
        self.assertEqual([message.id for message in messages], [check_id])
        self.assertEqual(messages[0].level, WARNING)
        self.assertFalse(messages[0].is_serious())
        return str(messages[0])

    def test_the_image_is_there(self) -> None:
        self.assertEqual(check_runner_image(app_configs=None), [])
        self.images.get.assert_called_once_with(DockerCodeExecutor.image_reference())

    def test_a_missing_image_is_a_warning(self) -> None:
        self.images.get.side_effect = docker.errors.ImageNotFound("No such image")

        text = self.assert_one_warning(check_runner_image(app_configs=None), "code_execution.W001")

        self.assertIn(DockerCodeExecutor.image_reference(), text)
        self.assertIn("docker/python-executor/build.sh", text)
        self.images.pull.assert_not_called()
        self.images.build.assert_not_called()

    def test_a_refused_lookup_does_not_say_missing(self) -> None:
        self.images.get.side_effect = docker.errors.APIError("403 Forbidden")

        text = self.assert_one_warning(check_runner_image(app_configs=None), "code_execution.W002")

        self.assertIn("403 Forbidden", text)

    def test_docker_down_is_a_warning_here(self) -> None:
        self.from_env.side_effect = docker.errors.DockerException("daemon not running")

        self.assert_one_warning(check_runner_image(app_configs=None), "code_execution.W002")

    def test_unreadable_image_sources_do_not_break_the_check(self) -> None:
        with patch.object(DockerCodeExecutor, "image_reference", side_effect=OSError("no file")):
            messages = check_runner_image(app_configs=None)

        self.assert_one_warning(messages, "code_execution.W002")

    @override_settings(CODE_EXECUTION_REQUIRE_DOCKER=False)
    def test_nothing_is_asked_when_docker_is_not_required(self) -> None:
        self.assertEqual(check_runner_image(app_configs=None), [])
        self.from_env.assert_not_called()


class RunnerImageCheckRegistrationTests(SimpleTestCase):
    def test_the_check_is_registered_when_django_starts(self) -> None:
        """
        `manage.py check` runs only the checks registered before the URLs load.

        In a new process, because importing this module registers the check.
        """
        script = (
            "import django; django.setup()\n"
            "from django.core.checks.registry import registry\n"
            "names = [check.__name__ for check in registry.get_checks()]\n"
            "raise SystemExit(0 if 'check_runner_image' in names else 'not registered')\n"
        )
        result = subprocess.run(  # nosec B603  # fixed argv, no shell
            [sys.executable, "-c", script],
            cwd=settings.BASE_DIR,
            env=dict(os.environ),
            capture_output=True,
            text=True,
        )

        self.assertEqual(result.returncode, 0, result.stderr[-2000:])
