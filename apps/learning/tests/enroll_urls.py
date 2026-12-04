"""URLconf for the enrollment race tests.

`apps.learning.views.enroll_course` is not mounted in the project's URLs
(the React app enrolls through `/api/v1/learning/courses/<slug>/enroll/`).
These tests exercise the view's row locking directly, so they mount it here.
"""

from django.http import HttpRequest, HttpResponse
from django.urls import URLPattern, path

from apps.learning.views import enroll_course


def course_detail_stub(request: HttpRequest, slug: str) -> HttpResponse:
    """Stands in for the removed template page the view links to."""
    return HttpResponse(slug)


urlpatterns: list[URLPattern] = [
    path("learning/courses/<int:course_id>/enroll/", enroll_course),
    # `Course.get_absolute_url()` reverses this name for the response.
    path("courses/<slug:slug>/", course_detail_stub, name="course_detail"),
]
