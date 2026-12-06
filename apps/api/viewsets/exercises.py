"""
Exercise system ViewSets for programming exercises, submissions, and progress tracking.
"""

from typing import Any, Optional

from django.db import IntegrityError, transaction
from django.db.models import (
    BooleanField,
    Count,
    Exists,
    IntegerField,
    Max,
    OuterRef,
    Prefetch,
    Q,
    QuerySet,
    Value,
)
from rest_framework import permissions, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.serializers import BaseSerializer

from apps.learning.models import (
    Exercise,
    ExerciseHint,
    ExerciseType,
    ProgrammingLanguage,
    StudentProgress,
    Submission,
    TestCase,
)

from ..mixins import RateLimitMixin
from ..permissions import IsOwnerOrReadOnly
from ..serializers import (
    ExerciseHintSerializer,
    ExerciseLanguageSerializer,
    ExerciseSerializer,
    ExerciseTypeSerializer,
    StudentProgressSerializer,
    SubmissionSerializer,
    TestCaseSerializer,
)
from ..utils.users import signed_in_user


class ProgrammingLanguageViewSet(viewsets.ReadOnlyModelViewSet):
    """ViewSet for ProgrammingLanguage model."""

    queryset = ProgrammingLanguage.objects.filter(is_active=True)
    serializer_class = ExerciseLanguageSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]


class ExerciseTypeViewSet(viewsets.ReadOnlyModelViewSet):
    """ViewSet for ExerciseType model."""

    queryset = ExerciseType.objects.all()
    serializer_class = ExerciseTypeSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]


class ExerciseViewSet(viewsets.ReadOnlyModelViewSet):
    """ViewSet for Exercise model with optimized annotations."""

    queryset = Exercise.objects.filter(is_published=True)  # For router introspection only
    serializer_class = ExerciseSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]

    def get_queryset(self) -> QuerySet[Exercise]:
        """Optimized queryset with annotations to reduce database queries."""
        user = self.request.user
        queryset: QuerySet[Exercise] = super().get_queryset()

        # Filter by lesson
        lesson: Optional[str] = self.request.query_params.get("lesson")
        if lesson:
            queryset = queryset.filter(lesson__slug=lesson)

        # Filter by difficulty
        difficulty: Optional[str] = self.request.query_params.get("difficulty")
        if difficulty:
            queryset = queryset.filter(difficulty_level=difficulty)

        # Filter by programming language
        language: Optional[str] = self.request.query_params.get("language")
        if language:
            queryset = queryset.filter(programming_language__slug=language)

        # Apply select_related for foreign keys
        queryset = queryset.select_related("lesson", "exercise_type", "programming_language")

        # The serializer shows only the test cases a learner may read; one
        # query fetches them for the whole page of exercises.
        queryset = queryset.prefetch_related(
            Prefetch(
                "test_cases",
                queryset=TestCase.objects.shown_to_learners(),
                to_attr="learner_test_cases",
            )
        )

        # Add annotations for optimized data retrieval
        if user.is_authenticated:
            # Subquery for user submissions
            user_submission = Submission.objects.filter(exercise=OuterRef("pk"), user=user)

            queryset = queryset.annotate(
                # Total submissions across all users
                submission_count=Count("submissions", distinct=True),
                # Check if current user has submitted
                user_has_submitted=Exists(user_submission),
                # User's best score
                user_best_score=Max("submissions__score", filter=Q(submissions__user=user)),
            )
        else:
            # For unauthenticated users, only provide submission count
            queryset = queryset.annotate(
                submission_count=Count("submissions", distinct=True),
                # annotate() takes expressions only, not bare values.
                user_has_submitted=Value(False, output_field=BooleanField()),
                user_best_score=Value(None, output_field=IntegerField()),
            )

        return queryset

    @action(detail=True, methods=["get"])
    def test_cases(self, request: Request, pk: Optional[int] = None) -> Response:
        """Get sample test cases for exercise."""
        exercise: Exercise = self.get_object()
        test_cases: QuerySet[TestCase] = exercise.test_cases.shown_to_learners()
        serializer: TestCaseSerializer = TestCaseSerializer(test_cases, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=["get"], permission_classes=[permissions.IsAuthenticated])
    def hints(self, request: Request, pk: Optional[int] = None) -> Response:
        """Get available hints for exercise."""
        exercise: Exercise = self.get_object()
        hints: QuerySet[ExerciseHint] = exercise.hints.all().order_by("order", "id")
        serializer: ExerciseHintSerializer = ExerciseHintSerializer(
            hints, many=True, context={"request": request}
        )
        return Response(serializer.data)


class SubmissionViewSet(RateLimitMixin, viewsets.ReadOnlyModelViewSet):
    """
    A learner's own submissions, read only.

    Code is submitted through `v1/exercises/<id>/submit/`
    (`submit_exercise_code`), the one route that runs and grades it. This
    viewset used to accept POST and grade through the older evaluator; it
    never worked, and a second code-running route is not wanted.
    """

    serializer_class = SubmissionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self) -> QuerySet[Submission]:
        return Submission.objects.filter(user=signed_in_user(self.request)).select_related(
            "exercise"
        )


class TestCaseViewSet(viewsets.ReadOnlyModelViewSet):
    """ViewSet for TestCase model."""

    queryset = TestCase.objects.shown_to_learners()
    serializer_class = TestCaseSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]


class StudentProgressViewSet(viewsets.ModelViewSet):
    """
    A learner's own progress records.

    The submit endpoint keeps the counters; a learner writes only notes,
    bookmark and time spent, and cannot delete the record.
    """

    serializer_class = StudentProgressSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwnerOrReadOnly]
    http_method_names = ["get", "post", "put", "patch", "head", "options"]

    def get_queryset(self) -> QuerySet[StudentProgress]:
        return StudentProgress.objects.filter(user=signed_in_user(self.request)).select_related(
            "exercise"
        )

    def perform_create(self, serializer: BaseSerializer[Any]) -> None:
        # The serializer checks for an existing row, but a submission can
        # create it between that check and this insert.
        try:
            with transaction.atomic():
                serializer.save(user=self.request.user)
        except IntegrityError:
            raise ValidationError(
                {"exercise_id": "You already have a progress record for this exercise."}
            ) from None


class ExerciseHintViewSet(viewsets.ReadOnlyModelViewSet):
    """Hints of published exercises; the serializer holds back locked text."""

    queryset = ExerciseHint.objects.filter(exercise__is_published=True).order_by(
        "exercise_id", "order", "id"
    )
    serializer_class = ExerciseHintSerializer
    permission_classes = [permissions.IsAuthenticated]
