"""
The rate-limit reply shared by django-ratelimit and the DRF exception handler.
"""

from django.http import JsonResponse
from rest_framework import status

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
