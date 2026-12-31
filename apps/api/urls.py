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
    account,
    app_auth,
    code_execution,
    first_answers,
    lesson_position,
    my_courses,
    play,
    practice,
    project_chat,
    projects,
    puzzle_hints,
    tutor,
    wagtail,
)

# 🔒 SECURITY: Cookie-based JWT authentication (CVE-2024-JWT-003)
from .views.auth import CookieTokenObtainPairView, CookieTokenRefreshView

# Import from new modular structure
from .viewsets import user

# API Router for ViewSets
router = DefaultRouter()

# User Management API
router.register(r"users", user.UserViewSet)
router.register(r"user-profiles", user.UserProfileViewSet)

app_name = "api"

urlpatterns = [
    # API Root
    path("v1/", include(router.urls)),
    path("v1/billing/", include("apps.billing.urls")),
    # Authentication endpoints for React frontend
    path("v1/auth/user/", auth_views.current_user, name="current-user"),
    path("v1/auth/theme/", auth_views.theme_preference, name="auth-theme"),
    path("v1/auth/tutor/", auth_views.tutor_preference, name="auth-tutor"),
    path("v1/auth/lesson-tour/", auth_views.lesson_tour, name="auth-lesson-tour"),
    # 🔒 SECURITY: Cookie-based JWT authentication (CVE-2024-JWT-003)
    # Login sets httpOnly cookies for access and refresh tokens
    path("v1/auth/login/", CookieTokenObtainPairView.as_view(), name="auth-login"),
    path("v1/auth/register/", auth_views.register, name="auth-register"),
    # Logout clears httpOnly cookies (uses updated function-based view)
    path("v1/auth/logout/", auth_views.logout, name="auth-logout"),
    # Token refresh from httpOnly cookie
    path("v1/auth/refresh/", CookieTokenRefreshView.as_view(), name="auth-refresh"),
    # The signed-in learner's own account
    path("v1/auth/account/", account.account, name="account"),
    path("v1/auth/account/password/", account.password, name="account-password"),
    path("v1/auth/account/email/", account.email, name="account-email"),
    path("v1/auth/account/email/confirm/", account.confirm_email, name="account-email-confirm"),
    path("v1/auth/account/email/resend/", account.resend_email, name="account-email-resend"),
    path("v1/auth/account/delete/", account.delete, name="account-delete"),
    # The phone app signs in with the same accounts, but keeps its tokens itself.
    path("v1/auth/app/login/", app_auth.AppLoginView.as_view(), name="app-login"),
    path("v1/auth/app/register/", app_auth.app_register, name="app-register"),
    path("v1/auth/app/refresh/", app_auth.AppRefreshView.as_view(), name="app-refresh"),
    path("v1/auth/app/logout/", app_auth.app_logout, name="app-logout"),
    path("v1/auth/status/", auth_views.auth_status, name="auth-status"),
    # DRF Authentication (for browsable API)
    path("auth/", include("rest_framework.urls")),
    # Docker-based code execution endpoints
    path("v1/execute/", code_execution.execute_code, name="execute-code"),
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
        "v1/learning/courses/<slug:course_slug>/lessons/<slug:lesson_slug>/voice/",
        wagtail.lesson_voice,
        name="lesson-voice",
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
        "v1/learning/courses/<slug:course_slug>/lessons/<slug:lesson_slug>/answers/",
        first_answers.record_first_answer,
        name="lesson-first-answer",
    ),
    path(
        "v1/learning/lesson-positions/import/",
        lesson_position.import_lesson_positions,
        name="lesson-positions-import",
    ),
    path("v1/learning/my-courses/", my_courses.my_courses, name="my-courses"),
    path("v1/learning/practice/", practice.practice_set, name="practice-set"),
    path("v1/learning/practice/answers/", practice.practice_answer, name="practice-answer"),
    path("v1/learning/play/", play.overview, name="play"),
    path("v1/learning/play/rounds/", play.start_round, name="play-start"),
    path("v1/learning/play/rounds/<uuid:round_id>/", play.round_progress, name="play-progress"),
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
