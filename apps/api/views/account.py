"""
The signed-in learner's own account: email address, password, deletion.

Each of the three asks for the current password again, so that a browser left
signed in is not enough to take an account over or to delete it. A wrong
one counts towards the sign-in lockout, or these routes would be a way to guess
passwords round it.

A refusal is ``{"errors": {field: message}}``, with the field ``form`` when it
is about no single field. It is a 400 and never a 401, which the website reads
as an ended session.
"""

import logging
from typing import Any

import stripe
from allauth.account.models import EmailAddress
from django.conf import settings
from django.contrib.auth import SESSION_KEY
from django.contrib.auth import logout as end_session
from django.contrib.auth import update_session_auth_hash
from django.contrib.auth.hashers import check_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ImproperlyConfigured, ValidationError
from django_ratelimit.decorators import ratelimit
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from apps.api.request_user import signed_in_user
from apps.api.views.auth import AccountLocked
from apps.billing.deletion import DEAD_STATUSES
from apps.billing.models import Subscription
from apps.users import account as rules
from apps.users import login_lockout
from apps.users.models import User

logger = logging.getLogger(__name__)

EMAIL_TAKEN = "This address can't be used. Choose another one."
MAIL_FAILED = "We could not send the email. Please try again later."


def _refuse(field: str, message: str, code: int = status.HTTP_400_BAD_REQUEST) -> Response:
    return Response({"errors": {field: message}}, status=code)


def _text(request: Request, name: str) -> str:
    """A text field of the JSON body, as typed; "" when it is missing or not text."""
    value = request.data.get(name) if hasattr(request.data, "get") else None
    return value if isinstance(value, str) else ""


def _refuse_wrong_password(request: Request) -> Response | None:
    """The refusal for a missing or wrong ``current_password``, else None."""
    user = signed_in_user(request)
    typed = _text(request, "current_password")
    if not typed:
        return _refuse("current_password", "Enter your current password.")
    key = login_lockout.account_key(user, "")
    seconds = login_lockout.seconds_locked(key)
    if seconds:
        raise AccountLocked(seconds)
    # Not user.check_password(), which may store the password under newer
    # settings: that would end this very sign-in (CHECK_REVOKE_TOKEN).
    if not check_password(typed, user.password):
        login_lockout.record_failure(key)
        return _refuse("current_password", "That is not your current password.")
    login_lockout.clear_failures(key)
    return None


def _delete_token_cookies(response: Response) -> None:
    jwt = settings.SIMPLE_JWT
    response.delete_cookie(jwt["AUTH_COOKIE"], path=jwt["AUTH_COOKIE_PATH"])
    response.delete_cookie(jwt["AUTH_COOKIE_REFRESH"], path=jwt["AUTH_COOKIE_REFRESH_PATH"])


def _set_token_cookies(response: Response, user: User) -> None:
    jwt = settings.SIMPLE_JWT
    refresh = RefreshToken.for_user(user)
    for name, token, lifetime, path in (
        ("AUTH_COOKIE", refresh.access_token, "ACCESS_TOKEN_LIFETIME", "AUTH_COOKIE_PATH"),
        ("AUTH_COOKIE_REFRESH", refresh, "REFRESH_TOKEN_LIFETIME", "AUTH_COOKIE_REFRESH_PATH"),
    ):
        response.set_cookie(
            key=jwt[name],
            value=str(token),
            max_age=int(jwt[lifetime].total_seconds()),
            secure=jwt["AUTH_COOKIE_SECURE"],
            httponly=jwt["AUTH_COOKIE_HTTP_ONLY"],
            samesite=jwt["AUTH_COOKIE_SAMESITE"],
            path=jwt[path],
        )


def _has_live_subscription(user: User) -> bool:
    return (
        Subscription.objects.filter(user=user, stripe_subscription_id__isnull=False)
        .exclude(status__in=DEAD_STATUSES)
        .exists()
    )


def _details(user: User) -> dict[str, Any]:
    return {
        "username": user.username,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "email": user.email,
        "email_confirmed": rules.email_confirmed(user),
        "has_subscription": _has_live_subscription(user),
        "can_delete": not user.is_staff and not user.is_superuser,
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def account(request: Request) -> Response:
    """What the account page shows. The name is changed by PATCH /api/v1/users/me/."""
    return Response(_details(signed_in_user(request)))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="10/m", method="POST", block=True)
def password(request: Request) -> Response:
    """Change the password. Signs out every other device and keeps this one."""
    refusal = _refuse_wrong_password(request)
    if refusal is not None:
        return refusal
    user = signed_in_user(request)
    new = _text(request, "new_password")
    try:
        validate_password(new, user=user)
    except ValidationError as error:
        return _refuse("new_password", " ".join(error.messages))
    rules.change_password(user, new)

    response = Response({"success": True})
    # Whatever signed this browser in was just revoked with the rest: renew it.
    # An app that sends an Authorization header signs in again by itself.
    if settings.SIMPLE_JWT["AUTH_COOKIE"] in request.COOKIES:
        _set_token_cookies(response, user)
    if SESSION_KEY in request.session:
        update_session_auth_hash(request._request, user)
    return response


@api_view(["POST"])
@permission_classes([IsAuthenticated])
# Each one sends an email to an address of the caller's choice.
@ratelimit(key="user", rate="10/h", method="POST", block=True)
def email(request: Request) -> Response:
    """Send a confirmation link to a new address. Nothing changes until it is used."""
    refusal = _refuse_wrong_password(request)
    if refusal is not None:
        return refusal
    user = signed_in_user(request)
    new = _text(request, "email").strip().lower()
    try:
        User._meta.get_field("email").clean(new, None)
    except ValidationError as error:
        return _refuse("email", " ".join(error.messages))
    if new == user.email.lower():
        return _refuse("email", "This is already your email address.")
    try:
        rules.request_email_change(user, new)
    except rules.EmailTaken:
        return _refuse("email", EMAIL_TAKEN)
    except Exception:
        logger.exception("Could not send an email change link to user %s", user.pk)
        return _refuse("form", MAIL_FAILED, status.HTTP_503_SERVICE_UNAVAILABLE)
    return Response({"sent_to": new})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def confirm_email(request: Request) -> Response:
    """Use the ``token`` from the link: the account gets its new address."""
    try:
        new = rules.confirm_email_change(signed_in_user(request), _text(request, "token"))
    except rules.LinkInvalid:
        return _refuse(
            "form",
            "This link does not work for the account you are signed in to. It may be too old "
            "or already used. You can ask for a new one on your account page.",
        )
    except rules.EmailTaken:
        return _refuse("form", EMAIL_TAKEN)
    return Response({"email": new})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="5/h", method="POST", block=True)
def resend_email(request: Request) -> Response:
    """Send the sign-up confirmation again, for an address never confirmed."""
    user = signed_in_user(request)
    address: EmailAddress | None = rules.unconfirmed_address(user)
    if address is None:
        return Response({"email_confirmed": True})
    try:
        address.send_confirmation(request._request)
    except Exception:
        logger.exception("Could not resend the confirmation email to user %s", user.pk)
        return _refuse("form", MAIL_FAILED, status.HTTP_503_SERVICE_UNAVAILABLE)
    return Response({"email_confirmed": False})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="10/m", method="POST", block=True)
def delete(request: Request) -> Response:
    """Delete the account for good and sign this browser out."""
    user = signed_in_user(request)
    if user.is_staff or user.is_superuser:
        # Or the site's only administrator could lock everyone out in two clicks.
        return _refuse(
            "form",
            "A staff account can only be deleted in the admin.",
            status.HTTP_403_FORBIDDEN,
        )
    refusal = _refuse_wrong_password(request)
    if refusal is not None:
        return refusal
    try:
        rules.delete_own_account(user)
    except (stripe.StripeError, ImproperlyConfigured):
        # apps.billing.deletion has logged it.
        return _refuse(
            "form",
            "We could not cancel your subscription, so nothing was deleted. "
            "Please try again later.",
            status.HTTP_502_BAD_GATEWAY,
        )
    end_session(request._request)
    response = Response({"success": True})
    _delete_token_cookies(response)
    return response
