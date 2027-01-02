import os
from urllib.parse import urlsplit

from django.conf import settings
from django.db import OperationalError, connection
from django.http import Http404, HttpRequest, HttpResponse
from django.shortcuts import render
from django.views.decorators.http import require_safe
from wagtail.views import serve as wagtail_serve

from .head_tags import PageHead, head_for_request, with_general_picture, with_head

# Read by frontend/src/utils/siteFeatures.ts. A tag, because the site's policy allows no
# inline script. Vite's own page never has it, so everything is on in development.
PLAYGROUND_OFF = '<meta name="learning-studio:playground" content="off" />'


# The policy of the page that plays a practice session, which the phone app opens in a web
# view. It works for nothing else: it may be framed by nobody, send no form and fetch from
# nowhere but here. The page a learner's code makes stands in a frame inside it that runs no
# script (frontend/src/practice/pageFrame.ts); 'unsafe-inline' is for the styles in that page.
# {media} is where uploads are, when that is another host.
PRACTICE_SESSION_CSP = (
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data: blob:{media}; media-src 'self'{media}; font-src 'self'; "
    "connect-src 'self'; frame-src 'self'; form-action 'none'; base-uri 'none'; "
    "frame-ancestors 'none'"
)


def healthz(request: HttpRequest) -> HttpResponse:
    """For the host's health check: 200 once the app answers and reaches its database."""
    try:
        connection.ensure_connection()
    except OperationalError:
        return HttpResponse("The database can't be reached", status=503, content_type="text/plain")
    return HttpResponse("ok", content_type="text/plain")


def built_react_app(request: HttpRequest, head: PageHead | None = None) -> HttpResponse:
    """
    The built React app's page from settings.REACT_BUILD_DIR, as Vite wrote it,
    or with one page's own title, description and picture when `head` is given.
    A page that names no picture gets the general share picture.

    Vite builds with the base /static/react/ (frontend/vite.config.js), so the
    page already names its files by the addresses Django serves them at.

    Never stored by a cache: the head tags differ by address and host, and a
    page kept from before a deploy names script files that are gone.
    """
    react_html_path = os.path.join(settings.REACT_BUILD_DIR, "index.html")

    # Opened without asking first whether it exists: a deploy can replace the
    # build between the two, and that has to be a 503, not a 500.
    try:
        with open(react_html_path, "r", encoding="utf-8") as f:
            html_content = f.read()
    except FileNotFoundError:
        response = HttpResponse(
            "<h1>React App Not Built</h1><p>Please run: cd frontend && npm run build</p>",
            status=503,
        )
    else:
        if head is not None:
            html_content = with_head(html_content, head)
        html_content = with_general_picture(html_content, request)
        if not settings.PLAYGROUND_ENABLED:
            html_content = html_content.replace("</head>", f"  {PLAYGROUND_OFF}\n  </head>", 1)
        response = HttpResponse(html_content, content_type="text/html")

    response["Cache-Control"] = "no-store"
    return response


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
    if not settings.PLAYGROUND_ENABLED:
        raise Http404
    app = built_react_app(request)
    if app.status_code == 200:
        return app
    return render(request, "learning/code_playground_modern.html")


@require_safe
def practice_session_page(request: HttpRequest) -> HttpResponse:
    """
    Serve the practice session player at /practice-session/.

    It takes no input and holds nothing about anyone: the app hands it the session and never
    the sign-in. Its policy is written here, and the response is marked so django-csp's
    middleware adds neither the site's policy nor its report-only twin.

    The web view has to ask for it again each time: a page kept from before a deploy names
    script files that are gone.
    """
    try:
        with open(os.path.join(settings.REACT_BUILD_DIR, "practice.html"), encoding="utf-8") as f:
            response = HttpResponse(f.read())
    except FileNotFoundError:
        response = HttpResponse("The player is not built.", status=503, content_type="text/plain")
    media = urlsplit(settings.MEDIA_URL)
    origin = f" {media.scheme}://{media.netloc}" if media.netloc else ""
    response["Content-Security-Policy"] = PRACTICE_SESSION_CSP.format(media=origin)
    response["Cache-Control"] = "no-cache"
    response["Referrer-Policy"] = "no-referrer"
    response._csp_exempt = True  # type: ignore[attr-defined]
    response._csp_exempt_ro = True  # type: ignore[attr-defined]
    return response
