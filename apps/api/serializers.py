"""
Serializers for Python Learning Studio API.
Handles serialization/deserialization of all model data.
"""

from typing import Any, cast

from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from rest_framework import serializers

from apps.learning.exercise_models import ProgrammingLanguage as ExerciseProgrammingLanguage
from apps.learning.models import (
    Category,
    CodeReview,
    Course,
    CourseEnrollment,
    CourseReview,
    Discussion,
    DiscussionReply,
    Exercise,
    ExerciseHint,
    ExerciseType,
    LearningBuddy,
    LearningPath,
    LearningSession,
    Lesson,
    Notification,
    PeerReview,
    StudentProgress,
    StudyGroup,
    StudyGroupPost,
    Submission,
    TestCase,
    UserProgress,
)
from apps.users.models import Achievement, ProgrammingLanguage, UserProfile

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
        read_only_fields = ["id", "date_joined", "avatar_url"]
        extra_kwargs = {
            "avatar": {"write_only": True}  # Don't expose file path in responses
        }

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
        fields = "__all__"
        read_only_fields = ["user", "created_at", "updated_at"]


class AchievementSerializer(serializers.ModelSerializer):
    """
    Serializer for Achievement model with secure icon upload validation.

    Security Features:
    - Extension whitelist (JPEG, PNG, GIF, WEBP only)
    - MIME type validation via python-magic
    - File size limits (5 MB max)
    - Image content validation via Pillow
    - Dimension restrictions (50x50 to 2048x2048)
    """

    icon_url = serializers.SerializerMethodField()
    icon_validator = ImageUploadValidator(
        max_size_mb=5, allow_gif=True, field_name="Achievement Icon"
    )

    class Meta:
        model = Achievement
        fields = "__all__"
        read_only_fields = ["id", "created_at", "icon_url"]
        extra_kwargs = {"icon": {"write_only": True}}

    def get_icon_url(self, obj):
        """Return icon URL or None."""
        if obj.icon:
            request = self.context.get("request")
            if request:
                return request.build_absolute_uri(obj.icon.url)
            return obj.icon.url
        return None

    def validate_icon(self, value):
        """
        Comprehensive icon validation using reusable validator.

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
        return self.icon_validator(value)


# Learning Management Serializers
class CategorySerializer(serializers.ModelSerializer):
    """Serializer for Category model."""

    subcategories: serializers.StringRelatedField[Any] = serializers.StringRelatedField(
        many=True, read_only=True
    )
    course_count = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = "__all__"
        read_only_fields = ["created_at", "updated_at"]

    def get_course_count(self, obj: Category) -> int:
        """Published courses in the category.

        Uses the `published_course_count` annotation when the queryset supplies
        it (see `categories_with_counts` in viewsets/learning.py) and falls back
        to a query for a category loaded some other way.
        """
        annotated = getattr(obj, "published_course_count", None)
        if annotated is not None:
            return int(annotated)
        return obj.courses.filter(is_published=True).count()


class CourseSerializer(serializers.ModelSerializer):
    """
    Serializer for Course model with secure image upload validation and optimized queries.

    Security Features:
    - Extension whitelist (JPEG, PNG, WEBP only for course images)
    - MIME type validation via python-magic
    - File size limits (10 MB max for course materials)
    - Image content validation via Pillow
    - Dimension restrictions (50x50 to 2048x2048)

    Performance Optimizations:
    - Uses annotated fields (enrollment_count, user_enrolled) from ViewSet
    - Eliminates N+1 queries by reading pre-computed database annotations
    """

    instructor = UserSerializer(read_only=True)
    category = CategorySerializer(read_only=True)
    category_id = serializers.IntegerField(write_only=True)
    instructor_id = serializers.IntegerField(write_only=True)

    # Annotated fields from ViewSet queryset (performance optimization)
    enrollment_count = serializers.IntegerField(read_only=True)
    user_enrolled = serializers.BooleanField(read_only=True)

    # Computed fields using source (efficient with select_related)
    instructor_name = serializers.CharField(source="instructor.get_full_name", read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True)

    # Image URL fields
    thumbnail_url = serializers.SerializerMethodField()
    banner_url = serializers.SerializerMethodField()

    # Course images have higher size limit (10 MB) and no GIF support
    course_image_validator = ImageUploadValidator(
        max_size_mb=10, allow_gif=False, field_name="Course Image"
    )

    class Meta:
        model = Course
        fields = [
            "id",
            "title",
            "slug",
            "description",
            "short_description",
            "instructor",
            "instructor_name",
            "instructor_id",
            "category",
            "category_name",
            "category_id",
            "difficulty_level",
            "enrollment_count",  # Annotated for performance
            "user_enrolled",  # Annotated for performance
            "is_published",
            "created_at",
            "updated_at",
            "published_at",
            "total_lessons",
            "total_enrollments",
            "average_rating",
            "total_reviews",
            "thumbnail",
            "thumbnail_url",
            "banner_image",
            "banner_url",
            "estimated_duration",
            "prerequisites",
        ]
        read_only_fields = [
            "created_at",
            "updated_at",
            "published_at",
            "total_lessons",
            "total_enrollments",
            "average_rating",
            "total_reviews",
            "thumbnail_url",
            "banner_url",
            "enrollment_count",
            "user_enrolled",
        ]
        extra_kwargs = {
            "thumbnail": {"write_only": True},
            "banner_image": {"write_only": True},
            "instructor_id": {"write_only": True},
            "category_id": {"write_only": True},
        }

    def get_thumbnail_url(self, obj):
        """Return thumbnail URL or None."""
        if obj.thumbnail:
            request = self.context.get("request")
            if request:
                return request.build_absolute_uri(obj.thumbnail.url)
            return obj.thumbnail.url
        return None

    def get_banner_url(self, obj):
        """Return banner image URL or None."""
        if obj.banner_image:
            request = self.context.get("request")
            if request:
                return request.build_absolute_uri(obj.banner_image.url)
            return obj.banner_image.url
        return None

    def validate_thumbnail(self, value):
        """
        Validate course thumbnail image using reusable validator.

        Validates:
        1. File extension (whitelist approach)
        2. MIME type (content-based detection)
        3. File size (10 MB limit for course materials)
        4. Image content (Pillow verification)
        5. Image dimensions (50x50 to 2048x2048)

        Args:
            value: UploadedFile instance

        Returns:
            Validated file instance

        Raises:
            serializers.ValidationError: If validation fails
        """
        # Use shared validator with custom field name
        validator = ImageUploadValidator(max_size_mb=10, allow_gif=False, field_name="Thumbnail")
        return validator(value)

    def validate_banner_image(self, value):
        """
        Validate course banner image using reusable validator.

        Validates:
        1. File extension (whitelist approach)
        2. MIME type (content-based detection)
        3. File size (10 MB limit for course materials)
        4. Image content (Pillow verification)
        5. Image dimensions (50x50 to 2048x2048)

        Args:
            value: UploadedFile instance

        Returns:
            Validated file instance

        Raises:
            serializers.ValidationError: If validation fails
        """
        # Use shared validator with custom field name
        validator = ImageUploadValidator(max_size_mb=10, allow_gif=False, field_name="Banner")
        return validator(value)


class LessonSerializer(serializers.ModelSerializer):
    """Serializer for Lesson model with optimized annotated fields."""

    course = CourseSerializer(read_only=True)
    course_id = serializers.IntegerField(write_only=True)
    next_lesson = serializers.SerializerMethodField()
    previous_lesson = serializers.SerializerMethodField()
    user_progress = serializers.SerializerMethodField()

    # Annotated fields for optimization
    completion_count = serializers.IntegerField(read_only=True, required=False)
    user_completed = serializers.BooleanField(read_only=True, required=False)

    class Meta:
        model = Lesson
        fields = "__all__"
        read_only_fields = ["created_at", "updated_at"]

    def get_next_lesson(self, obj):
        next_lesson = obj.get_next_lesson()
        if next_lesson:
            return {"id": next_lesson.id, "title": next_lesson.title, "slug": next_lesson.slug}
        return None

    def get_previous_lesson(self, obj):
        prev_lesson = obj.get_previous_lesson()
        if prev_lesson:
            return {"id": prev_lesson.id, "title": prev_lesson.title, "slug": prev_lesson.slug}
        return None

    def get_user_progress(self, obj):
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            try:
                progress = UserProgress.objects.get(user=request.user, lesson=obj)
                return {
                    "started": progress.started,
                    "completed": progress.completed,
                    "time_spent": progress.time_spent,
                    "bookmarked": progress.bookmarked,
                }
            except UserProgress.DoesNotExist:
                return None
        return None


class CourseEnrollmentSerializer(serializers.ModelSerializer):
    """Serializer for CourseEnrollment model."""

    user = UserSerializer(read_only=True)
    course = CourseSerializer(read_only=True)
    course_id = serializers.IntegerField(write_only=True)

    class Meta:
        model = CourseEnrollment
        fields = "__all__"
        read_only_fields = ["user", "enrolled_at", "last_activity", "progress_percentage"]


class UserProgressSerializer(serializers.ModelSerializer):
    """Serializer for UserProgress model."""

    user = UserSerializer(read_only=True)
    lesson = LessonSerializer(read_only=True)
    lesson_id = serializers.IntegerField(write_only=True)

    class Meta:
        model = UserProgress
        fields = "__all__"
        read_only_fields = ["user", "started_at", "completed_at", "last_accessed"]


class LearningPathSerializer(serializers.ModelSerializer):
    """Serializer for LearningPath model."""

    creator = UserSerializer(read_only=True)
    courses = CourseSerializer(many=True, read_only=True)

    class Meta:
        model = LearningPath
        fields = "__all__"
        read_only_fields = ["creator", "created_at", "updated_at"]


class CourseReviewSerializer(serializers.ModelSerializer):
    """Serializer for CourseReview model."""

    user = UserSerializer(read_only=True)
    course = CourseSerializer(read_only=True)
    course_id = serializers.IntegerField(write_only=True)

    class Meta:
        model = CourseReview
        fields = "__all__"
        read_only_fields = ["user", "created_at", "updated_at"]


# Exercise System Serializers
class ProgrammingLanguageSerializer(serializers.ModelSerializer):
    """
    Serializer for ProgrammingLanguage model with secure icon upload validation.

    Security Features:
    - Extension whitelist (JPEG, PNG, GIF, WEBP only)
    - MIME type validation via python-magic
    - File size limits (5 MB max)
    - Image content validation via Pillow
    - Dimension restrictions (50x50 to 2048x2048)

    Note: SVG support removed due to XSS risk (embedded JavaScript)
    """

    exercise_count = serializers.SerializerMethodField()
    icon_url = serializers.SerializerMethodField()
    icon_validator = ImageUploadValidator(max_size_mb=5, allow_gif=True, field_name="Language Icon")

    class Meta:
        model = ProgrammingLanguage
        fields = "__all__"
        read_only_fields = ["created_at", "icon_url"]
        extra_kwargs = {"icon": {"write_only": True}}

    def get_exercise_count(self, obj):
        return obj.exercises.filter(is_published=True).count()

    def get_icon_url(self, obj):
        """Return icon URL or None."""
        if obj.icon:
            request = self.context.get("request")
            if request:
                return request.build_absolute_uri(obj.icon.url)
            return obj.icon.url
        return None

    def validate_icon(self, value):
        """
        Comprehensive icon validation using reusable validator.

        Validates:
        1. File extension (whitelist approach, no SVG for XSS prevention)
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
        return self.icon_validator(value)


class ExerciseLanguageSerializer(serializers.ModelSerializer):
    """
    The language of an exercise: `apps.learning`'s ProgrammingLanguage.

    `ProgrammingLanguageSerializer` above is for the model of the same name
    in `apps.users`, which has an icon; using it on this model raises.
    """

    class Meta:
        model = ExerciseProgrammingLanguage
        fields = ["id", "name", "slug", "file_extension", "syntax_highlighter", "is_active"]


class ExerciseTypeSerializer(serializers.ModelSerializer):
    """Serializer for ExerciseType model."""

    class Meta:
        model = ExerciseType
        fields = "__all__"


class TestCaseSerializer(serializers.ModelSerializer):
    """Serializer for TestCase model."""

    class Meta:
        model = TestCase
        fields = "__all__"
        read_only_fields = ["created_at"]


class ExerciseSerializer(serializers.ModelSerializer):
    """Serializer for Exercise model with optimized annotated fields."""

    lesson = LessonSerializer(read_only=True)
    exercise_type = ExerciseTypeSerializer(read_only=True)
    programming_language = ExerciseLanguageSerializer(read_only=True)
    lesson_id = serializers.IntegerField(write_only=True)
    exercise_type_id = serializers.IntegerField(write_only=True)
    programming_language_id = serializers.IntegerField(write_only=True)

    # Only the test cases a learner may read; see get_test_cases.
    test_cases = serializers.SerializerMethodField()

    # Annotated fields from ViewSet queryset (no database queries)
    submission_count = serializers.IntegerField(read_only=True)
    user_has_submitted = serializers.BooleanField(read_only=True)
    user_best_score = serializers.IntegerField(read_only=True, allow_null=True)

    # Legacy fields using SerializerMethodField (fallback for compatibility)
    user_progress = serializers.SerializerMethodField()
    success_rate = serializers.SerializerMethodField()

    class Meta:
        model = Exercise
        # Named one by one, never '__all__': `solution_code` and
        # `expected_output` are the answer and must not leave the server,
        # and a field added to the model later stays private until it is
        # listed here.
        fields = [
            "id",
            "title",
            "slug",
            "description",
            "instructions",
            "lesson",
            "lesson_id",
            "exercise_type",
            "exercise_type_id",
            "programming_language",
            "programming_language_id",
            "difficulty_level",
            "starter_code",
            "estimated_time",
            "points",
            "is_published",
            "order",
            "ai_generated_hints",
            "ai_common_mistakes",
            "ai_learning_notes",
            "execution_timeout",
            "memory_limit",
            "allow_imports",
            "total_submissions",
            "successful_submissions",
            "average_attempts",
            "created_at",
            "updated_at",
            "test_cases",
            "submission_count",
            "user_has_submitted",
            "user_best_score",
            "user_progress",
            "success_rate",
        ]
        read_only_fields = [
            "created_at",
            "updated_at",
            "total_submissions",
            "successful_submissions",
            "average_attempts",
        ]

    def get_test_cases(self, obj: Exercise) -> list[dict[str, Any]]:
        """Sample test cases only; hidden ones hold the answers."""
        # A view that lists exercises prefetches these into
        # `learner_test_cases`; without it, one query per exercise.
        cases = getattr(obj, "learner_test_cases", None)
        if cases is None:
            cases = obj.test_cases.shown_to_learners()
        # With many=True, .data is a list; the stubs say a dict.
        return cast("list[dict[str, Any]]", TestCaseSerializer(cases, many=True).data)

    def get_user_progress(self, obj):
        """Legacy method - prefer using annotated fields (user_has_submitted, user_best_score)."""
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            # Use annotated fields if available (from optimized ViewSet)
            if hasattr(obj, "user_has_submitted") and hasattr(obj, "user_best_score"):
                return {
                    "started": obj.user_has_submitted,
                    "completed": obj.user_best_score is not None and obj.user_best_score >= 80,
                    "best_score": obj.user_best_score or 0,
                    "total_attempts": 0,  # Not included in annotation for performance
                }

            # Fallback to database query (for backwards compatibility)
            try:
                progress = StudentProgress.objects.get(user=request.user, exercise=obj)
                return {
                    "started": progress.started,
                    "completed": progress.completed,
                    "best_score": progress.best_score,
                    "total_attempts": progress.total_attempts,
                }
            except StudentProgress.DoesNotExist:
                return None
        return None

    def get_success_rate(self, obj):
        return obj.get_success_rate()


class SubmissionSerializer(serializers.ModelSerializer):
    """Serializer for Submission model."""

    user = UserSerializer(read_only=True)
    exercise = ExerciseSerializer(read_only=True)
    exercise_id = serializers.IntegerField(write_only=True)
    test_results = serializers.SerializerMethodField()

    class Meta:
        model = Submission
        fields = "__all__"
        read_only_fields = [
            "user",
            "submission_id",
            "submitted_at",
            "processed_at",
            "status",
            "score",
            "passed_tests",
            "total_tests",
            "execution_time",
            "memory_used",
            "output",
            "error_message",
        ]

    def get_test_results(self, obj):
        return [
            {
                "test_case_name": result.test_case.name,
                "passed": result.passed,
                "actual_output": result.actual_output,
                "execution_time": result.execution_time,
                "error_message": result.error_message,
            }
            for result in obj.test_results.all()
        ]


class StudentProgressSerializer(serializers.ModelSerializer):
    """Serializer for StudentProgress model."""

    user = UserSerializer(read_only=True)
    exercise = ExerciseSerializer(read_only=True)
    exercise_id = serializers.IntegerField(write_only=True)

    class Meta:
        model = StudentProgress
        fields = [
            "id",
            "user",
            "exercise",
            "exercise_id",
            "started",
            "completed",
            "best_score",
            "total_attempts",
            "started_at",
            "completed_at",
            "total_time_spent",
            "hints_used",
            "ai_help_requested",
            "personal_notes",
            "bookmarked",
            "last_attempt_at",
            "created_at",
        ]
        # What the server records about a learner's work is read only: the
        # submit endpoint writes it. A learner may write only their notes,
        # their bookmark and the time they report.
        read_only_fields = [
            "user",
            "started",
            "completed",
            "best_score",
            "total_attempts",
            "started_at",
            "completed_at",
            "hints_used",
            "ai_help_requested",
            "last_attempt_at",
            "created_at",
        ]

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        if self.instance is not None:
            # Only needed to create a row; see validate.
            self.fields["exercise_id"].required = False

    def update(self, instance: StudentProgress, validated_data: dict[str, Any]) -> StudentProgress:
        # Write only what the learner sent. A plain save() would write every
        # column from this copy, undoing an attempt the submit endpoint
        # recorded meanwhile, and would move `last_attempt_at` (auto_now).
        for name, value in validated_data.items():
            setattr(instance, name, value)
        if validated_data:
            instance.save(update_fields=list(validated_data))
        return instance

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if self.instance is not None:
            # A row stays with its exercise; moving it would carry the
            # recorded score and completion to another one.
            sent = attrs.pop("exercise_id", None)
            if sent is not None and sent != self.instance.exercise_id:
                raise serializers.ValidationError(
                    {"exercise_id": "A progress record cannot be moved to another exercise."}
                )
            return attrs
        exercise_id = attrs.get("exercise_id")
        if (
            exercise_id is None
            or not Exercise.objects.filter(pk=exercise_id, is_published=True).exists()
        ):
            raise serializers.ValidationError({"exercise_id": "No such exercise."})
        request = self.context.get("request")
        if (
            request
            and StudentProgress.objects.filter(user=request.user, exercise_id=exercise_id).exists()
        ):
            raise serializers.ValidationError(
                {"exercise_id": "You already have a progress record for this exercise."}
            )
        return attrs


# Submission statuses that count as a failed attempt.
FAILED_SUBMISSION_STATUSES = ("failed", "error", "timeout", "memory_exceeded")


class ExerciseHintSerializer(serializers.ModelSerializer):
    """
    A hint, with its text only once the learner has unlocked it.

    A hint unlocks after `unlock_after_attempts` failed submissions to its
    exercise, or once the learner has passed it. Both come from the
    learner's `Submission` rows, which only the submit endpoint creates.
    """

    content = serializers.SerializerMethodField()
    is_unlocked = serializers.SerializerMethodField()

    class Meta:
        model = ExerciseHint
        # Named one by one: `content` is sent only through get_content.
        fields = [
            "id",
            "exercise",
            "title",
            "content",
            "order",
            "unlock_after_attempts",
            "point_penalty",
            "is_unlocked",
        ]
        read_only_fields = fields

    def _attempts(self, exercise_id: int) -> tuple[int, int]:
        """The learner's (failed, passed) submissions to one exercise; one query per request."""
        counts: dict[int, tuple[int, int]] | None = self.context.get("_hint_attempts")
        if counts is None:
            request = self.context.get("request")
            counts = {}
            if request and request.user.is_authenticated:
                rows = (
                    Submission.objects.filter(user=request.user)
                    .order_by()
                    .values("exercise_id")
                    .annotate(
                        failed=Count("id", filter=Q(status__in=FAILED_SUBMISSION_STATUSES)),
                        passed=Count("id", filter=Q(status="passed")),
                    )
                    .values_list("exercise_id", "failed", "passed")
                )
                counts = {exercise: (failed, passed) for exercise, failed, passed in rows}
            # The context is a plain dict; the stubs type it read-only.
            self.context["_hint_attempts"] = counts  # type: ignore[index]
        return counts.get(exercise_id, (0, 0))

    def get_is_unlocked(self, obj: ExerciseHint) -> bool:
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False
        if request.user.is_staff:
            return True
        failed, passed = self._attempts(obj.exercise_id)
        return passed > 0 or failed >= obj.unlock_after_attempts

    def get_content(self, obj: ExerciseHint) -> str | None:
        return obj.content if self.get_is_unlocked(obj) else None


# Community Features Serializers
class DiscussionSerializer(serializers.ModelSerializer):
    """Serializer for Discussion model."""

    author = UserSerializer(read_only=True)
    course = CourseSerializer(read_only=True)
    lesson = LessonSerializer(read_only=True)
    exercise = ExerciseSerializer(read_only=True)

    course_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    lesson_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    exercise_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)

    reply_count = serializers.IntegerField(read_only=True)
    context_display = serializers.SerializerMethodField()

    class Meta:
        model = Discussion
        fields = "__all__"
        read_only_fields = [
            "author",
            "slug",
            "created_at",
            "updated_at",
            "last_activity_at",
            "reply_count",
            "view_count",
            "upvotes",
            "downvotes",
        ]

    def get_context_display(self, obj):
        return obj.get_context_display()


class DiscussionReplySerializer(serializers.ModelSerializer):
    """Serializer for DiscussionReply model."""

    author = UserSerializer(read_only=True)
    discussion = DiscussionSerializer(read_only=True)
    parent_reply: serializers.PrimaryKeyRelatedField[Any] = serializers.PrimaryKeyRelatedField(
        read_only=True
    )
    discussion_id = serializers.IntegerField(write_only=True)
    parent_reply_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)

    child_replies = serializers.SerializerMethodField()

    class Meta:
        model = DiscussionReply
        fields = "__all__"
        read_only_fields = ["author", "created_at", "updated_at", "upvotes", "downvotes"]

    def get_child_replies(self, obj):
        if hasattr(obj, "child_replies"):
            return DiscussionReplySerializer(
                obj.child_replies.all(), many=True, context=self.context
            ).data
        return []


class StudyGroupSerializer(serializers.ModelSerializer):
    """Serializer for StudyGroup model."""

    creator = UserSerializer(read_only=True)
    course = CourseSerializer(read_only=True)
    course_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)

    member_count = serializers.SerializerMethodField()
    is_member = serializers.SerializerMethodField()

    class Meta:
        model = StudyGroup
        fields = "__all__"
        read_only_fields = ["creator", "created_at", "updated_at"]

    def get_member_count(self, obj):
        return obj.member_count

    def get_is_member(self, obj):
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            return obj.members.filter(id=request.user.id).exists()
        return False


class StudyGroupPostSerializer(serializers.ModelSerializer):
    """Serializer for StudyGroupPost model."""

    author = UserSerializer(read_only=True)
    study_group = StudyGroupSerializer(read_only=True)
    study_group_id = serializers.IntegerField(write_only=True)

    class Meta:
        model = StudyGroupPost
        fields = "__all__"
        read_only_fields = ["author", "created_at", "updated_at", "likes", "replies_count"]


class PeerReviewSerializer(serializers.ModelSerializer):
    """Serializer for PeerReview model."""

    author = UserSerializer(read_only=True)
    programming_language = ExerciseLanguageSerializer(read_only=True)
    exercise = ExerciseSerializer(read_only=True)
    lesson = LessonSerializer(read_only=True)

    programming_language_id = serializers.IntegerField(write_only=True)
    exercise_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    lesson_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)

    review_count = serializers.SerializerMethodField()

    class Meta:
        model = PeerReview
        fields = "__all__"
        read_only_fields = ["author", "created_at", "updated_at", "completed_reviews"]

    def get_review_count(self, obj):
        return obj.reviews.count()


class CodeReviewSerializer(serializers.ModelSerializer):
    """Serializer for CodeReview model."""

    reviewer = UserSerializer(read_only=True)
    peer_review = PeerReviewSerializer(read_only=True)
    peer_review_id = serializers.IntegerField(write_only=True)

    average_rating = serializers.SerializerMethodField()

    class Meta:
        model = CodeReview
        fields = "__all__"
        read_only_fields = ["reviewer", "created_at", "updated_at"]

    def get_average_rating(self, obj):
        return obj.average_rating


class LearningBuddySerializer(serializers.ModelSerializer):
    """Serializer for LearningBuddy model."""

    user1 = UserSerializer(read_only=True)
    user2 = UserSerializer(read_only=True)
    user2_id = serializers.IntegerField(write_only=True)

    class Meta:
        model = LearningBuddy
        fields = "__all__"
        read_only_fields = ["user1", "created_at", "updated_at"]


class LearningSessionSerializer(serializers.ModelSerializer):
    """Serializer for LearningSession model."""

    organizer = UserSerializer(read_only=True)
    participants = UserSerializer(many=True, read_only=True)
    participant_count = serializers.SerializerMethodField()
    is_participant = serializers.SerializerMethodField()

    class Meta:
        model = LearningSession
        fields = "__all__"
        read_only_fields = ["organizer", "created_at", "updated_at"]

    def get_participant_count(self, obj):
        return obj.participant_count

    def get_is_participant(self, obj):
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            return obj.participants.filter(id=request.user.id).exists()
        return False


class NotificationSerializer(serializers.ModelSerializer):
    """Serializer for Notification model."""

    user = UserSerializer(read_only=True)

    class Meta:
        model = Notification
        fields = "__all__"
        read_only_fields = ["user", "created_at", "read_at"]


# Custom API Response Serializers
class CodeExecutionRequestSerializer(serializers.Serializer):
    """Serializer for code execution requests."""

    # The same limit execute_code applies to v1/execute/.
    code = serializers.CharField(max_length=10000)
    language = serializers.CharField(default="python")

    def validate_language(self, value: str) -> str:
        # Only Python can be run; anything else used to be run as Python.
        if value.lower() not in ("python", "python3", "py"):
            raise serializers.ValidationError("Only Python code can be run.")
        return value

    test_inputs = serializers.ListField(child=serializers.CharField(), required=False, default=list)
    timeout = serializers.IntegerField(default=10, min_value=1, max_value=60)


class CodeExecutionResponseSerializer(serializers.Serializer):
    """Serializer for code execution responses."""

    success = serializers.BooleanField()
    output = serializers.CharField()
    error = serializers.CharField()
    execution_time = serializers.FloatField()
    memory_used = serializers.FloatField()


class AIAssistanceRequestSerializer(serializers.Serializer):
    """Serializer for AI assistance requests."""

    assistance_type = serializers.ChoiceField(
        choices=[
            ("code_explanation", "Code Explanation"),
            ("error_help", "Error Help"),
            ("hint_generation", "Hint Generation"),
            ("code_review", "Code Review"),
            ("exercise_generation", "Exercise Generation"),
            # Handled by AIAssistanceView and sent by the React assistant, but
            # missing here, so every such request was rejected with a 400.
            ("contextual_chat", "Contextual Chat"),
            ("real_world_examples", "Real World Examples"),
            ("debugging_guidance", "Debugging Guidance"),
            ("struggle_analysis", "Struggle Analysis"),
        ]
    )
    content = serializers.CharField()
    # A field named like Serializer.context. DRF moves declared fields off
    # the class, so self.context still works.
    context = serializers.CharField(required=False, default="")  # type: ignore[assignment]
    difficulty_level = serializers.CharField(required=False, default="beginner")


class AIAssistanceResponseSerializer(serializers.Serializer):
    """Serializer for AI assistance responses."""

    assistance_type = serializers.CharField()
    response = serializers.CharField()
    success = serializers.BooleanField()
    error_message = serializers.CharField(required=False)
