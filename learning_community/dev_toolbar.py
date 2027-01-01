"""When the debug toolbar shows, in development."""

from django.http import HttpRequest


def show_toolbar(request: HttpRequest) -> bool:
    """As the toolbar itself decides, but never over the page the phone app plays sessions in."""
    from debug_toolbar.middleware import show_toolbar as usually

    return request.path != "/practice-session/" and bool(usually(request))
