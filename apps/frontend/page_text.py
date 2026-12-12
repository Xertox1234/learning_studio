"""
A blog post's or a course's own words, as plain HTML inside the app's page.

The built app is an empty <div id="root"> until its script runs, so a
program that reads HTML without running it (many search and AI crawlers)
found a title and a description (head_tags.py) but not one sentence of the
page. Django knows the sentences: it writes them into the root element, and
React replaces them with the real page when it starts.

Every value here comes from the CMS, so nothing an editor typed is passed
through as HTML. A page is reduced to (tag, text) pairs, the tags are this
module's own short list, and the text is escaped where it is written out.
Rich text is reduced to its words; an embed block (raw HTML) is left out.
"""

import re
from html import unescape
from typing import Any, Iterable

from django.utils.html import escape, strip_tags

# One piece of a page: a tag from _TAGS and the plain text inside it.
Part = tuple[str, str]

_TAGS = frozenset({"h1", "h2", "p", "pre", "blockquote"})

# The class hides the copy from sight (frontend/src/styles/index.css): a person
# sees the app, as before, not a flash of bare text ahead of it.
_OPEN = '<article class="page-copy">'
_CLOSE = "</article>"

# The root element exactly as Vite writes it. Anything else is left alone.
_EMPTY_ROOT = re.compile(r'(<div id="root">)(</div>)')

# Where rich text starts a new line.
_LINE_END = re.compile(r"</(?:p|li|h[1-6]|div|blockquote)>|<br\s*/?>", re.IGNORECASE)


def rich_text_lines(source: Any) -> list[str]:
    """The words of a rich-text value, one entry per paragraph or list item.

    The tags are dropped, not trusted: what is left is text and is escaped
    again when written out, so `&lt;script&gt;` in a post stays text.
    """
    html = getattr(source, "source", source)
    if not isinstance(html, str) or not html:
        return []
    text = unescape(strip_tags(_LINE_END.sub("\n", html)))
    return [" ".join(line.split()) for line in text.split("\n") if line.strip()]


def _paragraphs(source: Any) -> list[Part]:
    return [("p", line) for line in rich_text_lines(source)]


def _plain(tag: str, value: Any) -> list[Part]:
    text = value.strip() if isinstance(value, str) else ""
    return [(tag, text)] if text else []


def _blog_block(kind: str, value: Any) -> list[Part]:
    if kind == "heading":
        return _plain("h2", value)
    if kind == "paragraph":
        return _paragraphs(value)
    if kind == "code":
        # Only blank lines are trimmed: the first line's indentation is code.
        code = value.get("code")
        code = code.strip("\n") if isinstance(code, str) else ""
        shown: list[Part] = [("pre", code)] if code.strip() else []
        return shown + _plain("p", value.get("caption"))
    if kind == "quote":
        return _plain("blockquote", value.get("text")) + _plain("p", value.get("attribute_name"))
    if kind == "callout":
        return _plain("p", value.get("title")) + _paragraphs(value.get("text"))
    # A picture has no words, and an embed is raw HTML: both are left out.
    return []


def blog_text(post: Any) -> tuple[Part, ...]:
    """A blog post: its title, its intro and the words of its body."""
    parts = _plain("h1", post.title) + _plain("p", post.intro)
    for block in post.body:
        parts += _blog_block(block.block_type, block.value)
    return tuple(parts)


def course_text(course: Any) -> tuple[Part, ...]:
    """A course: its title and its two descriptions."""
    return tuple(
        _plain("h1", course.title)
        + _plain("p", course.short_description)
        + _paragraphs(course.detailed_description)
    )


def as_html(parts: Iterable[Part]) -> str:
    """The parts as HTML, every text escaped. Empty when there are none."""
    body = "".join(f"<{tag}>{escape(text)}</{tag}>" for tag, text in parts if tag in _TAGS and text)
    return f"{_OPEN}{body}{_CLOSE}" if body else ""


def with_text(html: str, parts: Iterable[Part]) -> str:
    """The app's page with these parts inside its root element.

    A page whose root element is not the empty one Vite writes is returned
    unchanged.
    """
    copy = as_html(parts)
    if not copy:
        return html
    # A function, not a replacement string: a backslash in a post would be
    # read as a group reference.
    return _EMPTY_ROOT.sub(lambda m: m.group(1) + copy + m.group(2), html, count=1)
