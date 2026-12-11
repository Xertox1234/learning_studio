from django.http import HttpRequest, HttpResponse
from django.template.loader import render_to_string
from django.views.decorators.clickjacking import xframe_options_sameorigin
from django.views.decorators.http import require_safe

# The policy of the preview shell (design, "Isolation"). The `sandbox`
# directive gives the document an opaque origin even when someone opens the
# address directly in a tab. The token list must never gain allow-same-origin.
PREVIEW_CSP = (
    "sandbox allow-scripts allow-forms; "
    "default-src 'none'; "
    "script-src 'unsafe-inline' 'unsafe-eval' https:; "
    "style-src 'unsafe-inline' https:; "
    "img-src https: data: blob:; "
    "font-src https: data:; "
    "media-src https: data: blob:; "
    "connect-src https:; "
    "form-action 'none'; "
    "base-uri 'none'; "
    "frame-src 'none'; "
    "frame-ancestors 'self'"
)


@require_safe
@xframe_options_sameorigin
def preview_frame(request: HttpRequest) -> HttpResponse:
    """Serve the fixed shell that renders a project's page inside an iframe.

    Takes no input and puts none in the page: the project arrives later
    through postMessage. The header is written here, and the response is
    marked so django-csp's middleware adds neither the site policy nor its
    report-only twin. A dict given to django-csp's decorator would not
    reproduce this string exactly. The body is rendered without the request,
    so no context processor runs for it.
    """
    response = HttpResponse(render_to_string("projects/preview_frame.html"))
    response["Content-Security-Policy"] = PREVIEW_CSP
    response._csp_exempt = True  # type: ignore[attr-defined]
    response._csp_exempt_ro = True  # type: ignore[attr-defined]
    return response
