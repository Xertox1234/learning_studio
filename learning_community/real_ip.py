"""The client's address on a host whose edge gives it in X-Real-IP (Railway)."""

from collections.abc import Callable

from django.http import HttpRequest, HttpResponse


class RealIPMiddleware:
    """Make X-Forwarded-For hold only the address in X-Real-IP.

    Every rate limit and the audit log read X-Forwarded-For through NUM_PROXIES
    (apps/api/client_address.py, and DRF's own throttles), so this one place
    settles it for all of them. Use it only behind an edge that overwrites
    X-Real-IP on every request: the setting CLIENT_IP_FROM_X_REAL_IP.
    """

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        address = request.headers.get("x-real-ip", "").strip()
        if address:
            request.META["HTTP_X_FORWARDED_FOR"] = address
        else:
            # Not through the edge, so what it claims about itself counts for nothing.
            request.META.pop("HTTP_X_FORWARDED_FOR", None)
        # request.headers is a copy made when it was first read, above; DRF's throttles read
        # it, so it has to be made again.
        request.__dict__.pop("headers", None)
        return self.get_response(request)
