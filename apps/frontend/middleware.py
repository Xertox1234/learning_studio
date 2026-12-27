"""
Serve the React app for addresses that only the React router knows.
"""

from typing import Callable

from django.http import HttpRequest, HttpResponse
from django.utils.cache import patch_vary_headers

from .head_tags import head_for_request
from .views import built_react_app

# First path segments that the React router owns (frontend/src/App.jsx).
# Keep in step with the routes there.
REACT_ROUTES = frozenset(
    {
        "account",
        "courses",
        "blog",
        "exercises",
        "step-exercises",
        "playground-legacy",
        "codemirror-demo",
        "minimal-code-demo",
        "dashboard",
        "forum",
        "practice",
        "projects",
        "subscribe",
        "messages",
        "test",
        "privacy",
        "terms",
        "tutor-demo",
    }
)


class ReactAppFallbackMiddleware:
    """Turn a 404 for a React route into the React app.

    React routes (/dashboard, /courses/<slug>, /forum/...) exist only in the
    browser, so opening or reloading one on a server where Django answers
    every request was a 404. Only a browser asking for a page under
    REACT_ROUTES gets the app; every other 404 is left alone.

    Must be listed above Wagtail's RedirectMiddleware, so that on the way
    out a redirect an editor made is applied first and this only sees the
    404s that are left. Works with DEBUG on or off, which a handler404
    would not.
    """

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        response = self.get_response(request)
        if (
            response.status_code != 404
            or request.method not in ("GET", "HEAD")
            or request.path.strip("/").split("/", 1)[0] not in REACT_ROUTES
        ):
            return response

        # The answer at this address depends on Accept; tell caches so.
        accept = request.headers.get("Accept", "")
        # A public course is sent with its own head tags (head_tags.py). The
        # programs those tags are for often ask for "*/*" or name no type at
        # all, so for such a page that is enough; every other address still
        # needs a client that asks for HTML.
        head = head_for_request(request)
        if "text/html" in accept or (head is not None and (not accept or "*/*" in accept)):
            app = built_react_app(request, head)
            # No build on disk: the 404 is more honest than a 503.
            if app.status_code == 200:
                response = app
        patch_vary_headers(response, ("Accept",))
        return response
