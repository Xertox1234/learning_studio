"""
Serve the React app for addresses that only the React router knows.
"""

from typing import Callable

from django.http import HttpRequest, HttpResponse

from .views import built_react_app

# First path segments that the React router owns (frontend/src/App.jsx).
# Keep in step with the routes there.
REACT_ROUTES = frozenset({
    'courses', 'blog', 'exercises', 'step-exercises', 'exercise-demo',
    'playground-legacy', 'codemirror-demo', 'minimal-code-demo', 'dashboard',
    'forum', 'messages',
})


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
            response.status_code == 404
            and request.method in ('GET', 'HEAD')
            and request.path.strip('/').split('/', 1)[0] in REACT_ROUTES
            and 'text/html' in request.headers.get('Accept', '')
        ):
            return built_react_app()
        return response
