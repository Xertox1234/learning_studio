"""
ASGI config for learning_community project.
Supports both HTTP and WebSocket protocols for real-time functionality.
"""

import os

import django
from channels.auth import AuthMiddlewareStack
from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import AllowedHostsOriginValidator
from django.core.asgi import get_asgi_application
from django.urls import URLPattern

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "learning_community.settings.development")

# Initialize Django ASGI application early
django.setup()

# No WebSocket consumers are registered yet. The previous forum consumers were
# removed with django-machina; the replacement forum package adds its own.
websocket_urlpatterns: list[URLPattern] = []

application = ProtocolTypeRouter(
    {
        # HTTP requests
        "http": get_asgi_application(),
        # WebSocket requests
        "websocket": AllowedHostsOriginValidator(
            AuthMiddlewareStack(URLRouter(websocket_urlpatterns))
        ),
    }
)
