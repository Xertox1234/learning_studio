"""Recording how a learner's first try at a lesson card went.

The client sends this in the background; the learner never sees the result.
"""

from __future__ import annotations

from django.http import Http404
from django_ratelimit.decorators import ratelimit
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from apps.api.request_user import signed_in_user
from apps.api.services import first_answers
from apps.api.views.wagtail import _live_lesson


class FirstAnswerSerializer(serializers.Serializer):
    card_key = serializers.CharField(max_length=64)
    correct = serializers.BooleanField()
    hinted = serializers.BooleanField(default=False)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="60/m", method="POST", block=True)
def record_first_answer(request: Request, course_slug: str, lesson_slug: str) -> Response:
    """Save the first try at a quiz or puzzle card; later tries change nothing."""
    lesson = _live_lesson(course_slug, lesson_slug)
    body = FirstAnswerSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    data = body.validated_data

    created = first_answers.record(
        signed_in_user(request),
        lesson.get_parent().specific,
        lesson,
        data["card_key"],
        correct=data["correct"],
        hinted=data["hinted"],
    )
    if created is None:
        raise Http404
    # A body, not an empty reply: the client reads JSON, and takes a failure to read as "not saved".
    return Response(
        {"saved": created}, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK
    )
