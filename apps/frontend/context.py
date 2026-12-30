"""What the server-rendered pages need to know about this site's switches."""

from django.conf import settings
from django.http import HttpRequest


def site_features(request: HttpRequest) -> dict[str, bool]:
    return {"playground_enabled": settings.PLAYGROUND_ENABLED}
