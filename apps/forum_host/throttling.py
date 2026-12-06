"""Rate limiting for the forum API.

``wagtail_forum`` ships no throttling: its docs leave rate limits to the host
project. This module supplies them without subclassing any package view. One
throttle class is installed as a DRF default; it ignores every request outside
the forum API and picks a bucket (a DRF "scope") for each forum request from
the route's name and the HTTP method.

The buckets, with their rates in ``REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']``:

``forum_read``     Any read. Loose: pages poll unread counts and new replies.
``forum_search``   Topic search and the @mention user search. Each one is a
                   full-text or prefix query, far dearer than a plain read.
``forum_light``    One-row toggles: reactions, bookmarks, subscriptions,
                   mark-as-read, votes, blocks and mutes. A user clicks
                   through many of these quickly and none creates content.
``forum_write``    Creating or editing topics, posts and profiles.
``forum_message``  Sending direct messages and starting conversations.
                   Tighter than posts because they reach a person unasked.
``forum_upload``   Image uploads: the largest request bodies the forum takes.
``forum_report``   Reports to moderators. A burst of them is itself abuse.
``forum_unlock``   Password attempts on a protected board. Kept very low so
                   the password cannot be guessed by trial.

Each bucket is counted per user, or per client IP for a guest, so using one
up leaves the others alone.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Optional, cast

from django.core.exceptions import ImproperlyConfigured
from django.http import HttpRequest
from django.urls import Resolver404, ResolverMatch, resolve
from rest_framework.request import Request
from rest_framework.settings import api_settings
from rest_framework.throttling import SimpleRateThrottle

if TYPE_CHECKING:
    # rest_framework.views imports the throttle classes named in settings, so
    # importing it here at runtime would be a circular import.
    from rest_framework.views import APIView

FORUM_URL_NAMESPACE = "wagtail_forum_api"
SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})

READ = "forum_read"
SEARCH = "forum_search"
LIGHT = "forum_light"
WRITE = "forum_write"
MESSAGE = "forum_message"
UPLOAD = "forum_upload"
REPORT = "forum_report"
UNLOCK = "forum_unlock"
ALL_SCOPES = (READ, SEARCH, LIGHT, WRITE, MESSAGE, UPLOAD, REPORT, UNLOCK)

# Route name -> bucket for reads that are not plain reads.
READ_SCOPES: dict[str, str] = {
    "search": SEARCH,
    "user-mention-search": SEARCH,
}

# Route name -> bucket for writes. A write on a route that is not listed
# falls into `forum_write`, so a route the package adds later is limited
# from the start.
WRITE_SCOPES: dict[str, str] = {
    "forum-unlock": UNLOCK,
    "image-upload": UPLOAD,
    "post-report": REPORT,
    "message-report": REPORT,
    "user-message-send": MESSAGE,
    "conversation-list": MESSAGE,
    "conversation-messages": MESSAGE,
    "conversation-participants": MESSAGE,
    "forum-mark-read": LIGHT,
    "forum-mark-all-read": LIGHT,
    "forum-subscription": LIGHT,
    "topic-subscription": LIGHT,
    "topic-bookmark": LIGHT,
    "topic-poll-vote": LIGHT,
    "topic-solution": LIGHT,
    "topic-pin": LIGHT,
    "reaction-toggle": LIGHT,
    "me-collapsed-categories": LIGHT,
    "user-block": LIGHT,
    "user-mute": LIGHT,
    "conversation-participant": LIGHT,
    "notification-mark-read": LIGHT,
    "image-detail": LIGHT,
}


def _forum_match(request: Request | HttpRequest) -> Optional[ResolverMatch]:
    """The request's URL match when it is a forum API route, else None."""
    match = getattr(request, "resolver_match", None)
    if match is None:
        try:
            match = resolve(request.path_info)
        except Resolver404:
            return None
    return match if match.namespace == FORUM_URL_NAMESPACE else None


def forum_scope_for(request: Request | HttpRequest) -> Optional[str]:
    """Return the throttle scope for ``request``, or None for no limit.

    None is returned for every request outside the forum API, so the rest of
    the project's endpoints keep their existing limits.
    """
    match = _forum_match(request)
    if match is None:
        return None
    if request.method in SAFE_METHODS:
        return READ_SCOPES.get(match.url_name or "", READ)
    return WRITE_SCOPES.get(match.url_name or "", WRITE)


class ForumRateThrottle(SimpleRateThrottle):
    """Per-user (per-IP when anonymous) limit on forum API requests."""

    def __init__(self) -> None:
        # The rate depends on the request, so it is resolved in allow_request.
        pass

    def get_cache_key(self, request: Request, view: APIView) -> Optional[str]:
        """Bucket by scope and by user id, or by client IP when signed out."""
        user = getattr(request, "user", None)
        if user is not None and user.is_authenticated:
            ident = f"user:{user.pk}"
        else:
            ident = f"ip:{self.get_ident(request)}"
        return self.cache_format % {"scope": self.scope, "ident": ident}

    def allow_request(self, request: Request, view: APIView) -> bool:
        """Apply the rate for this request's scope; pass non-forum requests."""
        scope = forum_scope_for(request)
        if scope is None:
            return True
        # Read at call time so settings overrides (tests) take effect.
        # The stubs type a rate as a number; it is a string such as '30/min'.
        rate = cast('Optional[str]', api_settings.DEFAULT_THROTTLE_RATES.get(scope))
        if rate is None:
            # A missing rate must not mean "unlimited".
            raise ImproperlyConfigured(
                f"REST_FRAMEWORK['DEFAULT_THROTTLE_RATES'] has no rate for "
                f"the forum scope '{scope}'."
            )
        self.scope = scope
        self.rate = rate
        self.num_requests, self.duration = self.parse_rate(rate)
        return super().allow_request(request, view)
