"""
Common mixins and utilities for API views.
"""

from typing import Any, Sequence

from django.conf import settings
from django.http import JsonResponse
from rest_framework import status
from rest_framework.request import Request
from rest_framework.throttling import BaseThrottle, SimpleRateThrottle


class ApiCallsThrottle(SimpleRateThrottle):
    """
    The general API limit (RATE_LIMIT_SETTINGS['API_CALLS']), per user, or
    per client address for a visitor.

    A DRF throttle runs after authentication, so a user signed in by JWT is
    counted as that user; and `get_ident` reads the client address through
    NUM_PROXIES, so a made-up X-Forwarded-For does not give a fresh bucket.
    """

    scope = "api_calls"

    def get_rate(self) -> str:
        rate: str = settings.RATE_LIMIT_SETTINGS["API_CALLS"]
        return rate

    def get_cache_key(self, request: Request, view: Any) -> str:
        if request.user and request.user.is_authenticated:
            ident = f"user_{request.user.pk}"
        else:
            ident = f"ip_{self.get_ident(request)}"
        return self.cache_format % {"scope": self.scope, "ident": ident}


class RateLimitMixin:
    """Applies the general API limit to a viewset."""

    throttle_classes: Sequence[type[BaseThrottle]] = [ApiCallsThrottle]


RATE_LIMIT_BODY = {
    "error": "Rate limit exceeded",
    "message": "You have made too many requests. Please wait before trying again.",
}
# No Retry-After: the limits differ (per minute for most, per hour for AI
# requests) and django-ratelimit does not say which window was hit.


def ratelimited(request, exception):
    """
    The 429 for a rate-limited request that DRF did not handle.

    django-ratelimit raises Ratelimited, a PermissionDenied, which Django
    answers with 403. RatelimitMiddleware calls this view instead
    (RATELIMIT_VIEW). It is a plain JsonResponse because the middleware
    runs outside DRF, where a DRF Response is never rendered. Inside a DRF
    view the exception goes to apps.api.exceptions.api_exception_handler.
    """
    return JsonResponse(RATE_LIMIT_BODY, status=status.HTTP_429_TOO_MANY_REQUESTS)
