"""
The client's address, read the way DRF's throttles read it.

Behind a reverse proxy, REMOTE_ADDR is the proxy's address, so every
learner shares it. DRF's `get_ident` takes the address NUM_PROXIES entries
from the end of X-Forwarded-For (or REMOTE_ADDR when NUM_PROXIES is 0), so a
client cannot choose its own address by sending the header.

`client_ip` is also django-ratelimit's RATELIMIT_IP_META_KEY, so
`@ratelimit(key="ip")` counts the same address the throttles and the audit
log use.
"""

import ipaddress
from typing import cast

from django.http import HttpRequest
from rest_framework.request import Request
from rest_framework.throttling import BaseThrottle

# Longest User-Agent kept in a log line.
MAX_LOGGED_USER_AGENT = 100


def client_ip(request: HttpRequest | Request) -> str:
    """
    The client's IP address, through NUM_PROXIES.

    Falls back to REMOTE_ADDR when the forwarded value is not an IP address
    (a malformed header), because django-ratelimit builds a network from it
    and would otherwise answer 500.
    """
    remote_addr = str(request.META.get("REMOTE_ADDR") or "")
    # get_ident reads only request.META and request.headers, which both request types carry.
    ident = str(BaseThrottle().get_ident(cast(Request, request)) or "").strip()
    try:
        ipaddress.ip_address(ident)
    except ValueError:
        return remote_addr
    return ident


def loggable(text: object, limit: int = MAX_LOGGED_USER_AGENT) -> str:
    """
    Text a client sent, safe to put in one log line.

    Drops control characters (a newline would start a forged log line) and
    keeps at most `limit` characters.
    """
    return "".join(ch for ch in str(text) if ch.isprintable())[:limit]
