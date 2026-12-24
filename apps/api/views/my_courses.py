"""The Dashboard: the signed-in learner's own courses and how far they are.

Every row read here is filtered by the user from the request. Each kind of
thing (enrolments, courses, lessons, chapters, progress, scores, positions)
is read once for all the courses together, so the cost does not grow with them.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import datetime
from typing import Any

from django.db.models import Q
from rest_framework import permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.request import Request
from rest_framework.response import Response

from apps.api.request_user import signed_in_user
from apps.api.views.wagtail import _lesson_link
from apps.blog.chapters import all_quizzes_live, skills_of
from apps.blog.models import (
    CourseChapter,
    CoursePage,
    LessonPage,
    WagtailCourseEnrollment,
    WagtailLessonPosition,
    WagtailLessonProgress,
)
from apps.learning.models import LessonScore


def _course_entry(
    course: CoursePage,
    lessons: list[LessonPage],
    chapters: list[CourseChapter],
    done_ids: set[int],
    scores: dict[int, tuple[int, int]],
) -> dict[str, Any]:
    """One course. `lessons` are its live, public lessons and `chapters` all its chapters, in order."""
    chapter_items: list[dict[str, Any]] = []
    skills: list[str] = []
    for number, chapter in enumerate(chapters, start=1):
        members = [lesson for lesson in lessons if lesson.chapter_id == chapter.pk]
        quiz = next((lesson for lesson in members if lesson.is_chapter_quiz), None)
        quiz_done = quiz is not None and quiz.pk in done_ids
        if quiz_done:
            skills.extend(skill.name for skill in skills_of(chapter))
        chapter_items.append(
            {
                "number": number,
                "title": chapter.title,
                "lessons_done": sum(lesson.pk in done_ids for lesson in members),
                "lesson_count": len(members),
                "quiz_done": quiz_done,
            }
        )
    scored = [scores[lesson.pk] for lesson in lessons if lesson.pk in scores]
    return {
        "slug": course.slug,
        "title": course.title,
        "is_free": course.tutor_is_free,
        "lessons_done": sum(lesson.pk in done_ids for lesson in lessons),
        "lesson_count": len(lessons),
        "points": {
            "earned": sum(points for points, _ in scored),
            "possible": sum(max_points for _, max_points in scored),
        },
        "next_lesson": _lesson_link(
            next((lesson for lesson in lessons if lesson.pk not in done_ids), None)
        ),
        # Lessons can be published before the whole course is written.
        "more_to_come": not all_quizzes_live(chapters, lessons),
        "chapters": chapter_items,
        "skills": skills,
    }


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def my_courses(request: Request) -> Response:
    """The live, public courses the learner is enrolled in, the latest used first."""
    user = signed_in_user(request)
    # Not `last_activity`: publishing a lesson saves it on every enrolment.
    enrolled: dict[int, datetime] = dict(
        WagtailCourseEnrollment.objects.filter(user=user).values_list("course_id", "enrolled_at")
    )
    courses = list(
        CoursePage.objects.live()
        .public()
        .filter(pk__in=enrolled)
        .only("title", "slug", "path", "depth", "is_free", "price")
    )
    # No courses would leave the lesson filter below empty, matching every lesson.
    if not courses:
        return Response({"courses": []})

    children = Q()
    for course in courses:
        children |= Q(path__startswith=course.path, depth=course.depth + 1)
    lessons: defaultdict[str, list[LessonPage]] = defaultdict(list)  # by course path
    for lesson in (
        LessonPage.objects.live()
        .public()
        .filter(children)
        .only("title", "slug", "path", "lesson_number", "chapter_id", "is_chapter_quiz")
        .order_by("lesson_number", "path")
    ):
        lessons[lesson.path[: -LessonPage.steplen]].append(lesson)
    lesson_ids = [lesson.pk for members in lessons.values() for lesson in members]

    chapters: defaultdict[int, list[CourseChapter]] = defaultdict(list)  # by course id
    for chapter in (
        CourseChapter.objects.filter(page_id__in=[course.pk for course in courses])
        .prefetch_related("skills")
        .order_by("sort_order", "pk")
    ):
        chapters[chapter.page_id].append(chapter)

    finished: dict[int, datetime] = dict(
        WagtailLessonProgress.objects.filter(user=user, lesson_id__in=lesson_ids).values_list(
            "lesson_id", "completed_at"
        )
    )
    scores = {
        page_id: (points, max_points)
        for page_id, points, max_points in LessonScore.objects.filter(
            user=user, page_id__in=lesson_ids
        ).values_list("page_id", "points", "max_points")
    }
    positions: dict[int, datetime] = dict(
        WagtailLessonPosition.objects.filter(user=user, lesson_id__in=lesson_ids).values_list(
            "lesson_id", "updated_at"
        )
    )

    def last_used(course: CoursePage) -> datetime:
        """When the learner last enrolled, finished a lesson or saved a place in one."""
        times = [enrolled[course.pk]]
        for item in lessons[course.path]:
            times += [when[item.pk] for when in (finished, positions) if item.pk in when]
        return max(times)

    courses.sort(key=last_used, reverse=True)
    done_ids = set(finished)
    return Response(
        {
            "courses": [
                _course_entry(course, lessons[course.path], chapters[course.pk], done_ids, scores)
                for course in courses
            ]
        }
    )
