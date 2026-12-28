"""
The code runner: runs a learner's Python in Docker and returns its output.
"""

import logging

from django.conf import settings
from django_ratelimit.decorators import ratelimit
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from ..client_address import client_ip, loggable
from ..services import CodeExecutionService

logger = logging.getLogger(__name__)


def _body_must_be_an_object() -> Response:
    """400 for a JSON body that is a list, a string or a number."""
    return Response(
        {"success": False, "error": "Request body must be a JSON object"},
        status=status.HTTP_400_BAD_REQUEST,
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])  # 🔒 SECURITY FIX: Require authentication
@ratelimit(key="user", rate="10/m", method="POST", block=True)  # 🔒 SECURITY: Rate limit per user
@ratelimit(key="ip", rate="30/m", method="POST", block=True)  # 🔒 SECURITY: Rate limit per IP
def execute_code(request):
    """
    Execute Python code in a secure Docker environment.

    SECURITY NOTE: This endpoint requires authentication and Docker.
    The dangerous exec() fallback has been removed (CVE-2024-EXEC-001).

    Docker is REQUIRED for secure code execution. If Docker is unavailable,
    the service will return 503 Service Unavailable.
    """
    # Outside the try block, so a body that is not valid JSON is a 400 and
    # not swallowed by the blanket handler below.
    data = request.data
    if not isinstance(data, dict):
        return _body_must_be_an_object()

    if not settings.CODE_EXECUTION_ENABLED:
        return Response(
            {"success": False, "error": "Running Python isn't available on this site yet."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    try:
        code = data.get("code", "")

        # Validate input
        if not code or not isinstance(code, str):
            return Response(
                {"success": False, "error": "Valid code string is required"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Only Python can be run. Any other language used to be run as
        # Python, and the resulting errors read as the learner's mistake.
        language = data.get("language") or "python"
        if not isinstance(language, str) or language.lower() not in ("python", "python3", "py"):
            return Response(
                {"success": False, "error": "Only Python code can be run."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Length limit for safety
        if len(code) > 10000:
            return Response(
                {"success": False, "error": "Code exceeds maximum length of 10,000 characters"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # 🔒 SECURITY AUDIT LOG: Track all code execution attempts
        # The address through NUM_PROXIES, not the proxy's; the User-Agent is
        # the client's own text, so control characters are dropped from it.
        logger.info(
            "CODE_EXECUTION_AUDIT: user_id=%s username=%s ip=%s code_length=%s user_agent=%s",
            request.user.id,
            loggable(request.user.username),
            client_ip(request) or "unknown",
            len(code),
            loggable(request.headers.get("user-agent", "unknown")),
        )

        # 🔒 SECURITY: Docker is REQUIRED - no fallback to exec()
        # The exec() fallback was removed due to security vulnerability CVE-2024-EXEC-001
        import time as time_module

        start_time = time_module.time()

        try:
            result = CodeExecutionService.execute_code(
                code=code, test_cases=[], time_limit=5, use_cache=False
            )

            execution_success = result.get("success", False)
            execution_time = time_module.time() - start_time

            # 🔒 SECURITY AUDIT LOG: Log execution result
            logger.info(
                f"CODE_EXECUTION_RESULT: "
                f"user_id={request.user.id} "
                f"success={execution_success} "
                f"execution_time={execution_time:.3f}s "
                f"executor={'docker' if 'from_cache' not in result or not result.get('from_cache') else 'docker_cached'}"
            )

            return Response(result)

        except Exception as docker_error:
            # 🔒 SECURITY: Docker unavailable - return error instead of using exec()
            logger.error(
                f"CODE_EXECUTION_UNAVAILABLE: "
                f"user_id={request.user.id} "
                f"docker_error={str(docker_error)[:200]} "
                f"Service unavailable - exec() fallback has been removed for security"
            )

            return Response(
                {
                    "success": False,
                    "error": "Code execution service temporarily unavailable",
                    "message": "Our secure code execution environment is currently offline. Please try again in a few moments.",
                    "details": "Docker container service is required for secure code execution.",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

    except Exception as e:
        logger.error(f"Code execution error: {e}")
        return Response(
            {"success": False, "error": "Internal server error during code execution"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )
