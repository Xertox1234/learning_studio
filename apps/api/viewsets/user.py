"""
User-related ViewSets for managing user profiles and authentication.
"""

from typing import Any, Dict

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import QuerySet
from rest_framework import mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.serializers import BaseSerializer
from rest_framework.throttling import BaseThrottle

from apps.users.models import UserProfile

from ..permissions import IsOwnerOrAdmin
from ..request_user import signed_in_user
from ..serializers import UserProfileSerializer, UserSerializer
from ..throttle import FileUploadThrottle

User = get_user_model()


class UserViewSet(viewsets.GenericViewSet):
    """
    The signed-in user's own account: ``me`` and ``upload_avatar`` only.

    There is no list or detail route: UserSerializer carries the email
    address, and a list readable by visitors published every account's.

    Security Features:
    - File upload support with MultiPartParser for avatar uploads
    - Comprehensive validation at serializer level
    - JSON parser for non-file updates
    """

    queryset = User.objects.filter(is_active=True)
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_throttles(self) -> list[BaseThrottle]:
        """Count every PATCH of ``me`` as an avatar upload, since any may carry one.

        The limit is shared with ``upload_avatar``. It is applied without
        looking at the body, so a refused upload is never parsed. Reading
        ``me`` is not limited.
        """
        if self.action == "me" and self.request.method == "PATCH":
            return [FileUploadThrottle()]
        return super().get_throttles()

    def _save_own(self, serializer: BaseSerializer[Any]) -> None:
        """Save a valid serializer onto the account as it is now.

        request.user was read when the request began, and a save writes every
        column: it would undo a deletion, a password change or a payment made
        since. The row stays locked from reading it until it is written.
        """
        with transaction.atomic():
            user = User.objects.select_for_update().filter(pk=self.request.user.pk).first()
            if user is None:  # deleted since the request began
                raise AuthenticationFailed("User not found", code="user_not_found")
            serializer.instance = user
            serializer.save()

    @action(
        detail=False, methods=["get", "patch"], permission_classes=[permissions.IsAuthenticated]
    )
    def me(self, request: Request) -> Response:
        """
        Get or update current user profile.

        Supports:
        - GET: Retrieve current user profile
        - PATCH: Update user profile (including avatar upload)

        Security:
        - PATCH rate limited to 10 per minute, shared with upload_avatar
        - Avatar uploads validated for extension, MIME type, size, dimensions
        - File paths generated with UUID (no user input)
        - Old avatars deleted automatically on update
        """
        if request.method == "PATCH":
            serializer = self.get_serializer(request.user, data=request.data, partial=True)
            if serializer.is_valid():
                self._save_own(serializer)
                return Response(serializer.data)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        # GET, and HEAD, which DRF sends to the GET handler.
        return Response(self.get_serializer(request.user).data)

    @action(
        detail=False,
        methods=["post"],
        permission_classes=[permissions.IsAuthenticated],
        parser_classes=[MultiPartParser, FormParser],
        throttle_classes=[FileUploadThrottle],
    )
    def upload_avatar(self, request: Request) -> Response:
        """
        Dedicated endpoint for avatar uploads.

        POST /api/v1/users/upload_avatar/

        Security:
        - Requires authentication
        - Rate limited to 10 uploads per minute (CWE-400 prevention)
        - Comprehensive validation via UserSerializer.validate_avatar()
        - UUID-based filenames prevent path traversal
        - Old avatars deleted automatically

        Request:
            multipart/form-data with 'avatar' field

        Response:
            200: {avatar_url: "https://example.com/media/avatars/user_123/uuid.jpg"}
            400: {avatar: ["Error message"]}
            429: {"detail": "Request was throttled. Expected available in X seconds."}
        """
        user = request.user

        if "avatar" not in request.data:
            return Response(
                {"avatar": ["No avatar file provided"]}, status=status.HTTP_400_BAD_REQUEST
            )

        # The stubs allow request.data to be a list; for a form or JSON object body it is a mapping.
        avatar = request.data["avatar"]  # type: ignore[call-overload]
        serializer = self.get_serializer(user, data={"avatar": avatar}, partial=True)

        if serializer.is_valid():
            self._save_own(serializer)
            avatar_response: Dict[str, Any] = {
                "avatar_url": serializer.data.get("avatar_url"),
                "message": "Avatar uploaded successfully",
            }
            return Response(avatar_response)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class UserProfileViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """
    ViewSet for UserProfile model with object-level authorization.

    Read and update only; POST and DELETE answer 405, for staff too. A signal
    gives every account its one profile, and a profile goes with its account.

    Security:
        - Users can only view/edit their own profile
        - Staff can view/edit all profiles
        - Implements IDOR/BOLA prevention via queryset filtering and permissions

    Permissions:
        - IsAuthenticated: Requires user to be logged in
        - IsOwnerOrAdmin: Checks ownership at object level
    """

    queryset = UserProfile.objects.all()  # For router introspection only
    serializer_class = UserProfileSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwnerOrAdmin]

    def get_queryset(self) -> QuerySet[UserProfile]:
        """
        Filter queryset to only user's own profile.
        Staff can see all profiles.

        Security: Prevents IDOR attacks by filtering at queryset level.
        This ensures users cannot enumerate or access other users' profiles.
        """
        user = self.request.user
        # The serializer nests the user and lists the languages of each profile.
        profiles = UserProfile.objects.select_related("user").prefetch_related(
            "programming_languages"
        )

        if user.is_staff or user.is_superuser:
            # Admins see all profiles
            return profiles

        # Regular users can only see their own profile
        return profiles.filter(user=signed_in_user(self.request))
