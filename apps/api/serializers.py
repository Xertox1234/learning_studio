"""
Serializers for the account routes: the signed-in user and their profile.
"""

from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.users.models import UserProfile

from .validators import ImageUploadValidator

User = get_user_model()


# User Management Serializers
class UserSerializer(serializers.ModelSerializer):
    """
    Serializer for User model with secure avatar upload validation.

    Security Features:
    - Extension whitelist (JPEG, PNG, GIF, WEBP only)
    - MIME type validation via python-magic
    - File size limits (5 MB max)
    - Image content validation via Pillow
    - Dimension restrictions (50x50 to 2048x2048)
    """

    avatar_url = serializers.SerializerMethodField()
    avatar_validator = ImageUploadValidator(max_size_mb=5, allow_gif=True, field_name="Avatar")

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "avatar",
            "avatar_url",
            "date_joined",
            "is_active",
        ]
        # PATCH /users/me/ may change the name and avatar only: an email change
        # would skip allauth's verification, and is_active is the staff's.
        read_only_fields = ["id", "username", "email", "is_active", "date_joined", "avatar_url"]
        extra_kwargs = {"avatar": {"write_only": True}}  # Don't expose file path in responses

    def get_avatar_url(self, obj):
        """Return avatar URL or None."""
        if obj.avatar:
            request = self.context.get("request")
            if request:
                return request.build_absolute_uri(obj.avatar.url)
            return obj.avatar.url
        return None

    def validate_avatar(self, value):
        """
        Comprehensive avatar validation using reusable validator.

        Validates:
        1. File extension (whitelist approach)
        2. MIME type (content-based detection)
        3. File size (5 MB limit)
        4. Image content (Pillow verification)
        5. Image dimensions (50x50 to 2048x2048)

        Args:
            value: UploadedFile instance

        Returns:
            Validated file instance

        Raises:
            serializers.ValidationError: If validation fails
        """
        return self.avatar_validator(value)


class UserProfileSerializer(serializers.ModelSerializer):
    """Serializer for UserProfile model."""

    user = UserSerializer(read_only=True)

    class Meta:
        model = UserProfile
        # Named one by one, so that a new column is neither shown nor writable.
        fields = [
            "id",
            "user",
            "theme",
            "tutor",
            "lesson_tour_seen",
            "programming_languages",
            "skill_level",
            "total_courses_completed",
            "total_exercises_solved",
            "total_study_hours",
            "current_streak",
            "longest_streak",
            "followers_count",
            "following_count",
            "profile_visibility",
            "created_at",
            "updated_at",
        ]
        # The counters are the server's record, not the learner's to set.
        read_only_fields = [
            "user",
            "created_at",
            "updated_at",
            "total_courses_completed",
            "total_exercises_solved",
            "total_study_hours",
            "current_streak",
            "longest_streak",
            "followers_count",
            "following_count",
            # Written only by /auth/lesson-tour/, which checks what goes in.
            "lesson_tour_seen",
        ]
