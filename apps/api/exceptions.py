"""
The exception handler for every DRF view (REST_FRAMEWORK['EXCEPTION_HANDLER']).
"""

from typing import Any, Optional

from django_ratelimit.exceptions import Ratelimited
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler

from .mixins import RATE_LIMIT_BODY


def api_exception_handler(exc: Exception, context: dict[str, Any]) -> Optional[Response]:
    """DRF's handler, except that a rate-limited request is a 429.

    django-ratelimit raises Ratelimited, a subclass of PermissionDenied, so
    DRF's own handler answers 403, which a client cannot tell from "you may
    not do this".
    """
    if isinstance(exc, Ratelimited):
        return Response(dict(RATE_LIMIT_BODY), status=status.HTTP_429_TOO_MANY_REQUESTS)
    return exception_handler(exc, context)
