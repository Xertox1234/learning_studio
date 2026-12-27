"""The project workspace's AI chat: ask about a project, get files to apply."""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any, cast

from django.conf import settings
from django.db import connection, transaction
from django.http import Http404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from apps.api.services import project_chat
from apps.api.views.projects import ProjectsThrottle, _own_projects
from apps.projects.models import Project, ProjectChatMessage, ProjectChatUsage
from apps.users.access import can_use_ai
from apps.users.models import User

MAX_MESSAGE = 2000
SHOWN_MESSAGES = 50
HISTORY_TURNS = 6
HISTORY_WINDOW = timedelta(hours=12)
# The PostgreSQL advisory lock key that serialises the site-wide busy-cap count.
# Advisory keys share one space across the whole database: a new advisory lock
# anywhere in this project (or in wagtail_forum) must pick a different number.
BUSY_CAP_LOCK = 4_270_001

NO_ACCESS = "AI help is part of a subscription."
NOT_SET_UP = "AI help is not set up on this site yet."
BAD_MESSAGE = "Write a message of up to 2,000 characters."
SLOW_DOWN = "Slow down a little, then try again."
DAILY_LIMIT = "You have used all of today's AI messages. They come back tomorrow."
WAITING = "Wait for the answer to your last message."
BUSY = "AI help is busy right now. Try again in a moment."
COULD_NOT_ANSWER = "The AI could not answer that. Try again in a moment."


class ProjectChatThrottle(SimpleRateThrottle):
    """Six messages a minute per user. The view checks it by hand, in the spec's order."""

    scope = "project_chat"

    def get_cache_key(self, request: Request, view: Any) -> str | None:
        return self.cache_format % {"scope": self.scope, "ident": request.user.pk}


class ChatMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectChatMessage
        fields = ["id", "question", "say", "files", "status", "created_at"]


def _error(message: str, code: int, **extra: Any) -> Response:
    return Response({"error": message, **extra}, status=code)


def _stale_before() -> datetime:
    """A pending row older than this was left by a request that died.

    The window is on purpose not a hard bound on a reply. The SDK's `timeout`
    limits each read, not the whole call, so a reply that trickles in can take
    longer; a GET in the meantime shows the row failed, and the answer, written
    by the still-running request, appears on the next load. That is kept
    rather than adding a total deadline: no live server has yet measured a
    reply that slow, and the late answer is the better outcome for the learner.
    """
    return timezone.now() - timedelta(seconds=settings.PROJECT_CHAT_TIMEOUT + 10)


def _today() -> date:
    """The UTC day, which is the day the limit counts by."""
    return timezone.now().date()  # `now` is in UTC whatever TIME_ZONE says


def _sent_today(user: User, day: date | None = None) -> int:
    """Every chat message the learner sent this UTC day, answered or not.

    Read from the day's counter, which outlives the messages: deleting a
    project deletes its messages but must not give them back.
    """
    sent = (
        ProjectChatUsage.objects.filter(user=user, day=day or _today())
        .values_list("count", flat=True)
        .first()
    )
    return sent or 0


def _project(request: Request, project_id: int) -> Project:
    project = _own_projects(request).filter(pk=project_id).first()
    if project is None:
        raise Http404
    return project


def _clean_message(data: Any) -> str | None:
    message = data.get("message") if isinstance(data, dict) else None
    if not isinstance(message, str):
        return None
    message = message.strip()
    if not message or len(message) > MAX_MESSAGE or "\x00" in message:
        return None
    return message


def _reserve(
    user: User, project: Project, message: str
) -> tuple[ProjectChatMessage, int] | Response:
    """Count the message and create its pending row, or answer why not.

    The learner's row is locked while counting, so two requests at once can
    neither take the last message nor both be waiting. A site-wide advisory
    lock is taken next, so requests from different learners cannot both pass
    the busy cap. The cap and the wait check count only pending rows inside
    the stale window (see `_stale_before`), so a reply slower than the window
    no longer holds a slot. Both locks end here, before the model is called.
    Returns the row and the messages left after it.
    """
    with transaction.atomic():
        if User.objects.select_for_update().filter(pk=user.pk).first() is None:
            # Deleted since the request began: nothing may be stored for it.
            raise AuthenticationFailed("User not found", code="user_not_found")
        # Always after the user's row, so the two locks are taken in one order.
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(%s)", [BUSY_CAP_LOCK])
        today = _today()
        sent = _sent_today(user, today)
        left = settings.PROJECT_CHAT_DAILY_LIMIT - sent
        if left <= 0:
            return _error(DAILY_LIMIT, status.HTTP_429_TOO_MANY_REQUESTS, remaining=0)
        waiting = ProjectChatMessage.objects.filter(
            status=ProjectChatMessage.Status.PENDING, created_at__gte=_stale_before()
        )
        if waiting.filter(user=user).exists():
            return _error(WAITING, status.HTTP_409_CONFLICT)
        if waiting.count() >= settings.PROJECT_CHAT_MAX_CONCURRENT:
            return _error(BUSY, status.HTTP_503_SERVICE_UNAVAILABLE)
        row = ProjectChatMessage.objects.create(user=user, project=project, question=message)
        # Safe to write what was read plus one: the learner's row is locked.
        ProjectChatUsage.objects.update_or_create(
            user=user, day=today, defaults={"count": sent + 1}
        )
    return row, left - 1


def _history(project: Project) -> list[ProjectChatMessage]:
    """The project's last answered turns, oldest first."""
    recent = project.chat_messages.filter(
        status=ProjectChatMessage.Status.ANSWERED,
        created_at__gte=timezone.now() - HISTORY_WINDOW,
    ).order_by("-created_at", "-id")[:HISTORY_TURNS]
    return list(reversed(recent))


class ProjectChatView(APIView):
    permission_classes = [IsAuthenticated]
    # The chat's own six-a-minute limit is checked inside `post`, after the
    # access and message checks, so that its answer comes in the spec's order.
    throttle_classes = [ProjectsThrottle]

    def get(self, request: Request, project_id: int) -> Response:
        project = _project(request, project_id)
        rows = list(project.chat_messages.order_by("-created_at", "-id")[:SHOWN_MESSAGES])
        rows.reverse()
        stale_before = _stale_before()
        stale = [
            row.pk
            for row in rows
            if row.status == ProjectChatMessage.Status.PENDING and row.created_at < stale_before
        ]
        if stale:
            # The request that made these rows died before the model answered.
            ProjectChatMessage.objects.filter(
                pk__in=stale, status=ProjectChatMessage.Status.PENDING
            ).update(status=ProjectChatMessage.Status.FAILED)
            for row in rows:
                if row.pk in stale:
                    row.status = ProjectChatMessage.Status.FAILED
        user = cast(User, request.user)  # IsAuthenticated: never anonymous
        limit = settings.PROJECT_CHAT_DAILY_LIMIT
        return Response(
            {
                "messages": ChatMessageSerializer(rows, many=True).data,
                "remaining": max(0, limit - _sent_today(user)),
                "limit": limit,
            }
        )

    def post(self, request: Request, project_id: int) -> Response:
        project = _project(request, project_id)
        user = cast(User, request.user)  # IsAuthenticated: never anonymous
        if not can_use_ai(user):
            return _error(NO_ACCESS, status.HTTP_403_FORBIDDEN)
        if not project_chat.is_set_up():
            return _error(NOT_SET_UP, status.HTTP_503_SERVICE_UNAVAILABLE)
        message = _clean_message(request.data)
        if message is None:
            return _error(BAD_MESSAGE, status.HTTP_400_BAD_REQUEST)
        throttle = ProjectChatThrottle()
        if not throttle.allow_request(request, self):
            wait = throttle.wait()
            response = _error(SLOW_DOWN, status.HTTP_429_TOO_MANY_REQUESTS)
            if wait is not None:
                response["Retry-After"] = str(max(1, round(wait)))
            return response

        reserved = _reserve(user, project, message)
        if isinstance(reserved, Response):
            return reserved
        row, remaining = reserved

        rows = ProjectChatMessage.objects.filter(pk=row.pk)
        try:
            reply = project_chat.answer(
                list(project.files.all()), _history(project), message, user.pk
            )
            # A savepoint, so a refused write leaves the handler below free to mark the row.
            with transaction.atomic():
                # Updates nothing when the project, and so the row, was deleted meanwhile.
                rows.update(
                    status=ProjectChatMessage.Status.ANSWERED,
                    say=reply.say,
                    files=reply.files,
                    model=reply.model,
                    cost_usd=reply.cost_usd,
                )
        except project_chat.ChatUnavailable as error:
            rows.update(
                status=ProjectChatMessage.Status.FAILED,
                model=error.model,
                cost_usd=error.cost_usd,
            )
            # The message was spent, so the learner is told how many are left.
            return _error(
                COULD_NOT_ANSWER, status.HTTP_503_SERVICE_UNAVAILABLE, remaining=remaining
            )
        except Exception:
            # A bug, or a reply the database refused: the row must not wait for ever.
            rows.update(status=ProjectChatMessage.Status.FAILED)
            raise

        return Response(
            {"id": row.pk, "say": reply.say, "files": reply.files, "remaining": remaining}
        )
