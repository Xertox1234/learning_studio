"""
URL configuration for learning_community project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.i18n import JavaScriptCatalog

# from apps.learning.views import (
#     home_view, course_list_view, course_detail_view,
#     lesson_detail_view, exercises_list_view, exercise_detail_view, my_courses_view,
#     enroll_course, submit_exercise, test_exercise_interface_view
# )
# from apps.users.views import dashboard_view
from apps.frontend.sitemap import robots_view, sitemap_view
from apps.frontend.views import (
    blog_view,
    forum_home_view,
    home_view,
    playground_view,
    react_login_view,
    react_register_view,
)

# Legacy Django views - DEPRECATED: Migrating to React SPA
# Most views disabled, but execute_code_view kept for deprecation message
from apps.learning.views import execute_code_view
from apps.projects.views import preview_frame

urlpatterns = [
    # Django Admin (moved to different URL)
    path("django-admin/", admin.site.urls),
    # API (must be before Wagtail catch-all)
    # Forum API from the shared wagtail_forum package. Auth comes from the DRF
    # defaults, rate limits from apps.forum_host.throttling.
    path("api/v1/forum/", include("apps.forum_host.api_urls")),
    path("api/", include("apps.api.urls")),
    # Authentication
    path("accounts/", include("allauth.urls")),
    # React authentication pages
    path("login/", react_login_view, name="react_login"),
    path("register/", react_register_view, name="react_register"),
    # LEGACY DJANGO TEMPLATE ROUTES - DISABLED (Now using React SPA)
    # All learning, course, exercise, and dashboard routes are now handled by React
    # API endpoints are available at /api/v1/ for the React frontend
    #
    # DEPRECATED ENDPOINT - Returns 410 Gone with migration guide
    path("execute-code/", execute_code_view, name="execute_code"),
    #
    # path('dashboard/', dashboard_view, name='dashboard'),
    # path('courses/', course_list_view, name='course_list'),
    # path('courses/<slug:slug>/', course_detail_view, name='course_detail'),
    # path('courses/<slug:course_slug>/lessons/<slug:lesson_slug>/', lesson_detail_view, name='lesson_detail'),
    # path('exercises/', exercises_list_view, name='exercises_list'),
    # path('exercises/<int:exercise_id>/', exercise_detail_view, name='exercise_detail'),
    # path('exercises/<int:exercise_id>/submit/', submit_exercise, name='submit_exercise'),
    # path('my-courses/', my_courses_view, name='my_courses'),
    # path('enroll/<int:course_id>/', enroll_course, name='enroll_course'),
    path("playground/", playground_view, name="playground"),
    # wagtail_ai puts a <script> for its translation catalogue on every admin
    # page, the sign-in page included, but registers the catalogue among the
    # admin URLs, which all require a login. Serve the same view at the same
    # path ahead of them so the sign-in page can load it. It holds only the
    # package's interface strings.
    path(
        "admin/ai/jsi18n/",
        JavaScriptCatalog.as_view(packages=["wagtail_ai"]),
        name="wagtail_ai_javascript_catalog_public",
    ),
    # Wagtail CMS (now at /admin/)
    path("admin/", include("wagtail.admin.urls")),
    path("documents/", include("wagtail.documents.urls")),
    path("images/", include("wagtail.images.urls")),
    # React frontend for modern UI (specific routes)
    path("frontend/", include("apps.frontend.urls")),
    # The React forum. Above the Wagtail catch-all because the forum package's
    # index page has this address too.
    path("forum/", forum_home_view, name="forum_home"),
    path("preview-frame/", preview_frame, name="preview-frame"),
    # For crawlers: the public pages' addresses, and where that list is.
    path("sitemap.xml", sitemap_view, name="sitemap"),
    path("robots.txt", robots_view, name="robots"),
    # The React landing page and blog, for the same reason: Wagtail's home page,
    # blog index and posts have these addresses, with the 2025 templates.
    path("", home_view, name="home"),
    re_path(r"^blog/(?P<rest>.*)$", blog_view, name="blog"),
    # Wagtail pages (catch-all - must be last)
    path("", include("wagtail.urls")),
]

# Serve media files in development
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)

    # Django Debug Toolbar
    try:
        import debug_toolbar  # noqa: F401  (only checks that it is installed)

        urlpatterns = [
            path("__debug__/", include("debug_toolbar.urls")),
        ] + urlpatterns
    except ImportError:
        pass
