"""Practice at any time, for the phone app: what there is, starting a round, how far it is."""

from __future__ import annotations

import uuid
from typing import Any

from django.http import Http404
from django_ratelimit.decorators import ratelimit
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from apps.api.content_serializers.streamfield import serialize_streamfield
from apps.api.request_user import signed_in_user
from apps.api.services import play, practice
from apps.blog.course_import.sessions import session_as_json
from apps.blog.lesson_videos import practice_film_as_json
from apps.learning.models import PracticeRound


class StartSerializer(serializers.Serializer):
    activity = serializers.ChoiceField(
        [PracticeRound.PUZZLES, PracticeRound.FILM, PracticeRound.SESSION]
    )
    subject = serializers.CharField(max_length=20)


class ProgressSerializer(serializers.Serializer):
    solved = serializers.IntegerField(min_value=0, max_value=100)
    first_time = serializers.IntegerField(min_value=0, max_value=100)


def _round_as_json(played: PracticeRound, request: Request) -> dict[str, Any]:
    questions = play.questions_of(played)
    cards = serialize_streamfield(practice.as_stream(questions), request)
    film = practice_film_as_json(played.film.video) if played.film is not None else None
    if film is not None:
        for name in ("src", "poster", "captions"):
            film[name] = request.build_absolute_uri(film[name])
    return {
        "id": str(played.pk),
        "activity": played.activity,
        "subject": played.subject,
        "solved": played.solved,
        "first_time": played.first_time,
        "length": played.length,
        "cards": [
            {**card, "skill": question.skill}
            for card, question in zip(cards, questions, strict=True)
        ],
        "film": film,
        "session": played.session and session_as_json(played.session, request.build_absolute_uri),
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="60/m", method="GET", block=True)
def overview(request: Request) -> Response:
    """The subjects to choose from, and the free rounds left: null when there is no limit."""
    user = signed_in_user(request)
    return Response(
        {
            "free_rounds_left": play.free_rounds_left(user),
            "has_finished_lesson": play.has_finished_lesson(user),
            "sessions": play.has_sessions(),
            "subjects": [subject._asdict() for subject in play.subjects(user)],
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="30/m", method="POST", block=True)
def start_round(request: Request) -> Response:
    """The round to play now.

    `round` is null when no free round is left (`free_rounds_left` is 0) or when there
    is nothing to play. With `finish_first` it is another, unfinished round: together
    with it all the free ones are taken.
    """
    body = StartSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    user = signed_in_user(request)
    started = play.start(user, body.validated_data["activity"], body.validated_data["subject"])
    return Response(
        {
            "free_rounds_left": play.free_rounds_left(user),
            "finish_first": started.finish_first,
            "round": started.round and _round_as_json(started.round, request),
        }
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
@ratelimit(key="user", rate="120/m", method="POST", block=True)
def round_progress(request: Request, round_id: uuid.UUID) -> Response:
    """Save how many of the round's questions are solved; all of them finishes it."""
    body = ProgressSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    user = signed_in_user(request)
    played = play.progress(user, round_id, **body.validated_data)
    if played is None:
        raise Http404
    return Response(
        {
            "finished": played.finished_at is not None,
            "free_rounds_left": play.free_rounds_left(user),
        }
    )
