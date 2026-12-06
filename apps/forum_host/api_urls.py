"""The forum API routes, with guest reading switched on.

`wagtail_forum` is built for public reading: a guest sees exactly the forums
its per-forum rules allow (`wagtail_forum.services.forum_permissions`), so a
forum set to "No access" for guests, or protected by a password, never
appears in any response. Most package views say so themselves by declaring
their own `permission_classes`.

Four read views declare none and inherit the DRF default. In the package's
home project that default is `IsAuthenticatedOrReadOnly`; here it is
`IsAuthenticated` (which the rest of this project's API relies on), so those
four alone were members-only. This module re-mounts them with the permission
the package expects and leaves every other route untouched.

The four are listed by name on purpose. A view the package adds later that
also inherits the default stays members-only until someone reads it and adds
it here; `tests/test_public_reading.py` fails when that list drifts.
"""

from __future__ import annotations

from django.urls import URLPattern, path
from rest_framework.permissions import IsAuthenticatedOrReadOnly
from wagtail_forum.api import urls as package_urls

# Read views that inherit the DRF default permission. Each one filters by the
# package's own visibility rule (`_visible_boards(request=...)`).
GUEST_READABLE_VIEWS: frozenset[str] = frozenset(
    {"BoardListView", "TopicDetailView", "SearchView", "SyncView"}
)

app_name = package_urls.app_name


def _with_guest_reading(pattern: URLPattern) -> URLPattern:
    """Return `pattern`, re-mounted for guest reading if its view is listed."""
    view_class = getattr(pattern.callback, "view_class", None)
    if view_class is None or view_class.__name__ not in GUEST_READABLE_VIEWS:
        return pattern
    initkwargs = dict(getattr(pattern.callback, "view_initkwargs", {}))
    initkwargs["permission_classes"] = [IsAuthenticatedOrReadOnly]
    remounted: URLPattern = path(
        str(pattern.pattern),
        view_class.as_view(**initkwargs),
        name=pattern.name,
    )
    return remounted


urlpatterns: list[URLPattern] = [
    _with_guest_reading(pattern) for pattern in package_urls.urlpatterns
]
