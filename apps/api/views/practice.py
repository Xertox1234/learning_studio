"""Practice on weak spots: a set of questions, and how each one went.

The website and the phone app use the same two routes.
"""

from __future__ import annotations

from django.http import Http404
from django_ratelimit.decorators import ratelimit
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from apps.api.content_serializers.streamfield import serialize_streamfield
from apps.api.request_user import signed_in_user
from apps.api.services import practice


class PracticeAnswerSerializer(serializers.Serializer):
    set_id = serializers.UUIDField()
    question = serializers.IntegerField(min_value=1, max_value=2**63 - 1)
    correct = serializers.BooleanField()
    # A hint was used on the card, or the tutor asked about it, before this try.
    helped = serializers.BooleanField(default=False)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="60/m", method="GET", block=True)
def practice_set(request: Request) -> Response:
    """The questions to practise now; `cards` is empty when nothing is due.

    A set is about one course: `?course=<slug>`, or else the one most in need.
    `cards` has the form of a lesson's `content`, with the `skill` of each. A
    card's `id` is the `question` to answer with, and with the course's `id` it
    is what the tutor is asked about.
    """
    chosen = practice.choose_set(signed_in_user(request), request.query_params.get("course"))
    course = chosen.course
    cards = serialize_streamfield(practice.as_stream(chosen.questions), request)
    return Response(
        {
            "set_id": str(chosen.set_id),
            "course": course
            and {
                "id": course.pk,
                "slug": course.slug,
                "title": course.title,
                "is_free": course.tutor_is_free,
            },
            "skills": practice.skill_names(chosen),
            "cards": [
                {**card, "skill": question.skill}
                for card, question in zip(cards, chosen.questions, strict=True)
            ],
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="60/m", method="POST", block=True)
def practice_answer(request: Request) -> Response:
    """Save the first try at a question of a set; a second one for the same set changes nothing."""
    body = PracticeAnswerSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    data = body.validated_data
    created = practice.record(
        signed_in_user(request),
        data["set_id"],
        data["question"],
        correct=data["correct"],
        helped=data["helped"],
    )
    if created is None:
        raise Http404
    return Response(
        {"saved": created},
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
    )
