"""Asking the tutor robot a question about a lesson card."""

from __future__ import annotations

from datetime import timedelta
from typing import cast

from django.conf import settings
from django.http import Http404
from django.utils import timezone
from django_ratelimit.decorators import ratelimit
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from wagtail.models import Page

from apps.api.services import lesson_points, tutor
from apps.blog.models import LessonPage
from apps.learning.models import TutorExchange
from apps.users.models import User

# Earlier questions on the same lesson are shown to the model for this long.
HISTORY_WINDOW = timedelta(hours=12)


class TutorQuestionSerializer(serializers.Serializer):
    page_id = serializers.IntegerField()
    card_key = serializers.CharField(max_length=64, allow_blank=True, default="")
    message = serializers.CharField(max_length=1000)


def _sent_today(user: User) -> int:
    midnight = timezone.now().replace(hour=0, minute=0, second=0, microsecond=0)
    return TutorExchange.objects.filter(user=user, created_at__gte=midnight).count()


def _card_points(user: User, page: LessonPage, card_key: str) -> int | None:
    """What the card is worth now, or None where the question cost nothing."""
    if card_key not in lesson_points.scoring_keys(page) or lesson_points.is_settled(user, page):
        return None
    asked = TutorExchange.objects.filter(user=user, page=page, card_key=card_key).count()
    return lesson_points.card_points(asked)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="12/m", method="POST", block=True)
def ask_tutor(request: Request) -> Response:
    body = TutorQuestionSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    data = body.validated_data
    user = cast(User, request.user)  # IsAuthenticated: never anonymous

    page = Page.objects.live().public().filter(pk=data["page_id"]).specific().first()
    if not isinstance(page, LessonPage):
        raise Http404

    if not settings.OPENROUTER_API_KEY:
        return Response(
            {"error": "The tutor is not set up on this site yet."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    limit = settings.TUTOR_DAILY_LIMIT
    sent = _sent_today(user)
    if sent >= limit:
        return Response(
            {"error": "You have used all of today's tutor messages. They come back tomorrow."},
            status=status.HTTP_429_TOO_MANY_REQUESTS,
        )

    recent = TutorExchange.objects.filter(
        user=user, page=page, created_at__gte=timezone.now() - HISTORY_WINDOW
    )[: tutor.HISTORY_TURNS]
    history = list(reversed(recent))

    try:
        reply = tutor.answer(page, data["card_key"], history, data["message"], user.pk)
    except tutor.UnknownCard:
        raise serializers.ValidationError(
            {"card_key": "This is not a card of the lesson."}
        ) from None
    except tutor.TutorUnavailable:
        return Response(
            {"error": "The tutor can't answer right now. Try again in a moment."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    TutorExchange.objects.create(
        user=user,
        page=page,
        card_key=data["card_key"],
        question=data["message"],
        reply=reply.say,
        emotion=reply.emotion,
        gesture=reply.gesture,
        model=reply.model,
        cost_usd=reply.cost_usd,
        flagged=reply.flagged,
    )
    return Response(
        {
            "say": reply.say,
            "emotion": reply.emotion,
            "gesture": reply.gesture,
            "remaining": max(limit - sent - 1, 0),
            "card_points": _card_points(user, page, data["card_key"]),
        }
    )
