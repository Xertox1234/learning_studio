from __future__ import annotations

import logging
from typing import Any, Dict, Optional
from urllib.parse import urlsplit

import bleach
from django.http import HttpRequest
from wagtail.rich_text import expand_db_html

try:
    from wagtail.images.models import Image
except Exception:  # pragma: no cover - allow imports to resolve in docs/static checks
    Image = None

logger = logging.getLogger(__name__)


# Editor-safe RichText sanitization (CodeMirror-friendly)
ALLOWED_TAGS = list(bleach.sanitizer.ALLOWED_TAGS) + [
    "p",
    # Wagtail wraps an embed in one.
    "div",
    "br",
    "pre",
    "code",
    "blockquote",
    "hr",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "ul",
    "ol",
    "li",
    "strong",
    "em",
    "span",
    "img",
    "iframe",
]

ALLOWED_ATTRIBUTES = {
    **bleach.sanitizer.ALLOWED_ATTRIBUTES,
    "a": ["href", "title", "rel", "target"],
    "span": ["class"],
    "p": ["class"],
    "code": ["class"],
    "pre": ["class"],
    "img": ["src", "alt", "title", "width", "height"],
    "iframe": lambda tag, name, value: _allow_iframe_attribute(name, value),
}

# http, https and mailto. Not data: an SVG in a data: image can draw a fake form.
ALLOWED_PROTOCOLS = list(bleach.sanitizer.ALLOWED_PROTOCOLS)

# Video players an iframe may load: the hosts Wagtail's oEmbed finder returns
# for YouTube and Vimeo, plus YouTube's no-cookie host. Matched exactly, never
# as a suffix. The production CSP's frame-src is a second guard, not the only
# one: development sends no CSP, and other API clients may not apply it.
ALLOWED_IFRAME_HOSTS = frozenset(
    {
        "www.youtube.com",
        "www.youtube-nocookie.com",
        "player.vimeo.com",
    }
)
_IFRAME_ATTRIBUTES = frozenset({"width", "height", "allow", "allowfullscreen", "frameborder"})


def is_allowed_iframe_src(src: str) -> bool:
    """Return True if an iframe may load ``src``: https, an allowed host, no
    port and no user info."""
    try:
        parsed = urlsplit(src.strip())
        port = parsed.port
    except ValueError:
        return False
    return (
        parsed.scheme == "https"
        and parsed.hostname in ALLOWED_IFRAME_HOSTS
        and port is None
        and parsed.username is None
        and parsed.password is None
    )


def _allow_iframe_attribute(name: str, value: str) -> bool:
    # bleach drops an attribute this returns False for; an iframe whose src is
    # dropped stays as an empty frame that loads nothing.
    if name == "src":
        return is_allowed_iframe_src(value)
    return name in _IFRAME_ATTRIBUTES


def sanitize_rich_text(html: Optional[str]) -> str:
    """Sanitize RichText/HTML using a safe allowlist. Keeps code/pre tags.
    Do NOT use this for code-bearing fields or templates.
    """
    if not html:
        return ""
    cleaned: str = bleach.clean(
        html,
        tags=ALLOWED_TAGS,
        attributes=ALLOWED_ATTRIBUTES,
        protocols=ALLOWED_PROTOCOLS,
        strip=False,
    )
    return cleaned


def rich_text_field(html: Optional[str]) -> str:
    """A RichTextField as clean HTML.

    The field holds Wagtail's stored format, whose page links and embeds must be
    expanded first. A RichTextBlock's value expands itself: give its str() to
    sanitize_rich_text instead.
    """
    return sanitize_rich_text(expand_db_html(html or ""))


def absolute_media_url(request: HttpRequest, url: Optional[str]) -> Optional[str]:
    if not url:
        return None
    # Build absolute URL for frontend clients and CDNs
    try:
        return request.build_absolute_uri(url)
    except Exception:
        return url


def serialize_image(image: Any, request: HttpRequest) -> Optional[Dict[str, Any]]:
    """Return image info with standard renditions and absolute URLs.
    Safe to call with None.
    """
    if not image:
        return None
    try:
        # Standard renditions
        rendition_specs = {
            "thumb": "fill-400x300",
            "medium": "fill-800x600",
            "large": "fill-1600x900",
        }
        renditions: Dict[str, Dict[str, Any]] = {}
        for key, spec in rendition_specs.items():
            try:
                r = image.get_rendition(spec)
                renditions[key] = {
                    "url": absolute_media_url(request, r.url),
                    "width": getattr(r, "width", None),
                    "height": getattr(r, "height", None),
                }
            except Exception as e:
                logger.warning(
                    f"Could not get the {key} rendition of image {getattr(image, 'id', None)}: {e}"
                )
                continue
        image_file = getattr(image, "file", None)
        return {
            "id": getattr(image, "id", None),
            "title": getattr(image, "title", ""),
            "original": absolute_media_url(request, image_file.url if image_file else None),
            "renditions": renditions,
        }
    except Exception:
        return None
