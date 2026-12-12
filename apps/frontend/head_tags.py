"""
A page's own title, description and picture in the React app's <head>.

The built app is one empty page for every address, so a program that does
not run JavaScript (every link-preview fetcher, some search crawlers) saw
"Learning Studio" and the site's general description whatever was shared.
For a blog post and a course, Django knows better: it fills these tags in
before sending the page.

Every value here comes from the CMS. Each is escaped, and none is ever used
as a regular-expression replacement string.
"""

import logging
import os
import re
from dataclasses import dataclass

from django.conf import settings
from django.http import HttpRequest
from django.utils.html import escape
from wagtail.models import Page

from .page_text import Part, blog_text, course_text, with_text

logger = logging.getLogger(__name__)

SITE_NAME = "Learning Studio"

# Link previews crop to about 1.91:1.
_IMAGE_FILTER = "fill-1200x630"

# One segment after blog/ or courses/, with or without the closing slash.
_ADDRESS = re.compile(r"^/(blog|courses)/([-\w]+)/?$")

_TITLE = re.compile(r"<title>.*?</title>", re.IGNORECASE | re.DOTALL)
# The tags this module writes; the page's own copies are taken out first.
_REPLACED_META = re.compile(
    r"[ \t]*<meta\s+(?:name=\"description\"|"
    r"property=\"og:(?:type|title|description|url|image)\")[^>]*>\n?",
    re.IGNORECASE,
)
_HEAD_END = re.compile(r"</head>", re.IGNORECASE)

# The picture for a page with none of its own: the landing page's hero, made
# for link previews (frontend/public/share.png; Vite copies it into the build).
_SHARE_PICTURE = "share.png"
_OG_IMAGE = 'property="og:image"'


@dataclass(frozen=True)
class PageHead:
    """What one page says about itself. All plain text, not yet escaped."""

    title: str
    description: str
    kind: str  # Open Graph type: "article" or "website"
    url: str
    image_url: str | None = None
    # The page's own words for the root element (page_text.py).
    text: tuple[Part, ...] = ()


def head_for_request(request: HttpRequest) -> PageHead | None:
    """The head for the blog post or course at this address, if there is one.

    Uses the rule the API uses for the page's body (live, public, by slug),
    so head and body always describe the same page. Never raises: a page
    that cannot be described gets the app's general head.
    """
    match = _ADDRESS.match(request.path)
    if match is None:
        return None
    section, slug = match.groups()
    try:
        return _blog_head(request, slug) if section == "blog" else _course_head(request, slug)
    except Exception:
        logger.exception("Could not build head tags for %s", request.path)
        return None


def _blog_head(request: HttpRequest, slug: str) -> PageHead | None:
    from apps.blog.models import BlogPage

    post = (
        BlogPage.objects.live().public().select_related("featured_image").filter(slug=slug).first()
    )
    if post is None:
        return None
    return PageHead(
        title=post.seo_title or post.title,
        description=post.search_description or post.intro,
        kind="article",
        url=_absolute(request, f"/blog/{post.slug}"),
        image_url=_image_url(request, post, post.featured_image),
        text=blog_text(post),
    )


def _course_head(request: HttpRequest, slug: str) -> PageHead | None:
    from apps.blog.models import CoursePage

    course = (
        CoursePage.objects.live().public().select_related("course_image").filter(slug=slug).first()
    )
    if course is None:
        return None
    return PageHead(
        title=course.seo_title or course.title,
        description=course.search_description or course.short_description,
        kind="website",
        url=_absolute(request, f"/courses/{course.slug}"),
        image_url=_image_url(request, course, course.course_image),
        text=course_text(course),
    )


def _absolute(request: HttpRequest, path: str) -> str:
    """A full address at the host this request came to.

    Not the Wagtail site record: the setup command writes localhost:8000
    there, and a server nobody corrected it on would send every preview
    fetcher to localhost. The request's host is one of ALLOWED_HOSTS, and a
    fetcher always arrives at the real one.
    """
    if not path.startswith("/"):
        return path  # already absolute (media on another host)
    return request.build_absolute_uri(path)


def _image_url(request: HttpRequest, page: Page, image: object | None) -> str | None:
    if image is None:
        return None
    try:
        rendition = image.get_rendition(_IMAGE_FILTER)  # type: ignore[attr-defined]
    except Exception:
        # A picture whose file is gone must not cost the page its title.
        logger.warning("No preview picture for page %s", page.pk, exc_info=True)
        return None
    return _absolute(request, rendition.url)


def with_head(html: str, head: PageHead) -> str:
    """The app's page with this page's title, description, picture and words."""
    if _HEAD_END.search(html) is None:
        return html
    html = with_text(html, head.text)

    title = escape(head.title)
    tags = [
        f'<meta name="description" content="{escape(head.description)}" />',
        f'<meta property="og:type" content="{escape(head.kind)}" />',
        f'<meta property="og:title" content="{title}" />',
        f'<meta property="og:description" content="{escape(head.description)}" />',
        f'<meta property="og:url" content="{escape(head.url)}" />',
    ]
    if head.image_url:
        tags.append(f'<meta property="og:image" content="{escape(head.image_url)}" />')
    title_tag = f"<title>{title} | {SITE_NAME}</title>"

    # Function replacements throughout: a replacement *string* would read a
    # backslash in an editor's title as a group reference.
    html = _REPLACED_META.sub("", html)
    html, swapped = _TITLE.subn(lambda _m: title_tag, html, count=1)
    if not swapped:
        tags.insert(0, title_tag)
    # </head> sits two spaces in; the tags go four in, like their neighbours.
    block = "  " + "\n    ".join(tags) + "\n  "
    return _HEAD_END.sub(lambda m: block + m.group(0), html, count=1)


def with_general_picture(html: str, request: HttpRequest) -> str:
    """The app's page with the general share picture, if it names no picture.

    A post or course with its own picture keeps it. A build made before the
    picture existed gets no tag, not the address of a file that is not there.
    """
    if _OG_IMAGE in html or _HEAD_END.search(html) is None:
        return html
    if not os.path.exists(os.path.join(settings.REACT_BUILD_DIR, _SHARE_PICTURE)):
        return html
    # The address Django serves the build at, like the page's own files.
    address = _absolute(request, f"{settings.STATIC_URL}react/{_SHARE_PICTURE}")
    tag = f'  <meta property="og:image" content="{escape(address)}" />\n  '
    return _HEAD_END.sub(lambda m: tag + m.group(0), html, count=1)
