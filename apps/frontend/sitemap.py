"""
/sitemap.xml and /robots.txt: how a crawler finds the public pages.

The React app's page holds no links until its script runs, so a crawler that
does not run it could not get from the front page to a single blog post or
course. The sitemap lists them, and robots.txt says where the sitemap is.

Addresses are the React app's (/blog/<slug>, /courses/<slug>), the ones
head_tags.py writes as og:url, at the host the request came to. Wagtail's own
sitemap would list the page tree's addresses at the host in the Site record,
which the setup command sets to localhost:8000.
"""

from datetime import datetime

from django.http import HttpRequest, HttpResponse
from django.utils.html import escape
from django.views.decorators.http import require_safe

# The sitemap protocol's limit for one file.
_MAX_ADDRESSES = 50_000

# Public pages that are not in the CMS (frontend/src/App.jsx).
_FIXED = ("/", "/courses", "/blog")


def _entries() -> list[tuple[str, datetime | None]]:
    from apps.blog.models import BlogPage, CoursePage

    entries: list[tuple[str, datetime | None]] = [(path, None) for path in _FIXED]
    for model, section in ((CoursePage, "courses"), (BlogPage, "blog")):
        # The rule head_tags.py and the API use: live and public.
        pages = model.objects.live().public().order_by("-last_published_at", "pk")
        for slug, changed in pages.values_list("slug", "last_published_at"):
            entries.append((f"/{section}/{slug}", changed))
    return entries[:_MAX_ADDRESSES]


@require_safe
def sitemap_view(request: HttpRequest) -> HttpResponse:
    """The front page, the two lists and every public post and course, for crawlers."""
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    for path, changed in _entries():
        # A slug is letters, digits, hyphens and underscores, but it is still
        # an editor's text: escaped like every other value from the CMS.
        entry = f"<loc>{escape(request.build_absolute_uri(path))}</loc>"
        if changed is not None:
            entry += f"<lastmod>{changed.date().isoformat()}</lastmod>"
        lines.append(f"  <url>{entry}</url>")
    lines.append("</urlset>")
    return HttpResponse("\n".join(lines) + "\n", content_type="application/xml")


@require_safe
def robots_view(request: HttpRequest) -> HttpResponse:
    """Nothing is closed to crawlers (as before, when there was no file);
    the one thing this adds is where the sitemap is."""
    sitemap = request.build_absolute_uri("/sitemap.xml")
    return HttpResponse(
        f"User-agent: *\nDisallow:\n\nSitemap: {sitemap}\n", content_type="text/plain"
    )
