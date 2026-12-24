"""
Template filters for blog content rendering.
"""

import logging
from typing import Optional

from django import template

register = template.Library()
logger = logging.getLogger(__name__)


@register.filter(name="truncate_html")
def truncate_html(value: Optional[str], length: int = 100) -> str:
    """
    Truncate HTML content while preserving tags.

    This is useful for previews and excerpts.

    Args:
        value (str): HTML content
        length (int): Maximum length in characters

    Returns:
        str: Truncated HTML
    """
    if not value:
        return ""

    # Strip HTML tags for length calculation
    from django.utils.html import strip_tags

    text = strip_tags(value)

    if len(text) <= length:
        return value

    # Truncate and add ellipsis
    truncated = text[:length].rsplit(" ", 1)[0] + "..."
    return truncated
