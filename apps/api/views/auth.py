"""
Custom JWT authentication views with httpOnly cookie support.

This module implements secure cookie-based JWT authentication to prevent
XSS-based token theft (CVE-2024-JWT-003).

Key Security Features:
- Tokens stored in httpOnly cookies (not accessible to JavaScript)
- SameSite cookie protection against CSRF attacks
- Secure flag for HTTPS-only transmission in production
- Tokens removed from response body (not exposed)
- Automatic cookie expiration matching token lifetime

References:
- OWASP Session Management Cheat Sheet
- RFC 8725 - JWT Best Current Practices
- todos/003-move-jwt-to-httponly-cookies.md
"""

import logging
from typing import Any, cast

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.models import update_last_login
from django.utils.decorators import method_decorator
from django_ratelimit.decorators import ratelimit
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.serializers import (
    PasswordField,
    TokenObtainPairSerializer,
    TokenRefreshSerializer,
)
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.utils import get_md5_hash_password
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.api.auth_views import refresh_token_from_cookie
from apps.api.authentication import JWTCookieAuthentication
from apps.users import login_lockout
from apps.users.access import can_use_ai

logger = logging.getLogger(__name__)


class EmailTokenObtainPairSerializer(TokenObtainPairSerializer):
    """
    Custom serializer that accepts email instead of username.

    The default TokenObtainPairSerializer expects 'username' field,
    but our application uses email for authentication. This serializer
    accepts 'email' and maps it to the username field for authentication.
    """

    username_field = "email"

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        # simplejwt's PasswordField trims spaces, as any DRF CharField does,
        # but registration stores the password as typed: a password that
        # starts or ends with a space could never sign in, and each try
        # would now count towards the lockout.
        self.fields["password"] = PasswordField(trim_whitespace=False)

    def validate(self, attrs):
        """
        Validate and authenticate user with email.

        Args:
            attrs: Dictionary with 'email' and 'password'

        Returns:
            Dictionary with 'access' and 'refresh' tokens

        Raises:
            AuthenticationFailed: If credentials are invalid
        """
        # Map email to username for parent class
        email = attrs.get("email")
        password = attrs.get("password")

        if email and password:
            # A locked account is told so, before any password is checked.
            # The backend refuses it as well, for the other sign-in routes.
            seconds = login_lockout.seconds_locked(login_lockout.account_key_for_identifier(email))
            if seconds:
                raise AccountLocked(seconds)

            # Use Django's authenticate which handles email-based auth
            user = authenticate(
                request=self.context.get("request"),
                username=email,  # Our User model uses email as username
                password=password,
            )

            if user:
                # Create tokens for authenticated user
                refresh = cast(RefreshToken, self.get_token(user))

                data = {
                    "refresh": str(refresh),
                    "access": str(refresh.access_token),
                }

                # The parent's validate() does this; it is not called here.
                if api_settings.UPDATE_LAST_LOGIN:
                    update_last_login(get_user_model(), user)

                return data

        # The parent's validate() would call authenticate() a second time,
        # counting one failed sign-in twice; raise its error directly.
        raise exceptions.AuthenticationFailed(
            self.error_messages["no_active_account"], "no_active_account"
        )


class AccountLocked(exceptions.APIException):
    """429 for a sign-in to an account locked by login_lockout."""

    status_code = status.HTTP_429_TOO_MANY_REQUESTS

    def __init__(self, seconds: int) -> None:
        minutes = max((seconds + 59) // 60, 1)
        text = (
            "Too many failed sign-in attempts for this account. "
            f"Try again in {minutes} minute{'s' if minutes != 1 else ''}."
        )
        # The login page shows `error`, as for the per-address limit.
        super().__init__({"error": text, "message": text})


# Limited by client address (read through NUM_PROXIES, see
# RATELIMIT_IP_META_KEY), before the password is checked, so every
# attempt counts and a limited answer is the same for any email.
@method_decorator(
    ratelimit(
        # Shared with the phone app's sign-in: one address, one allowance.
        group="sign-in",
        key="ip",
        rate=settings.RATE_LIMIT_SETTINGS["LOGIN_ATTEMPTS"],
        method="POST",
        block=True,
    ),
    name="post",
)
class CookieTokenObtainPairView(TokenObtainPairView):
    """
    JWT token obtain view that sets httpOnly cookies.

    This view extends the standard TokenObtainPairView to:
    1. Accept email instead of username for authentication
    2. Set access and refresh tokens in httpOnly cookies
    3. Remove tokens from response body (security best practice)
    4. Apply cookie security settings from Django settings

    Security Properties:
    - httpOnly: Prevents JavaScript access (XSS protection)
    - Secure: HTTPS-only in production
    - SameSite: CSRF protection
    - Path: Cookie scope restriction
    """

    serializer_class = EmailTokenObtainPairSerializer

    def finalize_response(self, request, response, *args, **kwargs):
        if response.status_code == 200:
            access_token = response.data.get("access")
            refresh_token = response.data.get("refresh")

            if access_token:
                # Set access token cookie
                response.set_cookie(
                    key=settings.SIMPLE_JWT["AUTH_COOKIE"],
                    value=access_token,
                    max_age=int(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds()),
                    secure=settings.SIMPLE_JWT["AUTH_COOKIE_SECURE"],
                    httponly=settings.SIMPLE_JWT["AUTH_COOKIE_HTTP_ONLY"],
                    samesite=settings.SIMPLE_JWT["AUTH_COOKIE_SAMESITE"],
                    path=settings.SIMPLE_JWT["AUTH_COOKIE_PATH"],
                )

            if refresh_token:
                # Set refresh token cookie
                response.set_cookie(
                    key=settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH"],
                    value=refresh_token,
                    max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
                    secure=settings.SIMPLE_JWT["AUTH_COOKIE_SECURE"],
                    httponly=settings.SIMPLE_JWT["AUTH_COOKIE_HTTP_ONLY"],
                    samesite=settings.SIMPLE_JWT["AUTH_COOKIE_SAMESITE"],
                    path=settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH_PATH"],
                )

            # 🔒 SECURITY: Remove tokens from response body
            # Tokens should only exist in httpOnly cookies, not in JSON response
            if "access" in response.data:
                del response.data["access"]
            if "refresh" in response.data:
                del response.data["refresh"]

            # Add user data to response (for frontend)
            # Get user from the access token instead of request.user
            # (request.user is AnonymousUser before login completes)
            if access_token:
                from rest_framework_simplejwt.tokens import AccessToken

                try:
                    token = AccessToken(access_token)
                    user_id = token.get("user_id")
                    from django.contrib.auth import get_user_model

                    from apps.api.auth_views import _profile_choices

                    User = get_user_model()
                    user = User.objects.get(id=user_id)
                    user_data = {
                        "id": user.id,
                        "username": user.username,
                        "email": user.email,
                        "first_name": user.first_name,
                        "last_name": user.last_name,
                        **_profile_choices(user),
                        "can_use_ai": can_use_ai(user),
                    }
                    response.data["user"] = user_data
                    response.data["success"] = True
                except Exception:
                    # The login itself succeeded: answer without the user data.
                    logger.exception("Could not add the user's details to a login response")

        return super().finalize_response(request, response, *args, **kwargs)


class PasswordChanged(InvalidToken):
    """The token was issued under an earlier password."""


class CookieTokenRefreshSerializer(TokenRefreshSerializer):
    """Refuses a refresh token issued under an earlier password.

    simplejwt makes this check (CHECK_REVOKE_TOKEN) for access tokens only, so
    a refresh would answer 200 with an access token that no view accepts.
    """

    def validate(self, attrs: dict[str, Any]) -> dict[str, str]:
        self.refuse_changed_password(self.token_class(attrs["refresh"]))
        data: dict[str, str] = super().validate(attrs)
        return data

    @staticmethod
    def refuse_changed_password(token: Any) -> None:
        user = (
            get_user_model()
            .objects.filter(
                **{api_settings.USER_ID_FIELD: token.payload.get(api_settings.USER_ID_CLAIM)}
            )
            .first()
        )
        # A deleted user is left to the parent, whose error the view answers.
        if user is not None and token.payload.get(
            api_settings.REVOKE_TOKEN_CLAIM
        ) != get_md5_hash_password(user.password):
            raise PasswordChanged("The password has changed since this sign-in.")


class CookieTokenRefreshView(TokenRefreshView):
    """
    JWT token refresh view that sets httpOnly cookie for new access token.

    This view extends the standard TokenRefreshView to:
    1. Read refresh token from httpOnly cookie
    2. Set new access token in httpOnly cookie
    3. Remove new access token from response body

    The refresh token remains in its cookie and is rotated if
    ROTATE_REFRESH_TOKENS is enabled in settings.
    """

    serializer_class = CookieTokenRefreshSerializer

    def post(self, request, *args, **kwargs):
        """
        Override post to inject refresh token from cookie into request data.

        The TokenRefreshView expects 'refresh' in request.data, but we
        store it in an httpOnly cookie. This method reads the cookie
        and injects it into request.data before calling the parent.
        """
        # Read refresh token from httpOnly cookie
        refresh_token = refresh_token_from_cookie(request)

        if refresh_token:
            # 🔒 SECURITY: this view runs no authentication class, so the
            # check JWTCookieAuthentication makes never happens here. The
            # browser attaches the refresh cookie by itself, so ask for the
            # CSRF token as for any other cookie-authenticated write.
            JWTCookieAuthentication().enforce_csrf(request)

            # Inject refresh token into request data for parent class
            # We need to make request.data mutable
            if hasattr(request.data, "_mutable"):
                request.data._mutable = True
            request.data["refresh"] = refresh_token
            if hasattr(request.data, "_mutable"):
                request.data._mutable = False

        try:
            return super().post(request, *args, **kwargs)
        except (get_user_model().DoesNotExist, PasswordChanged) as error:
            # A valid refresh token whose user has since been deleted (simplejwt
            # looks the user up without catching this, which was a 500) or has
            # changed their password. The session is over: answer 401 and drop
            # both cookies. Left in place, the access cookie would get a 401
            # even from the pages anyone may read. Other refusals keep the
            # cookies: a second tab may just have renewed them.
            data = (
                error.detail
                if isinstance(error, PasswordChanged)
                else {"detail": "User not found", "code": "user_not_found"}
            )
            response = Response(data, status=status.HTTP_401_UNAUTHORIZED)
            response.delete_cookie(
                settings.SIMPLE_JWT["AUTH_COOKIE"], path=settings.SIMPLE_JWT["AUTH_COOKIE_PATH"]
            )
            response.delete_cookie(
                settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH"],
                path=settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH_PATH"],
            )
            return response

    def finalize_response(self, request, response, *args, **kwargs):
        if response.status_code == 200:
            access_token = response.data.get("access")
            refresh_token = response.data.get("refresh")  # May be present if rotation enabled

            if access_token:
                # Set new access token cookie
                response.set_cookie(
                    key=settings.SIMPLE_JWT["AUTH_COOKIE"],
                    value=access_token,
                    max_age=int(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds()),
                    secure=settings.SIMPLE_JWT["AUTH_COOKIE_SECURE"],
                    httponly=settings.SIMPLE_JWT["AUTH_COOKIE_HTTP_ONLY"],
                    samesite=settings.SIMPLE_JWT["AUTH_COOKIE_SAMESITE"],
                    path=settings.SIMPLE_JWT["AUTH_COOKIE_PATH"],
                )

            # If token rotation is enabled, update the refresh token cookie
            if refresh_token:
                response.set_cookie(
                    key=settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH"],
                    value=refresh_token,
                    max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
                    secure=settings.SIMPLE_JWT["AUTH_COOKIE_SECURE"],
                    httponly=settings.SIMPLE_JWT["AUTH_COOKIE_HTTP_ONLY"],
                    samesite=settings.SIMPLE_JWT["AUTH_COOKIE_SAMESITE"],
                    path=settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH_PATH"],
                )

            # 🔒 SECURITY: Remove tokens from response body
            if "access" in response.data:
                del response.data["access"]
            if "refresh" in response.data:
                del response.data["refresh"]

        return super().finalize_response(request, response, *args, **kwargs)
