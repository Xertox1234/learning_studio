"""Refuse a request whose body is too big, before any of it is read."""

from collections.abc import Callable

from django.http import HttpRequest, HttpResponse

MEGABYTE = 1024 * 1024
MAX_BODY = 10 * MEGABYTE
# Lesson videos are uploaded in the Wagtail admin.
MAX_EDITOR_BODY = 64 * MEGABYTE


class BodyLimitMiddleware:
    """Answer 413 to a body over the limit; nginx.conf has the same two limits.

    Not every host has nginx in front. Django writes an uploaded file to the
    disk before any view can check its size, and the CSRF check already reads
    the body. That check runs once every middleware has been entered, so this
    one goes last in MIDDLEWARE, where request.user is known. A body sent
    without a Content-Length is one Django doesn't read at all.
    """

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        try:
            length = int(request.headers.get("content-length") or 0)
        except ValueError:
            length = 0
        if length > MAX_BODY and (
            length > MAX_EDITOR_BODY or not request.user.has_perm("wagtailadmin.access_admin")
        ):
            return HttpResponse(
                "That file is too big.", status=413, content_type="text/plain; charset=utf-8"
            )
        return self.get_response(request)
