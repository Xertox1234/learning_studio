"""
Authentication views for the React frontend API.
"""

import json
import logging
import time
from typing import Any

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django_ratelimit.decorators import ratelimit
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken

from apps.users.models import UserProfile

logger = logging.getLogger(__name__)

User = get_user_model()


def _profile_theme(user: Any) -> str:
    """The learner's saved interface theme ("" when never chosen)."""
    return UserProfile.objects.get_or_create(user=user)[0].theme


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def current_user(request):
    """
    Get the current authenticated user data.
    This is the endpoint React calls at /api/v1/auth/user/
    """
    try:
        user = request.user
        profile = user.userprofile if hasattr(user, "userprofile") else None

        user_data = {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "is_staff": user.is_staff,
            "is_superuser": user.is_superuser,
            "date_joined": user.date_joined,
        }

        if profile:
            user_data.update(
                {
                    "bio": profile.bio,
                    "location": profile.location,
                    "github_username": profile.github_username,
                    "linkedin_profile": profile.linkedin_profile,
                    "preferred_language": profile.preferred_language,
                    "learning_goals": profile.learning_goals,
                    "skill_level": profile.skill_level,
                }
            )

        user_data["theme"] = _profile_theme(user)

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
    profile, _created = UserProfile.objects.get_or_create(user=request.user)
    profile.theme = theme
    profile.save(update_fields=["theme", "updated_at"])
    return Response({"theme": profile.theme})


@api_view(["POST"])
@permission_classes([AllowAny])
@ratelimit(key="ip", rate=settings.RATE_LIMIT_SETTINGS["LOGIN_ATTEMPTS"], method="POST", block=True)
def login(request):
    """
    Login endpoint for React frontend.
    Returns JWT tokens on successful authentication.
    Prevents user enumeration through constant-time responses.
    """
    try:
        data = json.loads(request.body)
        email = data.get("email", "").lower().strip()
        password = data.get("password", "")

        if not email or not password:
            return Response(
                {"error": "Email and password are required"}, status=status.HTTP_400_BAD_REQUEST
            )

        # Ensure minimum response time to prevent timing attacks
        start_time = time.time()

        # Use Django's authenticate which handles user lookup and password checking
        # This prevents user enumeration by using consistent timing
        user = authenticate(request, username=email, password=password)

        # Ensure minimum response time (100ms) regardless of success/failure
        elapsed = time.time() - start_time
        if elapsed < 0.1:
            time.sleep(0.1 - elapsed)

        if user and user.is_active:
            # Generate JWT tokens
            refresh = RefreshToken.for_user(user)
            access_token = refresh.access_token

            # Get user profile data
            profile = user.userprofile if hasattr(user, "userprofile") else None
            user_data = {
                "id": user.id,
                "username": user.username,
                "email": user.email,
                "first_name": user.first_name,
                "last_name": user.last_name,
                "theme": _profile_theme(user),
            }

            if profile:
                user_data.update(
                    {
                        "bio": profile.bio,
                        "skill_level": profile.skill_level,
                    }
                )

            logger.info(f"Successful login for user: {email}")

            return Response(
                {
                    "token": str(access_token),
                    "refresh": str(refresh),
                    "user": user_data,
                    "success": True,
                }
            )
        else:
            # Always return the same error message regardless of whether
            # user exists or password is wrong
            logger.warning(f"Failed login attempt for email: {email}")
            return Response({"error": "Invalid credentials"}, status=status.HTTP_401_UNAUTHORIZED)

    except json.JSONDecodeError:
        return Response({"error": "Invalid JSON data"}, status=status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Login error: {str(e)}")
        return Response({"error": "Login failed"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


@api_view(["POST"])
@permission_classes([AllowAny])
@ratelimit(
    key="ip", rate=settings.RATE_LIMIT_SETTINGS["REGISTRATION_ATTEMPTS"], method="POST", block=True
)
def register(request):
    """
    Registration endpoint for React frontend.
    Creates a new user and returns JWT tokens.
    """
    try:
        data = json.loads(request.body)
        username = data.get("username")
        email = data.get("email")
        password = data.get("password")
        first_name = data.get("first_name", "")
        last_name = data.get("last_name", "")

        if not username or not email or not password:
            return Response(
                {"error": "Username, email, and password are required"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Check if user already exists (prevent enumeration by being generic)
        if (
            User.objects.filter(username=username).exists()
            or User.objects.filter(email=email).exists()
        ):
            return Response(
                {"error": "User with these credentials already exists"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Create user
        user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name,
        )

        # Generate JWT tokens
        refresh = RefreshToken.for_user(user)
        access_token = refresh.access_token

        user_data = {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "theme": _profile_theme(user),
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
            path=settings.SIMPLE_JWT["AUTH_COOKIE_PATH"],
        )

        return response

    except json.JSONDecodeError:
        return Response({"error": "Invalid JSON data"}, status=status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Registration error: {str(e)}")
        return Response(
            {"error": "Registration failed"}, status=status.HTTP_500_INTERNAL_SERVER_ERROR
        )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout(request):
    """
    Logout endpoint for React frontend.
    🔒 SECURITY: Clears httpOnly cookies and blacklists refresh token (CVE-2024-JWT-003)
    """
    try:
        # Try to blacklist the refresh token from cookie
        refresh_token = request.COOKIES.get(settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH"])
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except Exception as blacklist_error:
                logger.warning(f"Token blacklist failed (token may be invalid): {blacklist_error}")

        response = Response({"success": True, "detail": "Successfully logged out"})

        # 🔒 SECURITY: Delete httpOnly cookies
        response.delete_cookie(
            key=settings.SIMPLE_JWT["AUTH_COOKIE"],
            path=settings.SIMPLE_JWT["AUTH_COOKIE_PATH"],
        )
        response.delete_cookie(
            key=settings.SIMPLE_JWT["AUTH_COOKIE_REFRESH"],
            path=settings.SIMPLE_JWT["AUTH_COOKIE_PATH"],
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
