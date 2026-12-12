import json
import os

from django.conf import settings
from django.http import HttpRequest, HttpResponse
from django.shortcuts import render
from wagtail.views import serve as wagtail_serve

from .head_tags import PageHead, head_for_request, with_general_picture, with_head


def react_app_view(request, path=""):
    """
    Serve the React SPA for all frontend routes.
    In development, this proxies to the Vite dev server.
    In production, this serves the built React files.

    This is the catch-all view for the React SPA routing.
    """
    if settings.DEBUG:
        # Development: Proxy to Vite dev server (http://localhost:3000)
        context = {
            "REACT_DEV_SERVER": "http://localhost:3000",
            "path": path,
        }
        return render(request, "frontend/dev_proxy.html", context)
    return built_react_app(request)


def built_react_app(request: HttpRequest, head: PageHead | None = None) -> HttpResponse:
    """
    The built React app's page from settings.REACT_BUILD_DIR, as Vite wrote it,
    or with one page's own title, description and picture when `head` is given.
    A page that names no picture gets the general share picture.

    Vite builds with the base /static/react/ (frontend/vite.config.js), so the
    page already names its files by the addresses Django serves them at.
    """
    react_html_path = os.path.join(settings.REACT_BUILD_DIR, "index.html")

    if os.path.exists(react_html_path):
        with open(react_html_path, "r", encoding="utf-8") as f:
            html_content = f.read()
        if head is not None:
            html_content = with_head(html_content, head)
        html_content = with_general_picture(html_content, request)

        return HttpResponse(html_content, content_type="text/html")
    return HttpResponse(
        "<h1>React App Not Built</h1><p>Please run: cd frontend && npm run build</p>", status=503
    )


def api_status_view(request):
    """
    API endpoint to check backend status
    """
    return HttpResponse(
        json.dumps(
            {
                "status": "ok",
                "version": "1.0.0",
                "mode": "development" if settings.DEBUG else "production",
            }
        ),
        content_type="application/json",
    )


def react_login_view(request):
    """
    Serve the React login page from the built app, in development too: the
    development redirect to the Vite server would drop the query string and
    assumes port 3000.

    It used to render its own template with a separate webpack build of the
    app, which was last built in 2025 and sent no CSRF token. Both are gone.
    """
    return built_react_app(request)


def react_register_view(request):
    """
    Serve the React register page: the same app as every other route.
    """
    return built_react_app(request)


def forum_home_view(request: HttpRequest) -> HttpResponse:
    """
    Serve the React forum at /forum/.

    The forum package's ForumIndex is a Wagtail page with this same address,
    and its template is only a bare list of boards, so without this view
    Django would answer /forum/ with that list instead of the app. Every
    deeper forum address is unknown to Wagtail and reaches the app through
    ReactAppFallbackMiddleware.

    With no build on disk, or for a method other than GET or HEAD, Wagtail
    serves the page as before.
    """
    if request.method in ("GET", "HEAD"):
        app = built_react_app(request)
        if app.status_code == 200:
            return app
    page: HttpResponse = wagtail_serve(request, "forum/")
    return page


def _app_or_wagtail(request: HttpRequest, wagtail_path: str) -> HttpResponse:
    """The React app for a browser's page request; otherwise the Wagtail page."""
    if request.method in ("GET", "HEAD"):
        # A blog post is sent with its own head tags; see head_tags.py.
        app = built_react_app(request, head_for_request(request))
        if app.status_code == 200:
            return app
    page: HttpResponse = wagtail_serve(request, wagtail_path)
    return page


def home_view(request: HttpRequest) -> HttpResponse:
    """
    Serve the React landing page at /.

    Wagtail's home page has this address and an old Bootstrap template, so
    Django never answered 404 here and ReactAppFallbackMiddleware never ran:
    visitors to the front page got the 2025 site. As with /forum/, Wagtail
    still answers when there is no build on disk or for another method.
    """
    return _app_or_wagtail(request, "")


def blog_view(request: HttpRequest, rest: str = "") -> HttpResponse:
    """
    Serve the React blog at /blog/ and below, for the same reason as home_view:
    the Wagtail blog index and its posts live at these addresses.
    """
    return _app_or_wagtail(request, f"blog/{rest}")


def playground_view(request: HttpRequest) -> HttpResponse:
    """
    Serve the React playground at /playground/.

    The address used to render an old Django template. That template still
    answers when there is no build on disk.
    """
    app = built_react_app(request)
    if app.status_code == 200:
        return app
    return render(request, "learning/code_playground_modern.html")
