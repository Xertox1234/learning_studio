"""
Function-based views for API endpoints.
"""

from .code_execution import (
    AIAssistanceView,
    CodeExecutionView,
    docker_status,
    execute_code,
    submit_exercise_code,
)
from .wagtail import (
    blog_categories,
    blog_index,
    blog_post_detail,
    course_detail,
    courses_list,
    exercise_detail,
    learning_index,
    lesson_detail,
    wagtail_course_enroll,
    wagtail_course_enrollment_status,
    wagtail_course_unenroll,
    wagtail_homepage,
    wagtail_playground,
    wagtail_user_enrollments,
)

__all__ = [
    # Code Execution
    "execute_code",
    "submit_exercise_code",
    "docker_status",
    "CodeExecutionView",
    "AIAssistanceView",
    # Wagtail/Blog
    "blog_index",
    "blog_post_detail",
    "blog_categories",
    "wagtail_homepage",
    "wagtail_playground",
    "learning_index",
    "courses_list",
    "course_detail",
    "lesson_detail",
    "exercise_detail",
    # Wagtail Enrollment
    "wagtail_course_enroll",
    "wagtail_course_unenroll",
    "wagtail_course_enrollment_status",
    "wagtail_user_enrollments",
]
