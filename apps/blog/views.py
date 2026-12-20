from django.http import HttpRequest, HttpResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.clickjacking import xframe_options_sameorigin
from django.views.decorators.http import require_safe

from apps.blog.models import ConceptLesson

# The policy of a concept lesson's frame. A lesson is one self-contained file:
# its scripts, styles, fonts and narration are all inline, and it fetches
# nothing. The `sandbox` directive gives it an opaque origin even when the
# address is opened in a tab, so it cannot read this site's cookies or call
# its API; `connect-src 'none'` keeps it offline. The token list must never
# gain allow-same-origin. 'unsafe-eval' is there because the lesson compiles
# its try-it checks with `new Function`.
CONCEPT_FRAME_CSP = (
    "sandbox allow-scripts; "
    "default-src 'none'; "
    "script-src 'unsafe-inline' 'unsafe-eval'; "
    "style-src 'unsafe-inline'; "
    "img-src data: blob:; "
    "font-src data:; "
    "media-src data: blob:; "
    "connect-src 'none'; "
    "form-action 'none'; "
    "base-uri 'none'; "
    "frame-src 'none'; "
    "frame-ancestors 'self'"
)


@require_safe
@xframe_options_sameorigin
def concept_frame(request: HttpRequest, slug: str) -> HttpResponse:
    """Serve a concept lesson's HTML for the step player's iframe.

    Lesson pages are public, so this is too. The header is written here and
    the response is marked so django-csp's middleware adds neither the site
    policy nor its report-only twin.
    """
    lesson = get_object_or_404(ConceptLesson, slug=slug)
    response = HttpResponse(lesson.html, content_type="text/html; charset=utf-8")
    response["Content-Security-Policy"] = CONCEPT_FRAME_CSP
    response["Cache-Control"] = "public, max-age=3600"
    response["Referrer-Policy"] = "no-referrer"
    response._csp_exempt = True  # type: ignore[attr-defined]
    response._csp_exempt_ro = True  # type: ignore[attr-defined]
    return response
