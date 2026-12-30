"""The production Content Security Policy (django-csp 4).

Kept apart from production.py so tests can check it without loading the
production settings. django-csp 4 reads one CONTENT_SECURITY_POLICY dict;
the old CSP_* names are ignored.
"""

from collections.abc import Iterable
from typing import Any

# The server-rendered pages (templates/base/base.html: the Wagtail blog and
# home pages, the allauth account pages) load Bootstrap, its icons, Chart.js
# and htmx from public CDNs. Each file is listed by its full path, never the
# bare host: jsdelivr and unpkg serve every npm package, so allowing the host
# would let injected markup load any script from them.
JSDELIVR = "https://cdn.jsdelivr.net/npm"

CDN_STYLESHEETS = (
    f"{JSDELIVR}/bootswatch@5.3.2/dist/darkly/bootstrap.min.css",
    f"{JSDELIVR}/bootstrap@5.3.2/dist/css/bootstrap.min.css",
    f"{JSDELIVR}/bootstrap-icons@1.11.1/font/bootstrap-icons.css",
)
# A path ending in "/" matches everything below it: the icon font files.
CDN_FONTS = (f"{JSDELIVR}/bootstrap-icons@1.11.1/font/fonts/",)
CDN_SCRIPTS = (
    f"{JSDELIVR}/bootstrap@5.3.2/dist/js/bootstrap.bundle.min.js",
    f"{JSDELIVR}/chart.js",
    # unpkg redirects this to the file itself; after a redirect the browser
    # checks only the host, so the redirect still loads.
    "https://unpkg.com/htmx.org@1.9.8",
)
FRAME_SOURCES = (
    "https://www.youtube.com",
    "https://www.youtube-nocookie.com",
    "https://player.vimeo.com",
)


def production_policy(connect_origins: Iterable[str], media_origin: str = "") -> dict[str, Any]:
    """Return the CONTENT_SECURITY_POLICY setting for production.

    media_origin is where uploaded files are when they are not on this server
    (https://media.example.com). Only pictures, films and sound load from it.

    Inline scripts and on* attributes stay blocked: script-src never gets
    'unsafe-inline', 'unsafe-hashes' or 'unsafe-eval', because the same
    policy guards the pages that render user-written HTML.
    """
    media = (media_origin,) if media_origin else ()
    return {
        "DIRECTIVES": {
            "default-src": ("'self'",),
            "script-src": ("'self'",) + CDN_SCRIPTS,
            "style-src": (
                "'self'",
                "'unsafe-inline'",
                "https://fonts.googleapis.com",
            )
            + CDN_STYLESHEETS,
            # Every image the site serves is its own (static, media, renditions).
            # The one outside host is Gravatar, which the Wagtail admin uses for a
            # user with no uploaded avatar. The forum shows no outside image while
            # WAGTAILFORUM_ALLOW_EMBED_BLOCKS and WAGTAILFORUM_LINK_PREVIEW_FETCHER
            # are unset; turning embeds on needs the providers' thumbnail hosts here.
            "img-src": ("'self'", "data:", "blob:", "https://www.gravatar.com") + media,
            "media-src": ("'self'",) + media,
            "font-src": ("'self'", "data:", "https://fonts.gstatic.com") + CDN_FONTS,
            "connect-src": ("'self'",) + tuple(connect_origins),
            # Video players: the forum's two player hosts, plus www.youtube.com,
            # which Wagtail's oEmbed finder returns for YouTube embeds in rich
            # text. Matches ALLOWED_IFRAME_HOSTS in
            # apps/api/content_serializers/common.py.
            "frame-src": ("'self'",) + FRAME_SOURCES,
            "frame-ancestors": ("'none'",),
            "object-src": ("'none'",),
            "base-uri": ("'self'",),
        },
    }
