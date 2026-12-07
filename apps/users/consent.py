"""Sign-up consent to the Privacy Policy and Terms of Service."""

from __future__ import annotations

import functools
import json
from collections.abc import Callable
from typing import Any

from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response

# The version date printed on /privacy and /terms (frontend/src/pages/legal/content.ts).
# Change both together when the text changes.
LEGAL_POLICY_VERSION = "2026-12-07"

CONSENT_REQUIRED_CODE = "consent_required"
CONSENT_REQUIRED_MESSAGE = "You must accept the Terms of Service and Privacy Policy to sign up."


def is_accepted(value: object) -> bool:
    """Only the JSON boolean ``true`` is acceptance; "true", 1 and None are not."""
    return value is True


def consent_required_response() -> Response:
    return Response(
        {"error": CONSENT_REQUIRED_MESSAGE, "code": CONSENT_REQUIRED_CODE},
        status=status.HTTP_428_PRECONDITION_REQUIRED,
    )


def require_consent(view: Callable[..., Any]) -> Callable[..., Any]:
    """Refuse with 428 unless the JSON body's ``accepted_terms`` is ``true``.

    Stack it ABOVE ``@ratelimit`` (it then runs first), so a refusal does not
    use up the caller's sign-up quota. A body that is not JSON at all is
    passed on: the view answers that with its own 400.
    """

    @functools.wraps(view)
    def wrapped(request: Request, *args: Any, **kwargs: Any) -> Any:
        try:
            body = json.loads(request.body)
        except ValueError:
            return view(request, *args, **kwargs)
        if not isinstance(body, dict) or not is_accepted(body.get("accepted_terms")):
            return consent_required_response()
        return view(request, *args, **kwargs)

    return wrapped
