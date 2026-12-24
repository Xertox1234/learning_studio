"""
Tests for the system check that stops a deployment without Docker.

That learner code never runs outside the Docker executor (CVE-2024-EXEC-001)
is tested in test_rce_vulnerability_fix.py.
"""

from unittest.mock import Mock, patch

from django.core.checks import Error
from django.test import TestCase, override_settings

from apps.api.services.code_execution_service import check_docker_availability


class CodeExecutionSecurityTests(TestCase):
    """Test suite for code execution security fixes."""

    def test_docker_health_check_fails_when_unavailable(self):
        """
        Test that Django system check detects Docker unavailability.

        Security Test: CVE-2024-EXEC-001
        Verifies that the health check properly fails on startup if Docker is down.
        """
        with patch("docker.from_env") as mock_docker:
            mock_docker.side_effect = Exception("Cannot connect to Docker")

            errors = check_docker_availability(app_configs=None)

            # Should return an Error (not Warning)
            self.assertGreater(len(errors), 0)
            self.assertTrue(
                any(isinstance(err, Error) for err in errors),
                "Should return Error when Docker unavailable",
            )

            # Error should mention Docker
            error_messages = " ".join(str(err) for err in errors)
            self.assertIn("Docker", error_messages)

    @override_settings(CODE_EXECUTION_REQUIRE_DOCKER=False)
    def test_docker_optional_mode_shows_warning(self):
        """
        Test that system check shows warning when Docker is optional.

        Security Test: CVE-2024-EXEC-001
        When CODE_EXECUTION_REQUIRE_DOCKER=False, should warn administrators.
        """
        # Even if Docker is available, should warn about the setting

        warnings = check_docker_availability(app_configs=None)

        # Should return a Warning about Docker being optional
        self.assertTrue(
            any("disabled" in str(w).lower() for w in warnings),
            "Should warn when CODE_EXECUTION_REQUIRE_DOCKER is disabled",
        )


class DockerHealthCheckTests(TestCase):
    """Test suite for Docker availability health checks."""

    def test_docker_available_check_passes(self):
        """Test that health check passes when Docker is available."""
        with patch("docker.from_env") as mock_docker:
            # Mock successful Docker connection
            mock_client = Mock()
            mock_client.ping.return_value = True
            mock_docker.return_value = mock_client

            errors = check_docker_availability(app_configs=None)

            # Should return no errors
            self.assertEqual(len([e for e in errors if isinstance(e, Error)]), 0)

    def test_docker_library_not_installed(self):
        """Test that health check fails when docker library is missing."""
        with patch("docker.from_env") as mock_docker:
            mock_docker.side_effect = ImportError("No module named 'docker'")

            errors = check_docker_availability(app_configs=None)

            # Should return error about missing library
            self.assertGreater(len(errors), 0)
            error_messages = " ".join(str(err) for err in errors)
            self.assertIn("install", error_messages.lower())

    @override_settings(CODE_EXECUTION_REQUIRE_DOCKER=True)
    def test_docker_required_setting_enforced(self):
        """Test that CODE_EXECUTION_REQUIRE_DOCKER=True is enforced."""
        with patch("docker.from_env") as mock_docker:
            mock_docker.side_effect = Exception("Docker daemon not running")

            errors = check_docker_availability(app_configs=None)

            # Should return Error (not Warning) when Docker required
            self.assertTrue(
                any(isinstance(err, Error) for err in errors),
                "Should return Error when CODE_EXECUTION_REQUIRE_DOCKER=True",
            )
