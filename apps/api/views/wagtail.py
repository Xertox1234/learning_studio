"""
Wagtail CMS views for blog posts, courses, lessons, and homepage content.
"""

import json
import logging
from typing import Any, Optional

from django.conf import settings
from django.db import transaction
from django.http import Http404
from django.shortcuts import get_object_or_404
from django_ratelimit.decorators import ratelimit
from rest_framework import permissions, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.request import Request
from rest_framework.response import Response

from apps.api.content_serializers.common import rich_text_field, sanitize_rich_text
from apps.api.content_serializers.streamfield import serialize_streamfield
from apps.api.request_user import signed_in_user
from apps.blog.welcome import welcome_due, welcome_json
from apps.users.access import is_free_course_page

logger = logging.getLogger(__name__)

# The same limit as StandardResultsSetPagination in apps/api/pagination.py.
MAX_PAGE_SIZE = 100

# Far past any real list, and small enough that the row offset it gives still
# fits the database's integer.
MAX_PAGE_NUMBER = 1_000_000


def _unexpected_error(
    message: str, status_code: int = status.HTTP_500_INTERNAL_SERVER_ERROR
) -> Response:
    """The reply to an exception nobody planned for. Call it while handling one.

    The exception goes to the log only: its text can carry SQL, file paths or
    driver messages, and most of these routes are public.
    """
    logger.exception(message)
    return Response({"error": message}, status=status_code)


def _page_number(request: Request) -> int:
    """The page a client asked for, kept between 1 and MAX_PAGE_NUMBER.

    A missing or non-integer value gives the first page.
    """
    try:
        requested = int(request.GET.get("page", 1))
    except ValueError:
        return 1
    return max(1, min(requested, MAX_PAGE_NUMBER))


def _page_size(request: Request, default: int) -> int:
    """The page_size a client asked for, kept between 1 and MAX_PAGE_SIZE.

    A missing or non-integer value gives the default.
    """
    try:
        requested = int(request.GET.get("page_size", default))
    except ValueError:
        return default
    return max(1, min(requested, MAX_PAGE_SIZE))


def _public_instructor(instructor: Any, with_id: bool = False) -> Optional[dict[str, Any]]:
    """What the public course routes say about a course's instructor.

    A name only: the routes are public, so never the email address. A
    soft-deleted instructor is shown as no instructor, as a hard delete
    (on_delete=SET_NULL) would have left it.
    """
    if instructor is None or instructor.is_deleted:
        return None
    data: dict[str, Any] = {"name": instructor.get_full_name() or instructor.username}
    if with_id:
        data["id"] = instructor.id
    return data


def _public_author(author: Any) -> Optional[dict[str, str]]:
    """What the public blog routes say about a post's author.

    A soft-deleted author is shown as no author, like an instructor.
    """
    if author is None or author.is_deleted:
        return None
    return {
        "username": author.username,
        "display_name": author.get_full_name() or author.username,
    }


def _only_exercise(exercises: Any, slug: str) -> Any:
    """The one exercise with this slug among the given pages, else a 404.

    The page models keep exercise slugs unique, but rows written without them
    may share one. The address then names no single exercise, so it is refused
    rather than answered with a guess.
    """
    matches = list(exercises.filter(slug=slug)[:2])
    if len(matches) > 1:
        logger.error("Several %s pages share the slug %r", type(matches[0]).__name__, slug)
        raise Http404("More than one exercise has this address.")
    if not matches:
        raise Http404("No exercise matches the given address.")
    return matches[0]


def _exercise_place(exercise: Any) -> dict[str, Optional[dict[str, Any]]]:
    """The lesson and course an exercise is in; an exercise straight under a course has no lesson."""
    from apps.blog.models import CoursePage, LessonPage

    parent = exercise.get_parent()
    page = parent.specific if parent else None
    lesson = page if isinstance(page, LessonPage) else None
    if lesson is not None:
        page = lesson.get_parent().specific
    course = page if isinstance(page, CoursePage) else None

    def link(found: Any) -> Optional[dict[str, Any]]:
        if found is None:
            return None
        return {"id": found.id, "title": found.title, "slug": found.slug, "url": found.url}

    return {"lesson": link(lesson), "course": link(course)}


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def blog_index(request: Request) -> Response:
    """Get blog posts for React frontend."""
    try:
        from apps.blog.models import BlogPage

        # Get query parameters
        category_slug = request.GET.get("category")
        tag = request.GET.get("tag")
        page = _page_number(request)
        page_size = _page_size(request, default=9)

        # Get all published blog pages with optimized prefetch
        blog_pages = (
            BlogPage.objects.live()
            .public()
            .prefetch_related(
                "categories",  # M2M relationship - prevents N+1 for categories
                "tags",  # M2M relationship - prevents N+1 for tags
            )
            .select_related("author")  # FK relationship - fetch author in same query
            .order_by("-first_published_at")
        )

        # Filter by category if provided
        if category_slug:
            blog_pages = blog_pages.filter(categories__slug=category_slug)

        # Filter by tag if provided
        if tag:
            blog_pages = blog_pages.filter(tags__name=tag)

        # Calculate pagination
        total_count = blog_pages.count()
        start = (page - 1) * page_size
        end = start + page_size
        paginated_posts = blog_pages[start:end]

        # Serialize blog posts
        posts_data = []
        for post in paginated_posts:
            # Get categories
            categories = [
                {"id": cat.id, "name": cat.name, "slug": cat.slug, "color": cat.color}
                for cat in post.categories.all()
            ]

            # Get tags
            tags = [tag.name for tag in post.tags.all()]

            # Render body content (simplified for JSON)
            body_content = []
            for block in post.body:
                if block.block_type == "paragraph":
                    body_content.append(
                        {
                            "type": "paragraph",
                            # Cleaned after the cut, which can fall inside a tag.
                            "value": sanitize_rich_text(
                                str(block.value)[:200] + "..."
                                if len(str(block.value)) > 200
                                else str(block.value)
                            ),
                        }
                    )
                elif block.block_type == "heading":
                    body_content.append({"type": "heading", "value": str(block.value)})
                # Add more block types as needed

            posts_data.append(
                {
                    "id": post.id,
                    "title": post.title,
                    "slug": post.slug,
                    "intro": post.intro,
                    "url": post.url,
                    "author": _public_author(post.author),
                    "date": post.date.isoformat() if post.date else None,
                    "reading_time": post.reading_time,
                    "ai_generated": post.ai_generated,
                    "ai_summary": post.ai_summary,
                    "categories": categories,
                    "tags": tags,
                    "featured_image": post.featured_image.url if post.featured_image else None,
                    "body_preview": body_content[:2],  # First 2 blocks for preview
                }
            )

        # Calculate pagination info
        total_pages = (total_count + page_size - 1) // page_size
        has_next = page < total_pages
        has_previous = page > 1

        return Response(
            {
                "posts": posts_data,
                "pagination": {
                    "current_page": page,
                    "total_pages": total_pages,
                    "total_count": total_count,
                    "page_size": page_size,
                    "has_next": has_next,
                    "has_previous": has_previous,
                },
            }
        )

    except Http404:
        # A missing page is a 404, not a server error.
        raise
    except Exception:
        return _unexpected_error("Failed to fetch blog posts")


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def blog_post_detail(request: Request, post_slug: str) -> Response:
    """Get individual blog post for React frontend."""
    try:
        from apps.blog.models import BlogPage

        # Get the blog post with optimized prefetch
        post = get_object_or_404(
            BlogPage.objects.live()
            .public()
            .prefetch_related("categories", "tags")
            .select_related("author"),
            slug=post_slug,
        )

        # Get categories
        categories = [
            {"id": cat.id, "name": cat.name, "slug": cat.slug, "color": cat.color}
            for cat in post.categories.all()
        ]

        # Get tags
        tags = [tag.name for tag in post.tags.all()]

        # Serialize full body content via shared serializer
        body_content = serialize_streamfield(post.body, request)

        # Get related posts with optimized prefetch
        related_posts = (
            BlogPage.objects.live()
            .public()
            .exclude(id=post.id)
            .filter(categories__in=post.categories.all())
            .distinct()
            .prefetch_related("categories", "tags")
            .select_related("author")
            .order_by("-first_published_at")[:3]
        )

        related_posts_data = [
            {
                "id": related.id,
                "title": related.title,
                "slug": related.slug,
                "intro": related.intro[:100] + "..." if len(related.intro) > 100 else related.intro,
                "url": related.url,
                "date": related.date.isoformat() if related.date else None,
                "reading_time": related.reading_time,
            }
            for related in related_posts
        ]

        return Response(
            {
                "id": post.id,
                "title": post.title,
                "seo_title": post.seo_title,
                "slug": post.slug,
                "intro": post.intro,
                "url": post.url,
                "author": _public_author(post.author),
                "date": post.date.isoformat() if post.date else None,
                "reading_time": post.reading_time,
                "ai_generated": post.ai_generated,
                "ai_summary": post.ai_summary,
                "categories": categories,
                "tags": tags,
                "featured_image": post.featured_image.url if post.featured_image else None,
                "body": body_content,
                "related_posts": related_posts_data,
            }
        )

    except Http404:
        # A missing page is a 404, not a server error.
        raise
    except Exception:
        return _unexpected_error("Failed to fetch blog post")


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def blog_categories(request: Request) -> Response:
    """Get blog categories for React frontend."""
    try:
        from django.db.models import Count, Q

        from apps.blog.models import BlogCategory, BlogPage

        # Counted in the same query, over the posts blog_index lists.
        listed = Q(blogpage__in=BlogPage.objects.live().public())
        categories = (
            BlogCategory.objects.all()
            .annotate(post_count=Count("blogpage", filter=listed, distinct=True))
            .order_by("name")
        )

        categories_data = [
            {
                "id": cat.id,
                "name": cat.name,
                "slug": cat.slug,
                "description": cat.description,
                "color": cat.color,
                "post_count": cat.post_count,  # From annotation, no query
            }
            for cat in categories
        ]

        return Response({"categories": categories_data})

    except Http404:
        # A missing page is a 404, not a server error.
        raise
    except Exception:
        return _unexpected_error("Failed to fetch blog categories")


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def wagtail_homepage(request: Request) -> Response:
    """Get Wagtail homepage data for React frontend."""
    try:
        from apps.blog.models import BlogPage, HomePage

        # Get the homepage
        homepage = HomePage.objects.live().public().first()
        if not homepage:
            # Return default homepage data when HomePage doesn't exist yet
            recent_posts = (
                BlogPage.objects.live()
                .public()
                .prefetch_related("categories", "tags")
                .select_related("author")
                .order_by("-first_published_at")[:3]
            )
            recent_posts_data = [
                {
                    "id": post.id,
                    "title": post.title,
                    "slug": post.slug,
                    "intro": post.intro,
                    "url": post.url,
                    "date": post.date.isoformat() if post.date else None,
                    "reading_time": post.reading_time,
                    "ai_generated": post.ai_generated,
                }
                for post in recent_posts
            ]

            return Response(
                {
                    "title": "Learning Studio",
                    "hero_title": "Learn by doing!",
                    "hero_subtitle": "",
                    "hero_description": (
                        "Never written a line of code? Start here. Short lessons in Python, "
                        "JavaScript, TypeScript, SQL and HTML have you writing real code from "
                        "your first lesson."
                    ),
                    "features_title": "Every lesson works the same way.",
                    "features": [
                        {
                            "title": "Read one short card",
                            "description": "One idea at a time, with a working example.",
                            "icon": "card-text",
                        },
                        {
                            "title": "Build the answer",
                            "description": "Drop in the missing pieces, or type them yourself.",
                            "icon": "code-square",
                        },
                        {
                            "title": "Run it for real",
                            "description": "It runs in a safe sandbox and you see what it prints.",
                            "icon": "terminal",
                        },
                        {
                            "title": "Hints before answers",
                            "description": "Each hint gives a little more, so you still get to solve it.",
                            "icon": "robot",
                        },
                    ],
                    # No numbers: nothing here has been measured.
                    "stats": [],
                    "recent_posts": recent_posts_data,
                }
            )

        # Get features
        features = []
        for block in homepage.features:
            if block.block_type == "feature":
                features.append(
                    {
                        "title": block.value.get("title", ""),
                        "description": block.value.get("description", ""),
                        "icon": block.value.get("icon", ""),
                    }
                )

        # Get stats
        stats = []
        for block in homepage.stats:
            if block.block_type == "stat":
                stats.append(
                    {
                        "number": block.value.get("number", ""),
                        "label": block.value.get("label", ""),
                        "description": block.value.get("description", ""),
                    }
                )

        # Get recent blog posts with optimized prefetch
        recent_posts = (
            BlogPage.objects.live()
            .public()
            .prefetch_related("categories", "tags")
            .select_related("author")
            .order_by("-first_published_at")[:3]
        )
        recent_posts_data = [
            {
                "id": post.id,
                "title": post.title,
                "slug": post.slug,
                "intro": post.intro,
                "url": post.url,
                "date": post.date.isoformat() if post.date else None,
                "reading_time": post.reading_time,
                "ai_generated": post.ai_generated,
            }
            for post in recent_posts
        ]

        return Response(
            {
                "title": homepage.title,
                "hero_title": homepage.hero_title,
                "hero_subtitle": homepage.hero_subtitle,
                "hero_description": rich_text_field(homepage.hero_description),
                "features_title": homepage.features_title,
                "features": features,
                "stats": stats,
                "recent_posts": recent_posts_data,
            }
        )

    except Http404:
        # A missing page is a 404, not a server error.
        raise
    except Exception:
        return _unexpected_error("Failed to fetch homepage")


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def learning_index(request: Request) -> Response:
    """Get learning index page with featured courses."""
    try:
        from apps.blog.models import CoursePage, LearningIndexPage, SkillLevel

        # Get the learning index page
        learning_page = LearningIndexPage.objects.live().public().first()
        if not learning_page:
            return Response(
                {"error": "Learning index page not found"}, status=status.HTTP_404_NOT_FOUND
            )

        # Get featured courses with optimized prefetch
        featured_courses = (
            CoursePage.objects.live()
            .public()
            .filter(featured=True)
            .prefetch_related(
                "categories",  # M2M for categories
                # Tags are not prefetched: this endpoint does not return them.
            )
            .select_related("instructor", "skill_level")  # FK for instructor  # FK for skill level
            .order_by("-first_published_at")[:6]
        )

        featured_courses_data = []
        for course in featured_courses:
            instructor_data = _public_instructor(course.instructor)

            featured_courses_data.append(
                {
                    "id": course.id,
                    "title": course.title,
                    "slug": course.slug,
                    "url": course.url,
                    "course_code": course.course_code,
                    "short_description": course.short_description,
                    "difficulty_level": course.difficulty_level,
                    "estimated_duration": course.estimated_duration,
                    "is_free": course.is_free,
                    "price": str(course.price) if course.price else None,
                    "skill_level": (
                        {
                            "name": course.skill_level.name,
                            "slug": course.skill_level.slug,
                            "color": course.skill_level.color,
                        }
                        if course.skill_level
                        else None
                    ),
                    "instructor": instructor_data,
                    "course_image": course.course_image.url if course.course_image else None,
                    "categories": [
                        {"name": cat.name, "slug": cat.slug, "color": cat.color}
                        for cat in course.categories.all()
                    ],
                }
            )

        # Get skill levels
        skill_levels = SkillLevel.objects.all()
        skill_levels_data = [
            {
                "id": level.id,
                "name": level.name,
                "slug": level.slug,
                "description": level.description,
                "color": level.color,
                "order": level.order,
            }
            for level in skill_levels
        ]

        return Response(
            {
                "title": learning_page.title,
                "intro": rich_text_field(learning_page.intro),
                "featured_courses_title": learning_page.featured_courses_title,
                "featured_courses": featured_courses_data,
                "skill_levels": skill_levels_data,
            }
        )

    except Http404:
        # A missing page is a 404, not a server error.
        raise
    except Exception:
        return _unexpected_error("Failed to fetch learning index")


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def courses_list(request: Request) -> Response:
    """Get list of Wagtail courses with filtering and pagination."""
    try:
        from apps.blog.models import CoursePage

        # Get query parameters
        skill_level_slug = request.GET.get("skill_level")
        category_slug = request.GET.get("category")
        difficulty = request.GET.get("difficulty")
        is_free = request.GET.get("is_free")
        search = request.GET.get("search")
        page_num = _page_number(request)
        page_size = _page_size(request, default=12)

        # Start with base queryset with optimized prefetch
        from django.db.models import Count, IntegerField, OuterRef, Subquery
        from django.db.models.functions import Coalesce
        from wagtail.models import Page

        # Use subquery to count child pages (lessons) efficiently
        # Wagtail pages use path and depth to determine parent-child relationships
        lesson_count_subquery = (
            Page.objects.filter(
                path__startswith=OuterRef("path"),
                depth=OuterRef("depth") + 1,
                live=True,
                # Group by `depth`, which is the same for every child, so the subquery
                # returns one row. Grouping by `path` returned one row per lesson:
                # PostgreSQL rejects that and SQLite silently used the first row.
            )
            .order_by()
            .values("depth")
            .annotate(count=Count("id"))
            .values("count")
        )

        listed = (
            CoursePage.objects.live()
            .public()
            .prefetch_related(
                "categories",  # M2M for categories
                # Tags are not prefetched: this endpoint does not return them.
            )
            .select_related("instructor", "skill_level")  # FK for instructor  # FK for skill level
            .annotate(
                # Annotate with subquery result (prevents N+1). A course with no
                # live lessons gives the subquery no rows, which is NULL: make it 0.
                lesson_count=Coalesce(
                    Subquery(lesson_count_subquery, output_field=IntegerField()), 0
                )
            )
            .order_by("-first_published_at")
        )

        # Apply filters
        courses = listed
        if skill_level_slug:
            courses = courses.filter(skill_level__slug=skill_level_slug)

        if category_slug:
            courses = courses.filter(categories__slug=category_slug)

        if difficulty:
            courses = courses.filter(difficulty_level=difficulty)

        if is_free is not None:
            is_free_bool = is_free.lower() in ("true", "1")
            courses = courses.filter(is_free=is_free_bool)

        if search:
            # Searched from a queryset of its own: Wagtail refuses to search one
            # filtered on a field it does not index. Best match first.
            matching = courses.order_by().values("pk")
            courses = listed.filter(id__in=matching).search(search)

        # Pagination
        total_count = courses.count()
        start = (page_num - 1) * page_size
        end = start + page_size
        paginated_courses = courses[start:end]

        # Serialize courses
        courses_data = []
        for course in paginated_courses:
            # Use annotated lesson_count (from annotation above - no query)
            lesson_count = course.lesson_count

            instructor_data = _public_instructor(course.instructor)

            courses_data.append(
                {
                    "id": course.id,
                    "title": course.title,
                    "slug": course.slug,
                    "url": course.url,
                    "course_code": course.course_code,
                    "short_description": course.short_description,
                    "difficulty_level": course.difficulty_level,
                    "estimated_duration": course.estimated_duration,
                    "is_free": course.is_free,
                    "price": str(course.price) if course.price else None,
                    "lesson_count": lesson_count,
                    "featured": course.featured,
                    "skill_level": (
                        {
                            "name": course.skill_level.name,
                            "slug": course.skill_level.slug,
                            "color": course.skill_level.color,
                        }
                        if course.skill_level
                        else None
                    ),
                    "instructor": instructor_data,
                    "course_image": course.course_image.url if course.course_image else None,
                    "categories": [
                        {"name": cat.name, "slug": cat.slug, "color": cat.color}
                        for cat in course.categories.all()
                    ],
                    # tags are not returned by this endpoint
                }
            )

        # Pagination info
        pagination = {
            "current_page": page_num,
            "total_pages": (total_count + page_size - 1) // page_size,
            "total_count": total_count,
            "page_size": page_size,
            "has_next": end < total_count,
            "has_previous": page_num > 1,
        }

        return Response({"courses": courses_data, "pagination": pagination})

    except Http404:
        # A missing page is a 404, not a server error.
        raise
    except Exception:
        return _unexpected_error("Failed to fetch courses")


# Course detail and exercises endpoints
@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def course_detail(request: Request, course_slug: str) -> Response:
    """Get detailed information about a specific Wagtail course."""
    try:
        from apps.blog.models import CoursePage

        # Get course with optimized prefetch
        # Tags are not prefetched: this endpoint does not return them.
        course = get_object_or_404(
            CoursePage.objects.live()
            .public()
            .prefetch_related(
                "learning_objectives",
                "categories",
            )
            .select_related("instructor", "skill_level"),
            slug=course_slug,
        )

        instructor_data = _public_instructor(course.instructor, with_id=True)

        # Check enrollment status for authenticated users
        enrollment_data = None
        if request.user.is_authenticated:
            from apps.blog.models import WagtailCourseEnrollment

            enrollment = WagtailCourseEnrollment.objects.filter(
                user=request.user, course=course
            ).first()

            if enrollment:
                enrollment_data = {
                    "enrolled": True,
                    "enrolled_at": (
                        enrollment.enrolled_at.isoformat() if enrollment.enrolled_at else None
                    ),
                    "progress_percentage": enrollment.progress_percentage,
                    "completed": enrollment.completed,
                    "completed_at": (
                        enrollment.completed_at.isoformat() if enrollment.completed_at else None
                    ),
                    "last_activity": (
                        enrollment.last_activity.isoformat() if enrollment.last_activity else None
                    ),
                    "total_time_spent": enrollment.total_time_spent,
                }

        from apps.blog.models import LessonPage, WagtailLessonProgress

        lessons = list(
            LessonPage.objects.live()
            .public()
            .child_of(course)
            .only("id", "title", "slug", "lesson_number", "chapter_id", "is_chapter_quiz", "path")
            .order_by("lesson_number", "path")
        )
        done_ids: Optional[set[int]] = None
        if request.user.is_authenticated:
            done_ids = set(
                WagtailLessonProgress.objects.filter(
                    user=request.user, lesson_id__in=[lesson.pk for lesson in lessons]
                ).values_list("lesson_id", flat=True)
            )
        lesson_items, chapter_items, next_lesson = _course_chapters(course, lessons, done_ids)
        lesson_ids = [lesson.pk for lesson in lessons]

        # Serialize course data
        course_data = {
            "id": course.id,
            "title": course.title,
            "seo_title": course.seo_title,
            "slug": course.slug,
            "url": course.url,
            "course_code": course.course_code,
            "short_description": course.short_description,
            "detailed_description": rich_text_field(course.detailed_description),
            "difficulty_level": course.difficulty_level,
            "estimated_duration": course.estimated_duration,
            "is_free": course.is_free,
            "price": str(course.price) if course.price else None,
            "enrollment_limit": course.enrollment_limit,
            "featured": course.featured,
            "prerequisites": rich_text_field(course.prerequisites),
            "instructor": instructor_data,
            "skill_level": (
                {
                    "name": course.skill_level.name,
                    "slug": course.skill_level.slug,
                    "color": course.skill_level.color,
                }
                if course.skill_level
                else None
            ),
            "learning_objectives": [
                {
                    "id": obj.id,
                    "title": obj.title,
                    "description": obj.description,
                    "category": obj.category,
                }
                for obj in course.learning_objectives.all()
            ],
            "features": serialize_streamfield(course.features, request) if course.features else [],
            "course_image": course.course_image.url if course.course_image else None,
            # Live pages directly under the course: the same count the courses list shows.
            "lesson_count": course.get_children().live().count(),
            "enrollment_status": enrollment_data,  # Add enrollment status directly to course response
            "lessons": lesson_items,
            "chapters": chapter_items,
            "next_lesson": next_lesson,
            "welcome": welcome_json(course),
            "welcome_due": welcome_due(request.user, course, lesson_ids),
        }

        return Response(course_data)

    except Http404:
        # A missing page is a 404, not a server error.
        raise
    except Exception:
        return _unexpected_error("Failed to fetch course")


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def course_exercises(request: Request, course_slug: str) -> Response:
    """Get exercises for a specific course, including direct children and exercises within lessons."""
    try:
        from apps.blog.models import CoursePage, ExercisePage, LessonPage, StepBasedExercisePage

        # Get course (no prefetch needed since we only use basic attributes)
        course = get_object_or_404(CoursePage.objects.live().public(), slug=course_slug)

        # An exercise sits under the course or under one of its live lessons. Each
        # kind of page is read once for the whole course and matched by its path.
        lessons = {
            lesson.path: lesson
            for lesson in LessonPage.objects.live()
            .public()
            .child_of(course)
            .only("path", "title", "lesson_number")
        }
        found: list[Any] = []
        for model in (ExercisePage, StepBasedExercisePage):
            found.extend(
                model.objects.live()
                .public()
                .descendant_of(course)
                .filter(depth__lte=course.depth + 2)
            )

        exercises = []
        # In tree order, which settles ties in the sort below.
        for exercise in sorted(found, key=lambda page: page.path):
            parent_path = exercise.path[: -exercise.steplen]
            lesson = lessons.get(parent_path)
            if lesson is None and parent_path != course.path:
                continue  # its lesson is a draft or private

            is_step_based = isinstance(exercise, StepBasedExercisePage)
            exercise_data = {
                "id": exercise.id,
                "title": exercise.title,
                "slug": exercise.slug,
                "url": exercise.url,
                "type": "step_based" if is_step_based else "exercise",
                "sequence_number": exercise.sequence_number,
                "difficulty": exercise.difficulty,
                "points": exercise.total_points if is_step_based else exercise.points,
                "estimated_time": exercise.estimated_time if is_step_based else None,
                "parent_type": "lesson" if lesson else "course",
                "parent_title": lesson.title if lesson else course.title,
            }
            if lesson:
                exercise_data["lesson_number"] = lesson.lesson_number
            if is_step_based:
                exercise_data["step_count"] = len(exercise.exercise_steps)
                exercise_data["require_sequential"] = exercise.require_sequential

            exercises.append(exercise_data)

        # Sort by sequence_number
        exercises.sort(key=lambda x: (x.get("lesson_number", 0), x["sequence_number"]))

        return Response(
            {
                "course": {
                    "id": course.id,
                    "title": course.title,
                    "slug": course.slug,
                },
                "exercises": exercises,
                "total_count": len(exercises),
            }
        )

    except Http404:
        # A missing page is a 404, not a server error.
        raise
    except Exception:
        return _unexpected_error("Failed to fetch course exercises")


def _lesson_link(lesson: Optional[Any]) -> Optional[dict[str, str]]:
    return {"slug": lesson.slug, "title": lesson.title} if lesson else None


def _course_chapters(
    course: Any, lessons: list[Any], done_ids: Optional[set[int]]
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], Optional[str]]:
    """The course's lessons, its chapters and the learner's next lesson slug.

    `lessons` are the live lessons in order. A lesson whose chapter is null or
    belongs to another course sits in no chapter. `done_ids` is None for a visitor, who has no next lesson.
    """
    from apps.blog.chapters import skills_of
    from apps.blog.lesson_videos import video_as_json

    finished = done_ids or set()
    lesson_items = [
        {
            "slug": lesson.slug,
            "title": lesson.title,
            "lesson_number": lesson.lesson_number,
            "completed": lesson.pk in finished,
        }
        for lesson in lessons
    ]
    chapter_items: list[dict[str, Any]] = []
    for chapter in course.chapters.select_related("end_video").prefetch_related("skills"):
        members = [lesson for lesson in lessons if lesson.chapter_id == chapter.pk]
        quiz = next((lesson for lesson in members if lesson.is_chapter_quiz), None)
        quiz_done = quiz is not None and quiz.pk in finished
        chapter_items.append(
            {
                "id": chapter.pk,
                "title": chapter.title,
                "description": chapter.description,
                "skills": [{"slug": s.slug, "name": s.name} for s in skills_of(chapter)],
                "lessons": [lesson.slug for lesson in members],
                "quiz_lesson": quiz.slug if quiz else None,
                "quiz_done": quiz_done,
                # The film gives the chapter's story away, so it waits for the quiz.
                "end_video": video_as_json(chapter.end_video) if quiz_done else None,
            }
        )
    next_lesson = None
    if done_ids is not None:
        next_lesson = next((lesson.slug for lesson in lessons if lesson.pk not in done_ids), None)
    return lesson_items, chapter_items, next_lesson


def _live_lesson(course_slug: str, lesson_slug: str) -> Any:
    """A live, public lesson of a live, public course, or a 404."""
    from apps.blog.models import CoursePage, LessonPage

    course = get_object_or_404(CoursePage.objects.live().public(), slug=course_slug)
    return get_object_or_404(LessonPage.objects.live().public().child_of(course), slug=lesson_slug)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def lesson_progress(request: Request, course_slug: str, lesson_slug: str) -> Response:
    """Whether the learner has finished this lesson, and the points they earned."""
    from apps.api.services import lesson_points
    from apps.blog.models import WagtailLessonProgress
    from apps.learning.models import LessonScore

    lesson = _live_lesson(course_slug, lesson_slug)
    user = signed_in_user(request)
    record = WagtailLessonProgress.objects.filter(user=user, lesson=lesson).first()
    score = LessonScore.objects.filter(user=user, page=lesson).first()
    return Response(
        {
            "completed": record is not None,
            "completed_at": record.completed_at.isoformat() if record else None,
            # None for a lesson finished before points existed.
            "points": lesson_points.as_json(score),
            # What tutor help has left each quiz and puzzle card worth, so a
            # reload still says it. Empty once the lesson is finished.
            "card_points": lesson_points.card_worth(user, lesson),
        }
    )


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
@ratelimit(key="user", rate="60/m", method="POST", block=True)
def complete_lesson(request: Request, course_slug: str, lesson_slug: str) -> Response:
    """Record that the learner finished this lesson, and enrol them in its course.

    The lesson page calls this when the learner reaches the end of its step
    player. Finishing again keeps the first record. It also forgets the card
    the learner had reached, so the lesson opens at its start next time.

    The lesson's points are fixed here: each quiz and puzzle card is worth
    its full points less what tutor help on it cost (see lesson_points).

    Completion is reported by the browser: quizzes and puzzles are graded
    there, so nothing here checks that the final quiz was passed, and a
    learner could call this for lessons they never opened. Server-side
    grading of the final quiz would be needed to prevent that.
    """
    from apps.api.services import lesson_points
    from apps.blog.models import (
        WagtailCourseEnrollment,
        WagtailLessonPosition,
        WagtailLessonProgress,
    )

    lesson = _live_lesson(course_slug, lesson_slug)
    user = signed_in_user(request)
    # All or nothing: a finished lesson without its score would make later
    # help free and leave the learner with no points for it.
    with transaction.atomic():
        record, created = WagtailLessonProgress.objects.get_or_create(user=user, lesson=lesson)
        # Fixed now: tutor help on this lesson costs nothing from here on.
        score = lesson_points.settle(user, lesson, first_finish=created)
        # A finished lesson starts again at its first card, so the saved place goes.
        WagtailLessonPosition.objects.filter(user=user, lesson=lesson).delete()
        enrollment, _ = WagtailCourseEnrollment.objects.get_or_create(
            user=user,
            course=lesson.get_parent().specific,
        )
        done, total = enrollment.update_progress()
    return Response(
        {
            "completed": True,
            "completed_at": record.completed_at.isoformat(),
            "points": lesson_points.as_json(score),
            "course_progress": {
                "completed_lessons": done,
                "total_lessons": total,
                "progress_percentage": enrollment.progress_percentage,
            },
        },
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
    )


def _lesson_chapter(course: Any, lessons: list[Any], lesson: Any) -> dict[str, Any] | None:
    """The lesson's chapter, or None when it has none in this course.

    `is_first` marks the chapter's first live lesson, which opens with what the
    chapter covers. `is_last` marks the quiz that completes the course: the last
    chapter's, once every chapter has a live quiz.

    `lessons` are the course's live lessons with `chapter_id` and
    `is_chapter_quiz` loaded; the chapters and their skills are one more query.
    """
    from apps.blog.chapters import all_quizzes_live, skills_of
    from apps.blog.lesson_videos import video_as_json

    if lesson.chapter_id is None:
        return None
    chapters = list(course.chapters.select_related("end_video").prefetch_related("skills"))
    position = next((i for i, c in enumerate(chapters) if c.pk == lesson.chapter_id), None)
    if position is None:  # the chapter belongs to another course
        return None
    chapter = chapters[position]
    return {
        "title": chapter.title,
        "description": chapter.description,
        "number": position + 1,
        "is_first": next(item.pk for item in lessons if item.chapter_id == chapter.pk) == lesson.pk,
        "is_quiz": lesson.is_chapter_quiz,
        "is_last": (
            lesson.is_chapter_quiz
            and position == len(chapters) - 1
            and all_quizzes_live(chapters, lessons)
        ),
        "skills": [{"slug": s.slug, "name": s.name} for s in skills_of(chapter)],
        # Offered when the quiz is finished, so only the quiz carries it.
        "end_video": video_as_json(chapter.end_video) if lesson.is_chapter_quiz else None,
    }


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def lesson_detail(request: Request, course_slug: str, lesson_slug: str) -> Response:
    """One live lesson of a live course, with its content and its neighbours.

    Readable by visitors, like the course and exercise pages: quiz and puzzle
    answers are checked in the browser, so they are public anyway.
    """
    from apps.blog.lesson_videos import recap_as_json, video_as_json
    from apps.blog.lesson_voices import talking_tutors
    from apps.blog.models import CoursePage, LessonPage

    course = get_object_or_404(CoursePage.objects.live().public(), slug=course_slug)
    # The course's live lessons, in order and without their content, give the
    # neighbours; then the one lesson is read whole.
    lessons = list(
        LessonPage.objects.live()
        .public()
        .child_of(course)
        .defer("intro", "content", "lesson_objectives", "lesson_prerequisites", "resources")
        .order_by("lesson_number", "path")
    )
    index = next((i for i, item in enumerate(lessons) if item.slug == lesson_slug), None)
    if index is None:
        raise Http404("No such lesson in this course.")
    lesson = LessonPage.objects.select_related("intro_video", "recap_video").get(
        pk=lessons[index].pk
    )
    chapter_info = _lesson_chapter(course, lessons, lessons[index])

    return Response(
        {
            "id": lesson.id,
            "title": lesson.title,
            "slug": lesson.slug,
            "lesson_number": lesson.lesson_number,
            "estimated_duration": lesson.estimated_duration,
            "intro": rich_text_field(lesson.intro),
            "intro_video": video_as_json(lesson.intro_video),
            "recap_video": recap_as_json(lesson.recap_video, lesson.content),
            # Who talks in it; the words and recordings are fetched from `lesson_voice`.
            "talking_tutors": talking_tutors(lesson),
            "objectives": [str(block.value) for block in lesson.lesson_objectives],
            "content": serialize_streamfield(lesson.content, request),
            "resources": [
                {
                    "title": block.value.get("title", ""),
                    "url": block.value.get("url", ""),
                    "description": block.value.get("description") or "",
                    "type": block.value.get("type", ""),
                }
                for block in lesson.resources
            ],
            "course": {"id": course.id, "slug": course.slug, "title": course.title},
            "chapter": chapter_info,
            # The lesson is a child of this course, so it is the nearest one.
            "course_is_free": course.tutor_is_free,
            # Opening the course's first lesson is one of the ways into its welcome.
            "welcome_due": index == 0
            and welcome_due(request.user, course, [item.pk for item in lessons]),
            "navigation": {
                "previous": _lesson_link(lessons[index - 1] if index > 0 else None),
                "next": _lesson_link(lessons[index + 1] if index + 1 < len(lessons) else None),
            },
        }
    )


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def lesson_voice(request: Request, course_slug: str, lesson_slug: str) -> Response:
    """What a talking tutor says in a lesson, with recordings, timings and mouth shapes.

    `?tutor=` names the tutor, Alto when it is left out; one without words here has no lines.
    As open as the lesson itself. A line whose card has changed is left out.
    """
    from apps.blog.lesson_voices import ALTO, voice_as_json

    lesson = _live_lesson(course_slug, lesson_slug)
    return Response(voice_as_json(lesson, request.query_params.get("tutor", ALTO)))


def _matching(model: Any, search: Optional[str]) -> Any:
    """The live, public pages of this type, narrowed to a search if there is one.

    The search is a subquery of its own, so the result can still be filtered:
    Wagtail refuses to search a queryset filtered on a field it does not index.
    """
    pages = model.objects.live().public()
    if search:
        found = model.objects.search(search).get_queryset()
        pages = pages.filter(pk__in=found.order_by().values("pk"))
    return pages


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def exercises_list(request: Request) -> Response:
    """Get list of Wagtail exercises with filtering and pagination."""
    try:
        from django.db.models import Q
        from wagtail.models import Page

        from apps.blog.models import ExercisePage, StepBasedExercisePage

        # Get query parameters
        exercise_type = request.GET.get("type")
        difficulty = request.GET.get("difficulty")
        programming_language = request.GET.get("language")
        search = request.GET.get("search")
        page_num = _page_number(request)
        page_size = _page_size(request, default=12)
        include_step_based = request.GET.get("step_based", "true").lower() == "true"

        # Both kinds of exercise share one list, so the page of ids is cut from
        # their common table and only the exercises on it are read in full.
        regular_exercises = _matching(ExercisePage, search)
        if exercise_type:
            regular_exercises = regular_exercises.filter(exercise_type=exercise_type)
        if difficulty:
            regular_exercises = regular_exercises.filter(difficulty=difficulty)
        if programming_language:
            regular_exercises = regular_exercises.filter(programming_language=programming_language)
        listed = Q(pk__in=regular_exercises.values("pk"))

        if include_step_based:
            # Of the filters, only the difficulty applies to these.
            step_exercises = _matching(StepBasedExercisePage, search)
            if difficulty:
                step_exercises = step_exercises.filter(difficulty=difficulty)
            listed |= Q(pk__in=step_exercises.values("pk"))

        # Newest first
        listed_ids = Page.objects.filter(listed).order_by("-pk").values_list("pk", flat=True)
        total_count = listed_ids.count()
        start = (page_num - 1) * page_size
        end = start + page_size
        page_ids = list(listed_ids[start:end])

        on_page: dict[int, dict[str, Any]] = {}
        for exercise in ExercisePage.objects.filter(pk__in=page_ids):
            on_page[exercise.pk] = {
                "id": exercise.id,
                "title": exercise.title,
                "slug": exercise.slug,
                "url": exercise.url,
                "type": "exercise",
                "exercise_type": exercise.exercise_type,
                "difficulty": exercise.difficulty,
                "points": exercise.points,
                "programming_language": exercise.programming_language,
                "layout_type": exercise.layout_type,
                # Links are not expanded: a list row shows plain text, and each
                # link would cost a query.
                "description": sanitize_rich_text(exercise.description),
                "has_template": bool(exercise.template_code),
                "has_hints": bool(exercise.progressive_hints),
                # Skip parent/grandparent to avoid N+1 queries
                # Frontend should fetch these separately if needed
                "lesson_title": None,
                "course_title": None,
            }
        if include_step_based:
            for exercise in StepBasedExercisePage.objects.filter(pk__in=page_ids):
                on_page[exercise.pk] = {
                    "id": exercise.id,
                    "title": exercise.title,
                    "slug": exercise.slug,
                    "url": exercise.url,
                    "type": "step_based",
                    "exercise_type": "step_based",
                    "difficulty": exercise.difficulty,
                    "points": exercise.total_points,
                    "estimated_time": exercise.estimated_time,
                    "require_sequential": exercise.require_sequential,
                    "step_count": len(exercise.exercise_steps) if exercise.exercise_steps else 0,
                    # Skip parent/grandparent to avoid N+1 queries
                    "lesson_title": None,
                    "course_title": None,
                }
        # A page deleted since the ids were read is left out.
        paginated_exercises = [on_page[pk] for pk in page_ids if pk in on_page]

        pagination = {
            "current_page": page_num,
            "total_pages": (total_count + page_size - 1) // page_size,
            "total_count": total_count,
            "page_size": page_size,
            "has_next": end < total_count,
            "has_previous": page_num > 1,
        }

        return Response({"exercises": paginated_exercises, "pagination": pagination})

    except Http404:
        # A missing page is a 404, not a server error.
        raise
    except Exception:
        return _unexpected_error("Failed to fetch exercises")


def _answer_position(value: Any, option_count: int) -> Optional[int]:
    """value as a position among the options, or None. "1" and 1.0 count as 1."""
    if isinstance(value, str) and value.strip().isdigit():
        value = int(value.strip())
    elif isinstance(value, float) and value.is_integer():
        value = int(value)
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value if 0 <= value < option_count else None


def _page_quiz(stored: Any, slug: str = "") -> list[dict[str, Any]]:
    """
    An ExercisePage's question_data as the questions the quiz component reads.

    The stored value is one question ({question, options, correct_answer}),
    or {questions: [...]}, or a list of questions, or any of those as JSON
    text. A question that cannot be asked (no text, fewer than two options,
    an option that is not text or a number, no valid right answer) is left
    out, with a warning in the log.
    """
    if isinstance(stored, str):
        try:
            stored = json.loads(stored)
        except ValueError:
            stored = None
    if isinstance(stored, dict):
        stored = stored["questions"] if "questions" in stored else [stored]
    if not isinstance(stored, list):
        return []
    questions: list[dict[str, Any]] = []
    for position, entry in enumerate(stored, start=1):
        text = entry.get("question") if isinstance(entry, dict) else None
        stored_options = entry.get("options") if isinstance(entry, dict) else None
        options: list[Any] = stored_options if isinstance(stored_options, list) else []
        usable = (
            isinstance(text, str)
            and bool(text.strip())
            and len(options) >= 2
            and all(
                isinstance(option, (str, int, float)) and not isinstance(option, bool)
                for option in options
            )
        )
        correct = None
        if usable:
            correct = _answer_position(entry.get("correct"), len(options))
            if correct is None:
                correct = _answer_position(entry.get("correct_answer"), len(options))
        if correct is None:
            logger.warning(
                "Quiz exercise %r: question %d cannot be asked and is left out", slug, position
            )
            continue
        explanation = entry.get("explanation")
        questions.append(
            {
                "id": len(questions) + 1,
                "question": text,
                "options": [str(option) for option in options],
                "correct": correct,
                "explanation": explanation if isinstance(explanation, str) else "",
            }
        )
    return questions


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def exercise_detail(
    request: Request,
    exercise_slug: str,
    course_slug: Optional[str] = None,
    lesson_slug: Optional[str] = None,
) -> Response:
    """
    Get detailed information about a specific exercise.

    The nested course/lesson address passes its two slugs as well; the
    exercise must then be a child of that lesson in that course.
    """
    try:
        from apps.blog.models import ExercisePage

        # Get the exercise with optimized prefetch
        # Note: ExercisePage doesn't have tags field
        exercises = ExercisePage.objects.live().public().select_related("owner")
        if course_slug is not None:
            from apps.blog.models import CoursePage, LessonPage

            course = get_object_or_404(CoursePage.objects.live().public(), slug=course_slug)
            lesson = get_object_or_404(
                LessonPage.objects.live().public().child_of(course), slug=lesson_slug
            )
            exercises = exercises.child_of(lesson)
        exercise = _only_exercise(exercises, exercise_slug)

        # Parse progressive hints JSON
        progressive_hints = []
        if exercise.progressive_hints:
            if isinstance(exercise.progressive_hints, list):
                progressive_hints = exercise.progressive_hints
            elif isinstance(exercise.progressive_hints, str):
                try:
                    progressive_hints = json.loads(exercise.progressive_hints)
                except (ValueError, json.JSONDecodeError):
                    progressive_hints = []

        # Parse solutions JSON
        solutions = {}
        if exercise.solutions:
            if isinstance(exercise.solutions, dict):
                solutions = exercise.solutions
            elif isinstance(exercise.solutions, str):
                try:
                    solutions = json.loads(exercise.solutions)
                except (ValueError, json.JSONDecodeError):
                    solutions = {}

        # Parse alternative solutions JSON
        alternative_solutions = {}
        if exercise.alternative_solutions:
            if isinstance(exercise.alternative_solutions, dict):
                alternative_solutions = exercise.alternative_solutions
            elif isinstance(exercise.alternative_solutions, str):
                try:
                    alternative_solutions = json.loads(exercise.alternative_solutions)
                except (ValueError, json.JSONDecodeError):
                    alternative_solutions = {}

        # Serialize exercise content
        exercise_content = []
        if exercise.exercise_content:
            for block in exercise.exercise_content:
                if block.block_type == "instruction":
                    exercise_content.append(
                        {"type": "instruction", "value": sanitize_rich_text(str(block.value))}
                    )
                elif block.block_type == "code_example":
                    exercise_content.append(
                        {
                            "type": "code_example",
                            "title": block.value.get("title", ""),
                            "language": block.value.get("language", "python"),
                            "code": block.value.get("code", ""),
                            "explanation": sanitize_rich_text(
                                str(block.value.get("explanation", ""))
                            ),
                        }
                    )
                elif block.block_type == "hint_block":
                    exercise_content.append(
                        {
                            "type": "hint_block",
                            "hint_type": block.value.get("hint_type", "general"),
                            "content": sanitize_rich_text(str(block.value.get("content", ""))),
                        }
                    )

        # Serialize test cases
        test_cases = []
        if exercise.test_cases:
            for block in exercise.test_cases:
                # A hidden test case is for final validation; its expected
                # output is the answer, so it is left out of the response.
                if block.block_type == "test_case" and not block.value.get("is_hidden", False):
                    test_cases.append(
                        {
                            "input": block.value.get("input", ""),
                            "expected_output": block.value.get("expected_output", ""),
                            "description": block.value.get("description", ""),
                            "is_hidden": False,
                        }
                    )

        # Serialize hints
        hints_data = []
        if exercise.hints:
            for block in exercise.hints:
                if block.block_type == "hint":
                    hints_data.append(
                        {
                            "hint_text": sanitize_rich_text(str(block.value.get("hint_text", ""))),
                            "reveal_after_attempts": block.value.get("reveal_after_attempts", 3),
                        }
                    )

        # A quiz is checked in the browser, like a fill-in-the-blank, so its
        # answers go with it. No other type sends anything from question_data.
        quiz = {}
        if exercise.exercise_type in ("multiple_choice", "quiz"):
            quiz = {
                "quiz": {
                    "questions": _page_quiz(exercise.question_data, exercise.slug),
                    # Cleaned as a step's hints are: a stored triggerAttempts of
                    # 0 would open the first hint as the page loads.
                    "progressiveHints": _step_hints(exercise.progressive_hints),
                }
            }

        return Response(
            {
                **quiz,
                "id": exercise.id,
                "title": exercise.title,
                "slug": exercise.slug,
                "url": exercise.url,
                "exercise_type": exercise.exercise_type,
                "difficulty": exercise.difficulty,
                "points": exercise.points,
                "programming_language": exercise.programming_language,
                "layout_type": exercise.layout_type,
                "show_sidebar": exercise.show_sidebar,
                "code_editor_height": exercise.code_editor_height,
                "description": rich_text_field(exercise.description),
                "starter_code": exercise.starter_code,
                "template_code": exercise.template_code,
                "template": exercise.template_code,  # Alias for frontend compatibility
                "solutions": solutions,
                "alternative_solutions": alternative_solutions,
                "alternativeSolutions": alternative_solutions,  # Alias for frontend compatibility
                "progressive_hints": progressive_hints,
                "progressiveHints": progressive_hints,  # Alias for frontend compatibility
                "exercise_content": exercise_content,
                "test_cases": test_cases,
                "hints": hints_data,
                "language": exercise.programming_language,  # Alias for frontend compatibility
                "course_is_free": is_free_course_page(exercise),
                **_exercise_place(exercise),
            }
        )

    except Http404:
        # A missing page is a 404, not a server error.
        raise
    except Exception:
        return _unexpected_error("Failed to fetch exercise")


# Hint types the seed commands wrote, under the names the hint panel knows.
_HINT_TYPE_NAMES = {"near_solution": "near-solution", "syntax": "structure"}


def _whole_number(value: Any, least: int, default: int) -> int:
    """value if it is a whole number of at least `least`, else the default."""
    if isinstance(value, bool) or not isinstance(value, int):
        return default
    return max(value, least)


def _step_alternatives(stored: Any) -> dict[str, list[str]]:
    """A step's other accepted answers: JSON text of lists keyed by blank number.

    Anything that is not that shape is left out rather than breaking the step.
    """
    try:
        parsed = json.loads(stored) if isinstance(stored, str) and stored.strip() else stored
    except ValueError:
        return {}
    if not isinstance(parsed, dict):
        return {}
    alternatives: dict[str, list[str]] = {}
    for key, answers in parsed.items():
        if isinstance(answers, str):
            answers = [answers]
        if isinstance(answers, list):
            # Trimmed, as the learner's answer is; an empty answer is dropped.
            kept = [
                answer.strip() for answer in answers if isinstance(answer, str) and answer.strip()
            ]
            if kept:
                alternatives[str(key)] = kept
    return alternatives


def _step_hints(stored: Any) -> list[dict[str, Any]]:
    """
    A step's progressive hints in the shape ProgressiveHintPanel.jsx needs.

    They are typed by hand as JSON text, so only what the panel can show is
    kept: objects with text, levelled 1, 2, 3 in order. A first hint with
    triggerAttempts 0 would open as the page loads, so the least is 1.
    """
    if isinstance(stored, str):
        try:
            stored = json.loads(stored or "[]")
        except ValueError:
            return []
    if not isinstance(stored, list):
        return []
    hints: list[dict[str, Any]] = []
    for entry in stored:
        if not isinstance(entry, dict):
            continue
        content = entry.get("content")
        if not isinstance(content, str) or not content.strip():
            continue
        hint_type = str(entry.get("type") or "conceptual")
        title = entry.get("title")
        hints.append(
            {
                "level": len(hints) + 1,
                "type": _HINT_TYPE_NAMES.get(hint_type, hint_type),
                "title": title if isinstance(title, str) and title else "Hint",
                "content": content,
                "triggerTime": _whole_number(entry.get("triggerTime"), 1, 60),
                "triggerAttempts": _whole_number(entry.get("triggerAttempts"), 1, 2),
            }
        )
    return hints


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def step_exercise_detail(request: Request, exercise_slug: str) -> Response:
    """Get detailed information about a specific step-based exercise."""
    try:
        from apps.blog.models import StepBasedExercisePage

        # Get the exercise with optimized prefetch
        # Note: StepBasedExercisePage doesn't have tags field
        exercise = _only_exercise(
            StepBasedExercisePage.objects.live().public().select_related("owner"), exercise_slug
        )

        # Serialize exercise steps
        steps = []
        if exercise.exercise_steps:
            for block in exercise.exercise_steps:
                if block.block_type == "exercise_step":
                    step_data = {
                        "step_number": block.value.get("step_number", 1),
                        "title": block.value.get("title", ""),
                        "description": sanitize_rich_text(str(block.value.get("description", ""))),
                        "exercise_type": block.value.get("exercise_type", "code"),
                        "template": block.value.get("template", ""),
                        "points": block.value.get("points", 10),
                        "success_message": block.value.get("success_message", ""),
                        "hint": block.value.get("hint", ""),
                    }

                    # Parse solutions JSON for this step
                    solutions_text = block.value.get("solutions", "")
                    if solutions_text:
                        try:
                            step_data["solutions"] = json.loads(solutions_text)
                        except (ValueError, json.JSONDecodeError):
                            step_data["solutions"] = {}
                    else:
                        step_data["solutions"] = {}

                    step_data["alternative_solutions"] = _step_alternatives(
                        block.value.get("alternative_solutions")
                    )

                    step_data["progressive_hints"] = _step_hints(
                        block.value.get("progressive_hints")
                    )

                    steps.append(step_data)

        # Sort steps by step_number
        steps.sort(key=lambda x: x["step_number"])

        # Serialize general hints
        general_hints = []
        if exercise.general_hints:
            for block in exercise.general_hints:
                if block.block_type == "hint":
                    general_hints.append(
                        {
                            "hint_text": sanitize_rich_text(str(block.value.get("hint_text", ""))),
                            "show_after_step": block.value.get("show_after_step", 1),
                        }
                    )

        return Response(
            {
                "id": exercise.id,
                "title": exercise.title,
                "slug": exercise.slug,
                "url": exercise.url,
                "type": "step_based",
                "require_sequential": exercise.require_sequential,
                "total_points": exercise.total_points,
                "difficulty": exercise.difficulty,
                "estimated_time": exercise.estimated_time,
                "steps": steps,
                "step_count": len(steps),
                "general_hints": general_hints,
                "course_is_free": is_free_course_page(exercise),
                **_exercise_place(exercise),
            }
        )

    except Http404:
        # A missing page is a 404, not a server error.
        raise
    except Exception:
        return _unexpected_error("Failed to fetch step-based exercise")


PLAYGROUND_DEFAULT_CODE = """# Write Python here, then press Run.
name = "world"
print(f"Hello, {name}!")
"""

PLAYGROUND_EXAMPLE_LEVELS = {
    "basic": "Basic",
    "intermediate": "Intermediate",
    "advanced": "Advanced",
}


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def wagtail_playground(request: Request) -> Response:
    """What the React playground page shows: the live Wagtail playground page, or defaults.

    The page is optional content, so its absence is not an error: the editor works without it.
    Every key is always present, because the React page reads them without checking.
    """
    from apps.blog.models import CodePlaygroundPage

    if not settings.PLAYGROUND_ENABLED:
        return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

    page = CodePlaygroundPage.objects.live().public().first()
    if page is None:
        return Response(
            {
                "title": "Playground",
                "description": "",
                "default_code": PLAYGROUND_DEFAULT_CODE,
                "programming_language": "python",
                "settings": {
                    "enable_file_operations": True,
                    "enable_auto_save": False,
                    "enable_multiple_languages": False,
                },
                "features": [],
                "shortcuts": [],
                "code_examples": [],
            }
        )

    return Response(
        {
            "title": page.title,
            "description": rich_text_field(page.description),
            "default_code": page.default_code or PLAYGROUND_DEFAULT_CODE,
            "programming_language": page.programming_language,
            "settings": {
                "enable_file_operations": page.enable_file_operations,
                "enable_auto_save": page.enable_auto_save,
                "enable_multiple_languages": page.enable_multiple_languages,
            },
            "features": [
                {"title": block.value["title"], "description": block.value["description"]}
                for block in page.features
            ],
            "shortcuts": [
                {"keys": block.value["keys"], "description": block.value["description"]}
                for block in page.shortcuts
            ],
            "code_examples": [
                {
                    "title": block.value["title"],
                    "description": block.value["description"],
                    "language": block.value["language"],
                    "code": block.value["code"],
                    "category": PLAYGROUND_EXAMPLE_LEVELS.get(
                        block.value["category"], block.value["category"]
                    ),
                }
                for block in page.code_examples
            ],
        }
    )


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
@ratelimit(key="user", rate="60/m", method="POST", block=True)
def wagtail_course_enroll(request: Request, course_slug: str) -> Response:
    """Enroll in a Wagtail course.

    {"welcomed": true} also records that the learner has left the course's welcome.
    """
    welcomed = request.data.get("welcomed", False) if isinstance(request.data, dict) else False
    if not isinstance(welcomed, bool):
        return Response(
            {"error": "welcomed must be true or false"}, status=status.HTTP_400_BAD_REQUEST
        )

    try:
        from apps.blog.models import CoursePage, WagtailCourseEnrollment

        # Simple fetch - no related data needed for enrollment
        course = get_object_or_404(CoursePage.objects.live().public(), slug=course_slug)

        # Check if already enrolled
        enrollment, created = WagtailCourseEnrollment.objects.get_or_create(
            user=signed_in_user(request), course=course
        )
        # Lessons finished before enrolling (or before unenrolling) still count.
        enrollment.update_progress()
        if welcomed:
            enrollment.welcomed = True
            enrollment.save(update_fields=["welcomed"])

        if created:
            return Response(
                {
                    "message": "Successfully enrolled in course",
                    "enrollment": {
                        "enrolled": True,
                        "enrolled_at": enrollment.enrolled_at,
                        "progress_percentage": enrollment.progress_percentage,
                    },
                },
                status=status.HTTP_201_CREATED,
            )
        else:
            return Response(
                {
                    "message": "Already enrolled in this course",
                    "enrollment": {
                        "enrolled": True,
                        "enrolled_at": enrollment.enrolled_at,
                        "progress_percentage": enrollment.progress_percentage,
                    },
                },
                status=status.HTTP_200_OK,
            )

    except Http404:
        # A missing page is a 404, not a server error.
        raise
    except Exception:
        return _unexpected_error("Failed to enroll", status.HTTP_400_BAD_REQUEST)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
@ratelimit(key="user", rate="60/m", method="POST", block=True)
def wagtail_course_unenroll(request: Request, course_slug: str) -> Response:
    """Unenroll from a Wagtail course."""
    try:
        from apps.blog.models import CoursePage, WagtailCourseEnrollment

        # Simple fetch - no related data needed for unenrollment
        course = get_object_or_404(CoursePage.objects.live().public(), slug=course_slug)

        enrollment = WagtailCourseEnrollment.objects.filter(
            user=signed_in_user(request), course=course
        ).first()

        if enrollment:
            enrollment.delete()
            return Response(
                {"message": "Successfully unenrolled from course"}, status=status.HTTP_200_OK
            )
        else:
            return Response(
                {"error": "Not enrolled in this course"}, status=status.HTTP_404_NOT_FOUND
            )

    except Http404:
        # A missing page is a 404, not a server error.
        raise
    except Exception:
        return _unexpected_error("Failed to unenroll", status.HTTP_400_BAD_REQUEST)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def wagtail_course_enrollment_status(request: Request, course_slug: str) -> Response:
    """Get enrollment status for a Wagtail course."""
    try:
        from apps.blog.models import CoursePage, WagtailCourseEnrollment

        # Simple fetch - no related data needed for status check
        course = get_object_or_404(CoursePage.objects.live().public(), slug=course_slug)

        enrollment = WagtailCourseEnrollment.objects.filter(
            user=signed_in_user(request), course=course
        ).first()

        if enrollment:
            return Response(
                {
                    "enrolled": True,
                    "enrollment": {
                        "enrolled_at": enrollment.enrolled_at,
                        "progress_percentage": enrollment.progress_percentage,
                        "completed": enrollment.completed,
                        "completed_at": enrollment.completed_at,
                        "last_activity": enrollment.last_activity,
                        "total_time_spent": enrollment.total_time_spent,
                    },
                }
            )
        else:
            return Response({"enrolled": False, "enrollment": None})

    except Http404:
        # A missing page is a 404, not a server error.
        raise
    except Exception:
        return _unexpected_error("Failed to get enrollment status", status.HTTP_400_BAD_REQUEST)
