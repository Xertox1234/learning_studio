"""Recording that a learner asked for a hint on a puzzle.

The client sends this fire-and-forget; the learner never sees the result.
"""

from __future__ import annotations

from typing import cast

from django.http import Http404
from django_ratelimit.decorators import ratelimit
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from wagtail.models import Page

from apps.blog.models import ExercisePage, LessonPage, StepBasedExercisePage
from apps.learning.models import PuzzleHintUse
from apps.users.models import User

PUZZLE_PAGES = (LessonPage, ExercisePage, StepBasedExercisePage)


class PuzzleHintSerializer(serializers.Serializer):
    page_id = serializers.IntegerField()
    puzzle_key = serializers.CharField(max_length=64, allow_blank=True, default="")
    level = serializers.IntegerField(min_value=1, max_value=3)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="60/m", method="POST", block=True)
def record_puzzle_hint(request: Request) -> Response:
    body = PuzzleHintSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    data = body.validated_data

    page = Page.objects.live().public().filter(pk=data["page_id"]).specific().first()
    if not isinstance(page, PUZZLE_PAGES):
        raise Http404

    PuzzleHintUse.objects.create(
        user=cast(User, request.user),  # IsAuthenticated: never anonymous
        page=page,
        puzzle_key=data["puzzle_key"],
        level=data["level"],
    )
    return Response(status=status.HTTP_201_CREATED)
