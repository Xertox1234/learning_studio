"""
Unified code execution service for handling all code execution logic.
"""

import logging
from typing import Any, Dict, List, Optional

from django.conf import settings
from django.core.checks import CheckMessage, Error, Warning, register

from apps.learning.docker_executor import get_code_executor
from apps.learning.exercise_models import PASSING_SCORE

logger = logging.getLogger(__name__)

# The range execute_code clamps its limits into.
MIN_TIME_LIMIT_SECONDS = 1
MAX_TIME_LIMIT_SECONDS = 60
MIN_MEMORY_LIMIT_MB = 64
MAX_MEMORY_LIMIT_MB = 512


@register()
def check_docker_availability(app_configs, **kwargs):
    """
    Django system check to verify Docker is available for code execution.

    This is a security-critical check added to prevent deployment without
    the required Docker infrastructure (CVE-2024-EXEC-001).
    """
    errors: list[CheckMessage] = []

    # Check if Docker requirement is enabled
    require_docker = getattr(settings, "CODE_EXECUTION_REQUIRE_DOCKER", True)

    if not require_docker:
        errors.append(
            Warning(
                "CODE_EXECUTION_REQUIRE_DOCKER is disabled",
                hint="Docker should be required for production environments",
                obj="code_execution",
                id="security.W001",
            )
        )
        return errors

    # Try to connect to Docker
    try:
        import docker

        client = docker.from_env()
        client.ping()
        logger.info("Docker availability check passed")
    except ImportError:
        errors.append(
            Error(
                "Docker Python library is not installed",
                hint="Install docker library: pip install docker",
                obj="code_execution",
                id="security.E001",
            )
        )
    except Exception as e:
        errors.append(
            Error(
                f"Docker is not available: {str(e)}",
                hint="Ensure Docker daemon is running and accessible. "
                "Code execution requires Docker for security.",
                obj="code_execution",
                id="security.E002",
            )
        )

    return errors


class CodeExecutionUnavailable(Exception):
    """Docker could not run the code. Views answer this with a 503."""


class CodeExecutionService:
    """Service for executing code in a secure environment."""

    @staticmethod
    def execute_code(
        code: str,
        test_cases: Optional[List[Dict]] = None,
        time_limit: int = 30,
        memory_limit: int = 256,
        use_cache: bool = True,
        language: str = "python",
    ) -> Dict[str, Any]:
        """
        Execute code in the Docker executor; raise CodeExecutionUnavailable if it cannot.

        Args:
            code: The code to execute
            test_cases: Optional list of test cases to run
            time_limit: Maximum execution time in seconds (clamped to 1-60)
            memory_limit: Maximum memory in MB (clamped to 64-512)
            use_cache: Whether to use cached results
            language: Programming language (currently only 'python' supported)

        Returns:
            Dict containing execution results
        """
        # Clamp both limits into range. Below the floor a run cannot start:
        # Docker refuses a tiny or negative memory limit, which the caller
        # would report as an outage, and a time limit of zero or less ends
        # every run at once.
        time_limit = min(max(int(time_limit), MIN_TIME_LIMIT_SECONDS), MAX_TIME_LIMIT_SECONDS)
        memory_limit = min(max(int(memory_limit), MIN_MEMORY_LIMIT_MB), MAX_MEMORY_LIMIT_MB)

        if "\x00" in code:
            # Docker cannot pass a NUL to the container, and the failure
            # would read as an outage.
            return {
                "success": False,
                "error": "Code cannot contain a NUL character",
                "stdout": "",
                "stderr": "",
                "execution_time": 0,
                "memory_used": 0,
            }

        if not code.strip():
            return {
                "success": False,
                "error": "No code provided",
                "stdout": "",
                "stderr": "",
                "execution_time": 0,
                "memory_used": 0,
            }

        # 🔒 SECURITY: Docker is REQUIRED - no fallback executors
        # All fallback execution methods have been removed for security (CVE-2024-EXEC-001)
        try:
            docker_executor = get_code_executor()
            result = docker_executor.execute_code(
                code=code,
                test_cases=test_cases or [],
                time_limit=time_limit,
                memory_limit=f"{memory_limit}m",
                use_cache=use_cache,
            )

        except Exception as e:
            # 🔒 SECURITY: No fallback - Docker failure means service unavailable
            logger.error(
                f"CODE_EXECUTION_DOCKER_FAILURE: "
                f"Docker executor failed, service unavailable. "
                f"Error: {str(e)[:200]}"
            )

            # Re-raise the exception to be handled by the view layer
            # This will result in a ServiceUnavailable response to the user
            raise CodeExecutionUnavailable(
                "Code execution service unavailable: Docker container system is required "
                "for secure code execution. Please contact support if this persists."
            ) from e

        # The executor also reports its own failures (no image, no daemon,
        # unreadable container output) as a result, not an exception. That is
        # an outage, not the learner's run, and its error text is internal.
        if not result.get("success") and result.get("error_type") == "system":
            # The views log this message with the user; none sends it on.
            raise CodeExecutionUnavailable(
                f"Executor reported a system error: {str(result.get('error', ''))[:200]}"
            )

        # Internal detail: the container's unparsed output can carry the test
        # cases' expected output.
        result.pop("raw_output", None)
        result.pop("traceback", None)
        return result

    @staticmethod
    def execute_with_test_cases(
        code: str, test_cases: List[Dict[str, str]], time_limit: int = 30, memory_limit: int = 256
    ) -> Dict[str, Any]:
        """
        Execute code against a set of test cases for exercise evaluation.

        Args:
            code: Student's code submission
            test_cases: List of test cases with expected outputs
            time_limit: Maximum execution time
            memory_limit: Maximum memory usage

        Returns:
            Dict with test results and score
        """
        # Execute code with test cases
        result = CodeExecutionService.execute_code(
            code=code,
            test_cases=test_cases,
            time_limit=time_limit,
            memory_limit=memory_limit,
            use_cache=False,  # Don't cache student submissions
        )

        # Calculate score based on test results
        test_results = result.get("test_results", [])
        passed_tests = sum(1 for test in test_results if test.get("passed", False))
        total_tests = len(test_results)
        if test_cases:
            score = int((passed_tests / total_tests) * 100) if total_tests > 0 else 0
        else:
            # Nothing to grade against: a run that finishes without an error
            # passes. The executor reports
            # success=True even when the code raised, and writes the
            # traceback to stderr. Warnings go to stderr as well, so look for
            # the traceback and not for any output at all.
            clean_run = bool(
                result.get("success")
            ) and "Traceback (most recent call last)" not in str(result.get("stderr", ""))
            score = 100 if clean_run else 0

        # Add score to result
        result["score"] = score
        result["passed_tests"] = passed_tests
        result["total_tests"] = total_tests
        result["is_correct"] = bool(result.get("success")) and score >= PASSING_SCORE

        return result

    @staticmethod
    def get_docker_status() -> Dict[str, Any]:
        """
        Get Docker system status and information.

        Returns:
            Dict with Docker status information
        """
        try:
            docker_executor = get_code_executor()
            system_info = docker_executor.executor.get_system_info()

            return {
                "docker_available": True,
                "system_info": system_info,
                "executor_type": "docker",
                "languages_supported": ["python"],
            }

        except Exception as e:
            logger.warning(f"Could not get Docker status: {e}")
            return {
                "docker_available": False,
                "error": str(e),
                # There is no other executor: without Docker nothing runs.
                "executor_type": "none",
                "languages_supported": [],
            }
