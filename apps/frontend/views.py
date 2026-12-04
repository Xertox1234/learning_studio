from django.http import HttpRequest, HttpResponse
from wagtail.contrib.redirects.middleware import get_redirect
from wagtail.contrib.redirects.models import Redirect
from urllib.parse import urlparse
from django.shortcuts import render
from django.conf import settings
from django.views.defaults import page_not_found
import os
import json

def react_app_view(request, path=''):
    """
    Serve the React SPA for all frontend routes.
    In development, this proxies to the Vite dev server.
    In production, this serves the built React files.

    This is the catch-all view for the React SPA routing.
    """
    if settings.DEBUG:
        # Development: Proxy to Vite dev server (http://localhost:3000)
        context = {
            'REACT_DEV_SERVER': 'http://localhost:3000',
            'path': path,
        }
        return render(request, 'frontend/dev_proxy.html', context)
    return built_react_app()


def built_react_app() -> HttpResponse:
    """The built React app from static/react/, with asset paths made static URLs."""
    react_html_path = os.path.join(settings.BASE_DIR, 'static', 'react', 'index.html')

    if os.path.exists(react_html_path):
        with open(react_html_path, 'r', encoding='utf-8') as f:
            html_content = f.read()

        # Update asset paths to work with Django static files
        html_content = html_content.replace('="/assets/', f'="{settings.STATIC_URL}react/assets/')
        html_content = html_content.replace("='/assets/", f"='{settings.STATIC_URL}react/assets/")

        return HttpResponse(html_content, content_type='text/html')
    return HttpResponse(
        '<h1>React App Not Built</h1><p>Please run: cd frontend && npm run build</p>',
        status=503
    )


# First path segments that the React router owns (frontend/src/App.jsx).
# Keep in step with the routes there.
REACT_ROUTES = frozenset({
    'courses', 'blog', 'exercises', 'step-exercises', 'exercise-demo',
    'playground-legacy', 'codemirror-demo', 'minimal-code-demo', 'dashboard',
    'forum', 'messages',
})


def _has_wagtail_redirect(request: HttpRequest) -> bool:
    """Whether Wagtail's RedirectMiddleware would redirect this address.

    The same two lookups the middleware makes: the normalised full path,
    then that path without its query string.
    """
    path = Redirect.normalise_path(request.get_full_path(), decode_unicode=False)
    return (
        get_redirect(request, path) is not None
        or get_redirect(request, urlparse(path).path) is not None
    )


def react_app_or_404(request: HttpRequest, exception: Exception) -> HttpResponse:
    """handler404: serve the React app for an address only React knows.

    React routes (/dashboard, /courses/<slug>, /forum/...) exist only in the
    browser. Without this, opening or reloading one on a server where Django
    answers every request was a 404. Everything else keeps its 404: paths
    outside REACT_ROUTES, requests that do not ask for a page, and paths an
    editor has redirected in Wagtail (the redirect middleware acts only on
    a 404). Django uses handler404 only when DEBUG is off.
    """
    first_segment = request.path.strip('/').split('/', 1)[0]
    if (
        request.method in ('GET', 'HEAD')
        and first_segment in REACT_ROUTES
        and 'text/html' in request.headers.get('Accept', '')
        and not _has_wagtail_redirect(request)
    ):
        return built_react_app()
    return page_not_found(request, exception)


def api_status_view(request):
    """
    API endpoint to check backend status
    """
    return HttpResponse(
        json.dumps({
            'status': 'ok',
            'version': '1.0.0',
            'mode': 'development' if settings.DEBUG else 'production'
        }),
        content_type='application/json'
    )


def react_login_view(request):
    """
    Serve the React login page from the built app, in development too: the
    development redirect to the Vite server would drop the query string and
    assumes port 3000.

    It used to render its own template with a separate webpack build of the
    app, which was last built in 2025 and sent no CSRF token. Both are gone.
    """
    return built_react_app()


def react_register_view(request):
    """
    Serve the React register page: the same app as every other route.
    """
    return built_react_app()