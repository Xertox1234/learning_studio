"""
API URL configuration for Learning Studio.
Provides REST API endpoints for all core functionality.
"""

from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView
from rest_framework import permissions
from rest_framework.routers import DefaultRouter

from . import auth_views
from .views import (
    code_execution,
    lesson_position,
    progress,
    project_chat,
    projects,
    puzzle_hints,
    tutor,
    wagtail,
)

# 🔒 SECURITY: Cookie-based JWT authentication (CVE-2024-JWT-003)
from .views.auth import CookieTokenObtainPairView, CookieTokenRefreshView

# Import from new modular structure
from .viewsets import community, exercises, learning, user

# API Router for ViewSets
router = DefaultRouter()

# User Management API
router.register(r"users", user.UserViewSet)
router.register(r"user-profiles", user.UserProfileViewSet)

# Learning Management API
router.register(r"categories", learning.CategoryViewSet)
router.register(r"courses", learning.CourseViewSet)
router.register(r"lessons", learning.LessonViewSet)
router.register(r"enrollments", learning.CourseEnrollmentViewSet, basename="courseenrollment")
router.register(r"progress", learning.UserProgressViewSet, basename="userprogress")
router.register(r"learning-paths", learning.LearningPathViewSet)
router.register(r"reviews", learning.CourseReviewViewSet, basename="coursereview")

# Exercise System API
router.register(r"programming-languages", exercises.ProgrammingLanguageViewSet)
router.register(r"exercise-types", exercises.ExerciseTypeViewSet)
router.register(r"exercises", exercises.ExerciseViewSet)
router.register(r"submissions", exercises.SubmissionViewSet, basename="submission")
router.register(r"test-cases", exercises.TestCaseViewSet)
router.register(r"exercise-progress", exercises.StudentProgressViewSet, basename="studentprogress")
router.register(r"hints", exercises.ExerciseHintViewSet)

# Community Features API
router.register(r"discussions", community.DiscussionViewSet)
router.register(r"discussion-replies", community.DiscussionReplyViewSet, basename="discussionreply")
router.register(r"study-groups", community.StudyGroupViewSet)
router.register(r"study-group-posts", community.StudyGroupPostViewSet, basename="studygrouppost")
router.register(r"peer-reviews", community.PeerReviewViewSet)
router.register(r"code-reviews", community.CodeReviewViewSet, basename="codereview")
router.register(r"learning-buddies", community.LearningBuddyViewSet, basename="learningbuddy")
router.register(r"learning-sessions", community.LearningSessionViewSet)
router.register(r"notifications", community.NotificationViewSet, basename="notification")

app_name = "api"

urlpatterns = [
    # API Root
    path("v1/", include(router.urls)),
    path("v1/billing/", include("apps.billing.urls")),
    # Authentication endpoints for React frontend
    path("v1/auth/user/", auth_views.current_user, name="current-user"),
    path("v1/auth/theme/", auth_views.theme_preference, name="auth-theme"),
    path("v1/auth/tutor/", auth_views.tutor_preference, name="auth-tutor"),
    # 🔒 SECURITY: Cookie-based JWT authentication (CVE-2024-JWT-003)
    # Login sets httpOnly cookies for access and refresh tokens
    path("v1/auth/login/", CookieTokenObtainPairView.as_view(), name="auth-login"),
    path("v1/auth/register/", auth_views.register, name="auth-register"),
    # Logout clears httpOnly cookies (uses updated function-based view)
    path("v1/auth/logout/", auth_views.logout, name="auth-logout"),
    # Token refresh from httpOnly cookie
    path("v1/auth/refresh/", CookieTokenRefreshView.as_view(), name="auth-refresh"),
    path("v1/auth/status/", auth_views.auth_status, name="auth-status"),
    # DRF Authentication (for browsable API)
    path("auth/", include("rest_framework.urls")),
    # Custom API endpoints
    path("v1/code-execution/", code_execution.CodeExecutionView.as_view(), name="code-execution"),
    # Docker-based code execution endpoints
    path("v1/execute/", code_execution.execute_code, name="execute-code"),
    path(
        "v1/exercises/<int:exercise_id>/submit/",
        code_execution.submit_exercise_code,
        name="submit-exercise-code",
    ),
    path("v1/docker/status/", code_execution.docker_status, name="docker-status"),
    # Blog/Wagtail API endpoints - using views for compatibility during migration
    path("v1/blog/", wagtail.blog_index, name="blog-index"),
    path("v1/blog/categories/", wagtail.blog_categories, name="blog-categories"),
    path("v1/blog/<slug:post_slug>/", wagtail.blog_post_detail, name="blog-post-detail"),
    path("v1/wagtail/homepage/", wagtail.wagtail_homepage, name="wagtail-homepage"),
    path("v1/wagtail/playground/", wagtail.wagtail_playground, name="wagtail-playground"),
    # Wagtail Learning Content API endpoints
    path("v1/learning/", wagtail.learning_index, name="learning-index"),
    path("v1/learning/courses/", wagtail.courses_list, name="courses-list"),
    path("v1/learning/courses/<slug:course_slug>/", wagtail.course_detail, name="course-detail"),
    path(
        "v1/learning/courses/<slug:course_slug>/exercises/",
        wagtail.course_exercises,
        name="course-exercises",
    ),
    path(
        "v1/learning/courses/<slug:course_slug>/lessons/<slug:lesson_slug>/",
        wagtail.lesson_detail,
        name="lesson-detail",
    ),
    path(
        "v1/learning/courses/<slug:course_slug>/lessons/<slug:lesson_slug>/progress/",
        wagtail.lesson_progress,
        name="lesson-progress",
    ),
    path(
        "v1/learning/courses/<slug:course_slug>/lessons/<slug:lesson_slug>/complete/",
        wagtail.complete_lesson,
        name="complete-lesson",
    ),
    path(
        "v1/learning/courses/<slug:course_slug>/lessons/<slug:lesson_slug>/position/",
        lesson_position.lesson_position,
        name="lesson-position",
    ),
    path(
        "v1/learning/lesson-positions/import/",
        lesson_position.import_lesson_positions,
        name="lesson-positions-import",
    ),
    path("v1/puzzle-hints/", puzzle_hints.record_puzzle_hint, name="puzzle-hints"),
    path("v1/tutor/", tutor.ask_tutor, name="tutor"),
    path("v1/projects/", projects.ProjectListView.as_view(), name="projects"),
    path("v1/projects/<int:project_id>/", projects.ProjectDetailView.as_view(), name="project"),
    path(
        "v1/projects/<int:project_id>/files/",
        projects.ProjectFileListView.as_view(),
        name="project-files",
    ),
    path(
        "v1/projects/<int:project_id>/files/<int:file_id>/",
        projects.ProjectFileDetailView.as_view(),
        name="project-file",
    ),
    path(
        "v1/projects/<int:project_id>/chat/",
        project_chat.ProjectChatView.as_view(),
        name="project-chat",
    ),
    path(
        "v1/learning/courses/<slug:course_slug>/lessons/<slug:lesson_slug>/exercises/<slug:exercise_slug>/",
        wagtail.exercise_detail,
        name="exercise-detail",
    ),
    # Wagtail Exercise API endpoints
    path("v1/wagtail/exercises/", wagtail.exercises_list, name="wagtail-exercises-list"),
    path(
        "v1/wagtail/exercises/<slug:exercise_slug>/",
        wagtail.exercise_detail,
        name="wagtail-exercise-detail",
    ),
    path(
        "v1/wagtail/step-exercises/<slug:exercise_slug>/",
        wagtail.step_exercise_detail,
        name="step-exercise-detail",
    ),
    # Wagtail Course Enrollment endpoints
    path(
        "v1/learning/courses/<slug:course_slug>/enroll/",
        wagtail.wagtail_course_enroll,
        name="wagtail-course-enroll",
    ),
    path(
        "v1/learning/courses/<slug:course_slug>/unenroll/",
        wagtail.wagtail_course_unenroll,
        name="wagtail-course-unenroll",
    ),
    path(
        "v1/learning/courses/<slug:course_slug>/enrollment-status/",
        wagtail.wagtail_course_enrollment_status,
        name="wagtail-course-enrollment-status",
    ),
    path(
        "v1/wagtail/user-enrollments/",
        wagtail.wagtail_user_enrollments,
        name="wagtail-user-enrollments",
    ),
    # Progress Tracking API endpoints
    path(
        "v1/lessons/<int:lesson_id>/complete/",
        progress.mark_lesson_complete,
        name="mark-lesson-complete",
    ),
    path(
        "v1/lessons/<int:lesson_id>/progress/",
        progress.get_lesson_progress,
        name="get-lesson-progress",
    ),
    path(
        "v1/lessons/<int:lesson_id>/position/",
        progress.update_lesson_position,
        name="update-lesson-position",
    ),
    path("v1/lessons/<int:lesson_id>/bookmark/", progress.bookmark_lesson, name="bookmark-lesson"),
    path(
        "v1/courses/<int:course_id>/progress/",
        progress.get_course_progress,
        name="get-course-progress",
    ),
    # API Schema & Docs (public)
    path(
        "schema/",
        SpectacularAPIView.as_view(permission_classes=[permissions.AllowAny]),
        name="schema",
    ),
    path(
        "docs/",
        SpectacularSwaggerView.as_view(
            url_name="schema", permission_classes=[permissions.AllowAny]
        ),
        name="swagger-ui",
    ),
    path(
        "redoc/",
        SpectacularRedocView.as_view(url_name="schema", permission_classes=[permissions.AllowAny]),
        name="redoc",
    ),
]
