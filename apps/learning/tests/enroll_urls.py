"""URLconf for the enrollment race tests.

`apps.learning.views.enroll_course` is not mounted in the project's URLs
(the React app enrolls through `/api/v1/learning/courses/<slug>/enroll/`).
These tests exercise the view's row locking directly, so they mount it here.
"""

from django.urls import URLPattern, path

from apps.learning.views import enroll_course

urlpatterns: list[URLPattern] = [
    path("learning/courses/<int:course_id>/enroll/", enroll_course),
]
