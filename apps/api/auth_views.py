"""
Authentication views for the React frontend API.
"""

import json
import logging
from typing import Any

from allauth.account.models import EmailAddress
from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth import logout as end_session
from django.contrib.auth.models import update_last_login
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import IntegrityError, transaction
from django.utils import timezone
from django_ratelimit.decorators import ratelimit
from rest_framework import status
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from apps.api.authentication import JWTCookieAuthentication
from apps.api.request_user import signed_in_user
from apps.users import login_lockout
from apps.users.access import can_use_ai
from apps.users.consent import LEGAL_POLICY_VERSION, require_consent
from apps.users.models import UserProfile

logger = logging.getLogger(__name__)

User = get_user_model()


def refresh_token_from_cookie(request: Request) -> str | None:
    """The refresh token the browser sent, or None.

    The cookie used to be set for the whole site ("/"), and a browser may still
    hold that one beside the new one. Browsers send the cookie with the longer
    path first; request.COOKIES keeps the last of two with one name, which
    would be the old, spent token.
    """
    name = settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH"]
    for pair in request.headers.get("cookie", "").split(";"):
        key, _, value = pair.partition("=")
        if key.strip() == name:
            return value.strip() or None
    return None


def _profile_choices(user: Any) -> dict[str, Any]:
    """What the app remembers for the learner: the interface theme and tutor
    ("" for one never chosen) and the parts of the lesson tour they have seen.
    """
    profile = UserProfile.objects.get_or_create(user=user)[0]
    return {
        "theme": profile.theme,
        "tutor": profile.tutor,
        "lesson_tour_seen": profile.lesson_tour_seen,
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def current_user(request):
    """
    Get the current authenticated user data.
    This is the endpoint React calls at /api/v1/auth/user/
    """
    try:
        user = request.user

        user_data = {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "is_staff": user.is_staff,
            "is_superuser": user.is_superuser,
            "date_joined": user.date_joined,
            "can_use_ai": can_use_ai(user),
        }

        user_data.update(_profile_choices(user))

        return Response({"user": user_data, "authenticated": True})
    except Exception as e:
        logger.error(f"Current user fetch error: {str(e)}")
        return Response(
            {"error": "Failed to fetch user data"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def theme_preference(request: Request) -> Response:
    """Save the learner's chosen interface theme on their profile."""
    allowed = [value for value, _label in UserProfile.THEME_CHOICES]
    theme = request.data.get("theme") if hasattr(request.data, "get") else None
    if not isinstance(theme, str) or theme not in allowed:
        return Response(
            {"theme": f"Must be one of: {', '.join(allowed)}."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    profile, _created = UserProfile.objects.get_or_create(user=signed_in_user(request))
    profile.theme = theme
    profile.save(update_fields=["theme", "updated_at"])
    return Response({"theme": profile.theme})


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def tutor_preference(request: Request) -> Response:
    """Save the learner's chosen lesson tutor on their profile."""
    allowed = [value for value, _label in UserProfile.TUTOR_CHOICES]
    tutor = request.data.get("tutor") if hasattr(request.data, "get") else None
    if not isinstance(tutor, str) or tutor not in allowed:
        return Response(
            {"tutor": f"Must be one of: {', '.join(allowed)}."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    profile, _created = UserProfile.objects.get_or_create(user=signed_in_user(request))
    profile.tutor = tutor
    profile.save(update_fields=["tutor", "updated_at"])
    return Response({"tutor": profile.tutor})


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def lesson_tour(request: Request) -> Response:
    """Replace the list of lesson tour parts the learner has seen.

    An empty list brings the whole tour back.
    """
    parts = UserProfile.TOUR_PARTS
    seen = request.data.get("seen") if hasattr(request.data, "get") else None
    # The string test comes first: a list or an object must not reach ``in``.
    if not isinstance(seen, list) or not all(
        isinstance(part, str) and part in parts for part in seen
    ):
        return Response(
            {"seen": f"Must be a list of: {', '.join(parts)}."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    profile, _created = UserProfile.objects.get_or_create(user=signed_in_user(request))
    profile.lesson_tour_seen = [part for part in parts if part in seen]
    profile.save(update_fields=["lesson_tour_seen", "updated_at"])
    return Response({"lesson_tour_seen": profile.lesson_tour_seen})


def create_account(request: Request) -> Any:
    """Make an account from a sign-up's JSON body, for the website and the app.

    Returns the new user, or the Response that refuses the sign-up. The caller
    applies ``require_consent`` and the rate limit, and issues the tokens.
    """
    try:
        data = json.loads(request.body)
        username = data.get("username")
        email = data.get("email")
        password = data.get("password")
        first_name = data.get("first_name", "")
        last_name = data.get("last_name", "")

        if not all(isinstance(value, str) and value for value in (username, email, password)):
            return Response(
                {"error": "Username, email, and password are required"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            validate_email(email)
        except ValidationError:
            return Response(
                {"error": "Enter a valid email address."}, status=status.HTTP_400_BAD_REQUEST
            )

        # create_user would do this after the checks below, and it can turn a
        # character such as the full-width U+FF20 into "@".
        username = User.normalize_username(username)

        # A username never contains "@" and an email always does, so one
        # account's username cannot equal another's email.
        if "@" in username:
            return Response(
                {"error": login_lockout.USERNAME_AT_SIGN_MESSAGE},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Case-insensitive and across both fields, as sign-in looks accounts
        # up; one generic message, whichever field clashed.
        if login_lockout.identifiers_in_use(username, email):
            return Response(
                {"error": "User with these credentials already exists"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Enforce AUTH_PASSWORD_VALIDATORS on this path too; create_user
        # does not. The unsaved instance lets the similarity validator see
        # the account's own username, email and names.
        candidate = User(
            username=username,
            email=email,
            first_name=first_name if isinstance(first_name, str) else "",
            last_name=last_name if isinstance(last_name, str) else "",
        )
        try:
            validate_password(password, user=candidate)
        except ValidationError as password_error:
            return Response(
                {"error": " ".join(password_error.messages)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Create the user and its unverified address together: a failure
        # between them would leave an account with no EmailAddress row,
        # which must not silently count as verified for the AI trial.
        try:
            with transaction.atomic():
                user = User.objects.create_user(
                    username=username,
                    email=email,
                    password=password,
                    first_name=candidate.first_name,
                    last_name=candidate.last_name,
                    policy_version_accepted=LEGAL_POLICY_VERSION,
                    policy_accepted_at=timezone.now(),
                )
                email_address = EmailAddress.objects.create(
                    user=user, email=user.email, primary=True, verified=False
                )
        except IntegrityError:
            # Another request took the username or email after the check above.
            # Do not log the error itself: PostgreSQL puts the address in it.
            logger.warning("Registration refused by a database constraint")
            return Response(
                {"error": "User with these credentials already exists"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Send allauth's confirmation. Sign-in (the tokens the caller issues)
        # still works straight away; only the free AI trial waits for
        # verification (apps.users.access). A mail or Site failure must
        # never fail registration itself.
        try:
            email_address.send_confirmation(request)
        except Exception as confirmation_error:
            logger.warning(
                f"Email confirmation send failed for user {user.id}: {confirmation_error}"
            )

        # The caller's tokens sign the person in, so record it as sign-in does.
        if settings.SIMPLE_JWT["UPDATE_LAST_LOGIN"]:
            update_last_login(User, user)

        return user

    except json.JSONDecodeError:
        return Response({"error": "Invalid JSON data"}, status=status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Registration error: {str(e)}")
        return Response(
            {"error": "Registration failed"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )


@api_view(["POST"])
@permission_classes([AllowAny])
@require_consent
@ratelimit(
    group="sign-up",
    key="ip",
    rate=settings.RATE_LIMIT_SETTINGS["REGISTRATION_ATTEMPTS"],
    method="POST",
    block=True,
)
def register(request):
    """
    Registration endpoint for React frontend.
    Creates a new user and returns JWT tokens.

    @require_consent has already refused a body without ``accepted_terms: true``.
    """
    user = create_account(request)
    if isinstance(user, Response):
        return user

    try:
        # Generate JWT tokens
        refresh = RefreshToken.for_user(user)
        access_token = refresh.access_token

        user_data = {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            **_profile_choices(user),
            "can_use_ai": can_use_ai(user),
            "email_verified": False,
        }

        # 🔒 SECURITY: Set httpOnly cookies (CVE-2024-JWT-003)
        response = Response({"user": user_data, "success": True})

        # Set access token cookie
        response.set_cookie(
            key=settings.SIMPLE_JWT["AUTH_COOKIE"],
            value=str(access_token),
            max_age=int(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds()),
            secure=settings.SIMPLE_JWT["AUTH_COOKIE_SECURE"],
            httponly=settings.SIMPLE_JWT["AUTH_COOKIE_HTTP_ONLY"],
            samesite=settings.SIMPLE_JWT["AUTH_COOKIE_SAMESITE"],
            path=settings.SIMPLE_JWT["AUTH_COOKIE_PATH"],
        )

        # Set refresh token cookie
        response.set_cookie(
            key=settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH"],
            value=str(refresh),
            max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
            secure=settings.SIMPLE_JWT["AUTH_COOKIE_SECURE"],
            httponly=settings.SIMPLE_JWT["AUTH_COOKIE_HTTP_ONLY"],
            samesite=settings.SIMPLE_JWT["AUTH_COOKIE_SAMESITE"],
            path=settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH_PATH"],
        )

        return response

    except Exception as e:
        logger.error(f"Registration error: {str(e)}")
        return Response(
            {"error": "Registration failed"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def logout(request: Request) -> Response:
    """
    Logout endpoint for React frontend.
    🔒 SECURITY: Clears httpOnly cookies and blacklists refresh token (CVE-2024-JWT-003)

    Runs no authentication class: a spent or revoked access token would be
    answered with 401 before the Django session below it was ended.
    """
    # The browser attaches these by itself, so ask for the CSRF token as for any
    # other cookie-authenticated write.
    attached = (
        settings.SIMPLE_JWT["AUTH_COOKIE"],
        settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH"],
        settings.SESSION_COOKIE_NAME,
    )
    if any(name in request.COOKIES for name in attached):
        JWTCookieAuthentication().enforce_csrf(request)

    try:
        # Try to blacklist the refresh token from cookie
        refresh_token = refresh_token_from_cookie(request)
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)  # type: ignore[arg-type]  # stub names the wrong type
                token.blacklist()
            except Exception as blacklist_error:
                logger.warning(f"Token blacklist failed (token may be invalid): {blacklist_error}")

        # Someone who signed in at /accounts/login/ or in the admin has a Django
        # session, which the API accepts too: left alone, it would keep them
        # signed in after this.
        end_session(request._request)

        response = Response({"success": True, "detail": "Successfully logged out"})

        # 🔒 SECURITY: Delete httpOnly cookies
        response.delete_cookie(
            key=settings.SIMPLE_JWT["AUTH_COOKIE"],
            path=settings.SIMPLE_JWT["AUTH_COOKIE_PATH"],
        )
        response.delete_cookie(
            key=settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH"],
            path=settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH_PATH"],
        )

        return response
    except Exception as e:
        logger.error(f"Logout error: {str(e)}")
        return Response({"error": "Logout failed"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["GET"])
@permission_classes([AllowAny])
def auth_status(request):
    """
    Check authentication status - useful for testing.
    """
    return Response(
        {
            "authenticated": request.user.is_authenticated,
            "user_id": request.user.id if request.user.is_authenticated else None,
            "username": request.user.username if request.user.is_authenticated else None,
        }
    )
