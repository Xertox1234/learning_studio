"""
Common mixins and utilities for API views.
"""

from django.conf import settings
from django.http import JsonResponse
from django.utils.decorators import method_decorator
from django_ratelimit.decorators import ratelimit
from rest_framework import status


def get_client_ip(request):
    """Get the client's IP address from the request."""
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        ip = x_forwarded_for.split(',')[0]
    else:
        ip = request.META.get('REMOTE_ADDR')
    return ip


def get_user_or_ip(request):
    """Get user ID if authenticated, otherwise use IP address for rate limiting."""
    if request.user.is_authenticated:
        return f"user_{request.user.id}"
    return f"ip_{get_client_ip(request)}"


class RateLimitMixin:
    """
    Mixin to add rate limiting to ViewSets.
    Apply different rate limits based on action type.
    """
    
    @method_decorator(ratelimit(
        key=get_user_or_ip, 
        rate=settings.RATE_LIMIT_SETTINGS['API_CALLS'], 
        method=['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], 
        block=True
    ))
    def dispatch(self, request, *args, **kwargs):
        return super().dispatch(request, *args, **kwargs)


RATE_LIMIT_BODY = {
    'error': 'Rate limit exceeded',
    'message': 'You have made too many requests. Please wait before trying again.',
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