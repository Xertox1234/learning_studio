"""
Make sure a browser that talks to the API holds a CSRF token.
"""

from typing import Callable

from django.conf import settings
from django.http import HttpRequest, HttpResponse
from django.middleware.csrf import get_token


class ApiCsrfCookieMiddleware:
    """Issue the `csrftoken` cookie to an API client that has none.

    Django sets that cookie only when a template renders a form, which a
    React-only visitor never triggers. Requests that log in by the JWT cookie
    must send the token back in X-CSRFToken
    (apps.api.authentication.JWTCookieAuthentication), so the browser has to
    have one before its first write. Must come after CsrfViewMiddleware,
    which is what writes the cookie once get_token() has been called.
    """

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        # Only when the cookie is missing: get_token() re-sends it and adds
        # Vary: Cookie, which would make every API response uncacheable.
        if request.path.startswith("/api/") and settings.CSRF_COOKIE_NAME not in request.COOKIES:
            get_token(request)
        return self.get_response(request)
