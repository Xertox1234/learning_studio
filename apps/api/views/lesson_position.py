"""Where a learner left a lesson's step player, so they can resume there.

Every route here reads and writes only the signed-in learner's own rows:
the user always comes from the request, never from the body or the URL, so
there is no id another learner's row could be reached by. Guests keep their
position in the browser's local storage instead, and the import route moves
those to the account when they sign in.
"""

from __future__ import annotations

from typing import Any

from django.db import transaction
from django.db.models import Case, F, Q, Value, When
from django.utils import timezone
from django_ratelimit.decorators import ratelimit
from rest_framework import permissions, serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.request import Request
from rest_framework.response import Response

from apps.api.request_user import signed_in_user
from apps.api.views.wagtail import _live_lesson
from apps.blog.models import CoursePage, LessonPage, WagtailLessonPosition, WagtailLessonProgress

MAX_IMPORT = 200


class PositionSerializer(serializers.Serializer):
    card_index = serializers.IntegerField(
        min_value=0, max_value=WagtailLessonPosition.MAX_CARD_INDEX
    )
    card_key = serializers.CharField(max_length=64, allow_blank=True, default="")


class ImportedPositionSerializer(PositionSerializer):
    lesson = serializers.IntegerField(min_value=1)


class ImportSerializer(serializers.Serializer):
    positions: serializers.ListSerializer[Any] = serializers.ListSerializer(
        child=ImportedPositionSerializer(), max_length=MAX_IMPORT
    )


def _body(record: WagtailLessonPosition | None) -> dict[str, Any]:
    if record is None:
        return {"card_index": None, "card_key": None}
    return {"card_index": record.card_index, "card_key": record.card_key}


@api_view(["GET", "PUT", "DELETE"])
@permission_classes([permissions.IsAuthenticated])
@ratelimit(key="user", rate="120/m", method=["PUT", "DELETE"], block=True)
def lesson_position(request: Request, course_slug: str, lesson_slug: str) -> Response:
    """GET: the card the learner last reached in this lesson (nulls if none).

    PUT: record the card they are on now, replacing any earlier one.

    DELETE: forget it. The step player sends this when the learner finishes,
    after any save still in flight; completing the lesson deletes it too.
    """
    lesson = _live_lesson(course_slug, lesson_slug)
    user = signed_in_user(request)

    if request.method == "GET":
        record = WagtailLessonPosition.objects.filter(user=user, lesson=lesson).first()
        return Response(_body(record))

    if request.method == "DELETE":
        WagtailLessonPosition.objects.filter(user=user, lesson=lesson).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    body = PositionSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    record, _ = WagtailLessonPosition.objects.update_or_create(
        user=user, lesson=lesson, defaults=body.validated_data
    )
    return Response(_body(record))


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
@ratelimit(key="user", rate="20/m", method="POST", block=True)
def import_lesson_positions(request: Request) -> Response:
    """Move positions a guest saved in this browser to the account they signed in to.

    For each lesson the further-along card wins: an account position at or
    past the guest's one is kept. Lessons that are not live and public, or
    whose course is not, and lessons the account has already finished, are
    skipped. A constant number of queries, however many positions are sent.
    """
    body = ImportSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    user = signed_in_user(request)

    # One entry per lesson: the furthest, if the browser sent a lesson twice.
    wanted: dict[int, dict[str, Any]] = {}
    for item in body.validated_data["positions"]:
        seen = wanted.get(item["lesson"])
        if seen is None or item["card_index"] > seen["card_index"]:
            wanted[item["lesson"]] = item

    # Live, public lessons of live, public courses: what the position route accepts.
    lesson_paths = dict(
        LessonPage.objects.live().public().filter(pk__in=wanted).values_list("pk", "path")
    )
    step = LessonPage.steplen
    course_paths = set(
        CoursePage.objects.live()
        .public()
        .filter(path__in={path[:-step] for path in lesson_paths.values()})
        .values_list("path", flat=True)
    )
    live = {pk for pk, path in lesson_paths.items() if path[:-step] in course_paths}
    finished = set(
        WagtailLessonProgress.objects.filter(user=user, lesson_id__in=live).values_list(
            "lesson_id", flat=True
        )
    )
    current = dict(
        WagtailLessonPosition.objects.filter(user=user, lesson_id__in=live).values_list(
            "lesson_id", "card_index"
        )
    )
    moving = {
        lesson_id: item
        for lesson_id, item in wanted.items()
        if lesson_id in live
        and lesson_id not in finished
        and current.get(lesson_id, -1) < item["card_index"]
    }
    if moving:
        now = timezone.now()
        with transaction.atomic():
            # Rows the account lacks are created; existing ones are left to the update.
            WagtailLessonPosition.objects.bulk_create(
                [
                    WagtailLessonPosition(
                        user=user,
                        lesson_id=lesson_id,
                        card_index=item["card_index"],
                        card_key=item["card_key"],
                        updated_at=now,
                    )
                    for lesson_id, item in moving.items()
                ],
                ignore_conflicts=True,
            )
            # The comparison runs in the UPDATE itself, against each row as it is
            # then, so a position saved since `current` was read is never set back.
            further = [
                (Q(lesson_id=lesson_id, card_index__lt=item["card_index"]), item)
                for lesson_id, item in moving.items()
            ]
            model = WagtailLessonPosition
            WagtailLessonPosition.objects.filter(user=user, lesson_id__in=moving).update(
                card_index=Case(
                    *(When(q, then=Value(item["card_index"])) for q, item in further),
                    default=F("card_index"),
                    output_field=model._meta.get_field("card_index"),
                ),
                card_key=Case(
                    *(When(q, then=Value(item["card_key"])) for q, item in further),
                    default=F("card_key"),
                    output_field=model._meta.get_field("card_key"),
                ),
                updated_at=Case(
                    *(When(q, then=Value(now)) for q, _ in further),
                    default=F("updated_at"),
                    output_field=model._meta.get_field("updated_at"),
                ),
            )
    return Response({"moved": sorted(moving)}, status=status.HTTP_200_OK)
