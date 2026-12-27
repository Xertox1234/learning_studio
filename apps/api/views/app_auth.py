"""
Signing in from the phone app, with the website's accounts.

The website keeps its tokens in httpOnly cookies, out of reach of scripts. The
app has no cookies and no scripts from elsewhere: it is handed the tokens, keeps
them in the phone's secure storage and sends the access token in the
Authorization header, which JWTCookieAuthentication also reads.

The checks are the website's own: the same lockout, the same allowance per
address, the same consent, and the same refusal after a changed password.
These views read no cookie, so there is no CSRF token to ask for.
"""

from datetime import timedelta
from typing import Any

from django.conf import settings
from django.contrib.auth import get_user_model
from django.utils import timezone
from django.utils.decorators import method_decorator
from django_ratelimit.decorators import ratelimit
from rest_framework import exceptions, status
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.api.auth_views import create_account
from apps.api.views.auth import CookieTokenRefreshSerializer, EmailTokenObtainPairSerializer
from apps.users.consent import require_consent

# A refresh token younger than this is used again rather than replaced.
REUSE_REFRESH_TOKEN_FOR = timedelta(days=1)

# Names the token that a refresh token was made to replace (its jti).
REPLACES_CLAIM = "replaces"


class AppRefreshToken(RefreshToken):
    """A refresh token that lasts as long as people expect of an app.

    A phone often loses the answer to a request. Were a token spent when its
    replacement is sent, a lost answer would sign the person out, so it stays
    good until the replacement comes back: only then does the phone have it.
    """

    lifetime = settings.APP_REFRESH_TOKEN_LIFETIME
    no_copy_claims = (*RefreshToken.no_copy_claims, REPLACES_CLAIM)  # type: ignore[assignment]  # one longer than the base

    def spend_replaced(self) -> None:
        """Blacklist the token this one replaced, now that this one arrived."""
        replaced = OutstandingToken.objects.filter(jti=self.payload.get(REPLACES_CLAIM)).first()
        if replaced is not None:
            BlacklistedToken.objects.get_or_create(token=replaced)

    def replacement(self) -> "AppRefreshToken":
        """A new token for the same sign-in, with its full lifetime ahead."""
        new = AppRefreshToken(str(self))  # type: ignore[arg-type]  # stub names the wrong type
        new[REPLACES_CLAIM] = self.payload[api_settings.JTI_CLAIM]
        new.set_jti()
        new.set_iat()
        new.set_exp()
        new.outstand()
        return new


class AppLoginSerializer(EmailTokenObtainPairSerializer):
    token_class = AppRefreshToken


class AppRefreshSerializer(CookieTokenRefreshSerializer):
    token_class = AppRefreshToken

    def validate(self, attrs: dict[str, Any]) -> dict[str, str]:
        token = self.token_class(attrs["refresh"])
        self.refuse_changed_password(token)
        user = get_user_model().objects.get(
            **{api_settings.USER_ID_FIELD: token.payload.get(api_settings.USER_ID_CLAIM)}
        )
        if not api_settings.USER_AUTHENTICATION_RULE(user):
            raise exceptions.AuthenticationFailed(
                self.error_messages["no_active_account"], "no_active_account"
            )
        token.spend_replaced()
        data = {"access": str(token.access_token)}
        age = timezone.now().timestamp() - token.payload.get("iat", 0)
        if age >= REUSE_REFRESH_TOKEN_FOR.total_seconds():
            data["refresh"] = str(token.replacement())
        return data


@method_decorator(
    ratelimit(
        group="sign-in",
        key="ip",
        rate=settings.RATE_LIMIT_SETTINGS["LOGIN_ATTEMPTS"],
        method="POST",
        block=True,
    ),
    name="post",
)
class AppLoginView(TokenObtainPairView):
    """Email and password in; ``access`` and ``refresh`` out."""

    serializer_class = AppLoginSerializer


class AppRefreshView(TokenRefreshView):
    """A new ``access`` for a ``refresh``, and a new ``refresh`` when it is due.

    401 means that the sign-in is over: the token has expired, was signed out,
    or belongs to an account that is gone or has a new password.
    """

    serializer_class = AppRefreshSerializer

    def post(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        try:
            return super().post(request, *args, **kwargs)
        except get_user_model().DoesNotExist:
            return Response(
                {"detail": "User not found", "code": "user_not_found"},
                status=status.HTTP_401_UNAUTHORIZED,
            )


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@require_consent
@ratelimit(
    group="sign-up",
    key="ip",
    rate=settings.RATE_LIMIT_SETTINGS["REGISTRATION_ATTEMPTS"],
    method="POST",
    block=True,
)
def app_register(request: Request) -> Response:
    """Make an account and sign it in, as the website's sign-up does."""
    user = create_account(request)
    if isinstance(user, Response):
        return user
    refresh = AppRefreshToken.for_user(user)
    return Response(
        {"access": str(refresh.access_token), "refresh": str(refresh)},
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
def app_logout(request: Request) -> Response:
    """Spend the ``refresh`` token, so nobody can sign in with it again.

    Answers 204 for a token that is already spent or was never one: the app is
    signed out either way.
    """
    token = request.data.get("refresh") if hasattr(request.data, "get") else None
    if isinstance(token, str):
        try:
            refresh = AppRefreshToken(token)  # type: ignore[arg-type]  # stub names the wrong type
            refresh.spend_replaced()
            refresh.blacklist()
        except TokenError:
            pass
    return Response(status=status.HTTP_204_NO_CONTENT)
