from django.http import HttpRequest, HttpResponse
from django.shortcuts import render
from django.conf import settings
import os
import json

from wagtail.views import serve as wagtail_serve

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
    if request.method in ('GET', 'HEAD'):
        app = built_react_app()
        if app.status_code == 200:
            return app
    return wagtail_serve(request, 'forum/')
