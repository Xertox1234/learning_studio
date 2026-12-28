"""Asking the tutor robot a question about a lesson card or an exercise."""

from __future__ import annotations

from datetime import timedelta
from typing import cast

from django.conf import settings
from django.db import transaction
from django.http import Http404
from django.utils import timezone
from django_ratelimit.decorators import ratelimit
from rest_framework import serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from wagtail.models import Page

from apps.api.services import lesson_points, scripted_tutor, tutor
from apps.blog.models import CoursePage, ExercisePage, LessonPage, StepBasedExercisePage
from apps.learning.models import TutorExchange
from apps.users.access import tutor_mode
from apps.users.models import User

# Earlier questions on the same card are shown to the model for this long.
HISTORY_WINDOW = timedelta(hours=12)

# How many of one learner's questions may wait for the model at once: each one
# holds a web worker thread. Two, so a learner who moves on to another card
# while an answer is still coming can ask there too.
MAX_WAITING = 2

# Pages the tutor answers on; a course, for its practice cards. Only lessons score points.
TUTOR_PAGES = (LessonPage, ExercisePage, StepBasedExercisePage, CoursePage)


class TutorQuestionSerializer(serializers.Serializer):
    page_id = serializers.IntegerField()
    card_key = serializers.CharField(max_length=64, allow_blank=True, default="")
    message = serializers.CharField(max_length=1000)


def _sent_today(user: User) -> int:
    """Every tutor message sent today, scripted or AI, answered or not."""
    midnight = timezone.now().replace(hour=0, minute=0, second=0, microsecond=0)
    return TutorExchange.objects.filter(user=user, created_at__gte=midnight).count()


def _card_points(user: User, page: Page, card_key: str) -> int | None:
    """What the card is worth now, or None where the question cost nothing."""
    if not isinstance(page, LessonPage):
        return None
    if card_key not in lesson_points.scoring_keys(page) or lesson_points.is_settled(user, page):
        return None
    return lesson_points.card_points(lesson_points.questions_by_card(user, page).get(card_key, 0))


def _limit_reply() -> Response:
    return Response(
        {
            "error": "You have used all of today's tutor messages. They come back tomorrow.",
            "remaining": 0,
        },
        status=status.HTTP_429_TOO_MANY_REQUESTS,
    )


def _waiting(user: User) -> int:
    """The learner's questions the model is answering now.

    A pending row older than the window was left by a request that died, and
    must not hold a place for ever. The model's timeout is per read, so a reply
    that trickles in can outlive the window, as in the project chat.
    """
    stale_before = timezone.now() - timedelta(seconds=tutor.TIMEOUT + 10)
    return TutorExchange.objects.filter(
        user=user, status=TutorExchange.Status.PENDING, created_at__gte=stale_before
    ).count()


def _waiting_reply() -> Response:
    # No `remaining`: the message was not counted.
    return Response(
        {"error": "Wait for the answer to your last question, then ask again."},
        status=status.HTTP_429_TOO_MANY_REQUESTS,
    )


def _lock_and_count(user: User) -> int | None:
    """Lock the learner's row and return the messages left today, or None when none are.

    Call it inside a `transaction.atomic()` and create the row under the same
    lock, so two requests at once cannot both take the last message.
    """
    if User.objects.select_for_update().filter(pk=user.pk).first() is None:
        # Deleted since the request began: nothing may be stored for it.
        raise AuthenticationFailed("User not found", code="user_not_found")
    left = settings.TUTOR_DAILY_LIMIT - _sent_today(user)
    return left if left > 0 else None


def _reserve(
    user: User, page: Page, card_key: str, message: str
) -> tuple[TutorExchange, int] | Response:
    """Count the message against today's limit, or answer why it is refused.

    The learner's row is locked while counting, so two requests at once cannot
    both take the last message or the last place in `MAX_WAITING`. The lock
    ends here, before the model is called.
    Returns the pending row and the messages left after this one.
    """
    with transaction.atomic():
        left = _lock_and_count(user)
        if left is None:
            return _limit_reply()
        if _waiting(user) >= MAX_WAITING:
            return _waiting_reply()
        exchange = TutorExchange.objects.create(
            user=user,
            page=page,
            card_key=card_key,
            question=message,
            status=TutorExchange.Status.PENDING,
        )
    return exchange, left - 1


def _answer_scripted(user: User, page: Page, card_key: str, message: str) -> Response:
    """Reply from the card's own hints: no model, no cost, no points.

    Locks the learner's row as `_reserve` does, so two requests at once can
    neither take the last message nor be given the same hint twice.
    """
    with transaction.atomic():
        left = _lock_and_count(user)
        if left is None:
            return _limit_reply()
        already = TutorExchange.objects.filter(
            user=user,
            page=page,
            card_key=card_key,
            scripted=True,
            created_at__gte=timezone.now() - HISTORY_WINDOW,
        ).count()
        say, is_hint, hints_left = scripted_tutor.scripted_reply(
            cast(tutor.TutorPage, page), card_key, already
        )
        emotion, gesture = ("happy", "point") if is_hint else ("neutral", "none")
        TutorExchange.objects.create(
            user=user,
            page=page,
            card_key=card_key,
            question=message,
            reply=say,
            emotion=emotion,
            gesture=gesture,
            status=TutorExchange.Status.ANSWERED,
            scripted=True,
        )
    return Response(
        {
            "say": say,
            "emotion": emotion,
            "gesture": gesture,
            "remaining": left - 1,
            "card_points": None,
            "mode": "scripted",
            # False for the closing line; after the last hint the panel closes the card itself.
            "hint": is_hint,
            "hints_left": hints_left,
        }
    )


def _history(user: User, page: Page, card_key: str) -> list[TutorExchange]:
    """The learner's last answered turns on this card, oldest first.

    Replies flagged for holding too much code are left out, so the model is
    not shown them as an example of how it answers.
    """
    recent = TutorExchange.objects.filter(
        user=user,
        page=page,
        card_key=card_key,
        status=TutorExchange.Status.ANSWERED,
        scripted=False,
        flagged=False,
        created_at__gte=timezone.now() - HISTORY_WINDOW,
    ).exclude(question="")[: tutor.HISTORY_TURNS]
    return list(reversed(recent))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="12/m", method="POST", block=True)
def ask_tutor(request: Request) -> Response:
    body = TutorQuestionSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    data = body.validated_data
    user = cast(User, request.user)  # IsAuthenticated: never anonymous
    card_key: str = data["card_key"]

    page = Page.objects.live().public().filter(pk=data["page_id"]).specific().first()
    if not isinstance(page, TUTOR_PAGES):
        raise Http404

    try:
        context = tutor.card_context(page, card_key)
    except tutor.UnknownCard:
        raise serializers.ValidationError({"card_key": "This is not a card of the page."}) from None

    # Free courses, and learners past the trial without a subscription, get the
    # card's own hints instead of the model. The server decides, not the page.
    if tutor_mode(user, page) == "scripted":
        return _answer_scripted(user, page, card_key, data["message"])

    if not tutor.is_set_up():
        return Response(
            {"error": "The tutor is not set up on this site yet."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    history = _history(user, page, card_key)
    reserved = _reserve(user, page, card_key, data["message"])
    if isinstance(reserved, Response):
        return reserved
    exchange, remaining = reserved

    try:
        reply = tutor.answer(page, context, history, data["message"], user.pk)
    except tutor.TutorUnavailable as error:
        exchange.status = TutorExchange.Status.FAILED
        exchange.model = error.model
        exchange.cost_usd = error.cost_usd
        exchange.save(update_fields=["status", "model", "cost_usd"])
        # The message was spent, so the learner is told how many are left.
        return Response(
            {
                "error": "The tutor can't answer right now. Try again in a moment.",
                "remaining": remaining,
            },
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    except Exception:
        # A bug, not the model: the row must not wait for ever.
        exchange.status = TutorExchange.Status.FAILED
        exchange.save(update_fields=["status"])
        raise

    exchange.status = TutorExchange.Status.ANSWERED
    # The model's own words, a flagged reply's included: staff review them in the admin.
    exchange.reply = reply.say
    exchange.emotion = reply.emotion
    exchange.gesture = reply.gesture
    exchange.model = reply.model
    exchange.cost_usd = reply.cost_usd
    exchange.flagged = reply.flagged
    exchange.save(
        update_fields=["status", "reply", "emotion", "gesture", "model", "cost_usd", "flagged"]
    )
    say, emotion, gesture = reply.say, reply.emotion, reply.gesture
    if reply.flagged:
        # Too much code is an answer, not a hint: the learner never sees it.
        say, emotion, gesture = tutor.WITHHELD_SAY, "neutral", ""
    return Response(
        {
            "say": say,
            "emotion": emotion,
            "gesture": gesture,
            "remaining": remaining,
            "card_points": _card_points(user, page, card_key),
            "mode": "ai",
        }
    )
