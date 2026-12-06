"""
ViewSet modules for REST API.
"""

from .community import (
    CodeReviewViewSet,
    DiscussionReplyViewSet,
    DiscussionViewSet,
    LearningBuddyViewSet,
    LearningSessionViewSet,
    NotificationViewSet,
    PeerReviewViewSet,
    StudyGroupPostViewSet,
    StudyGroupViewSet,
)
from .exercises import (
    ExerciseHintViewSet,
    ExerciseTypeViewSet,
    ExerciseViewSet,
    ProgrammingLanguageViewSet,
    StudentProgressViewSet,
    SubmissionViewSet,
    TestCaseViewSet,
)
from .learning import (
    CategoryViewSet,
    CourseEnrollmentViewSet,
    CourseReviewViewSet,
    CourseViewSet,
    LearningPathViewSet,
    LessonViewSet,
    UserProgressViewSet,
)
from .user import UserProfileViewSet, UserViewSet

__all__ = [
    # User ViewSets
    "UserViewSet",
    "UserProfileViewSet",
    # Learning ViewSets
    "CategoryViewSet",
    "CourseViewSet",
    "LessonViewSet",
    "CourseEnrollmentViewSet",
    "UserProgressViewSet",
    "LearningPathViewSet",
    "CourseReviewViewSet",
    # Exercise ViewSets
    "ProgrammingLanguageViewSet",
    "ExerciseTypeViewSet",
    "ExerciseViewSet",
    "SubmissionViewSet",
    "TestCaseViewSet",
    "StudentProgressViewSet",
    "ExerciseHintViewSet",
    # Community ViewSets
    "DiscussionViewSet",
    "DiscussionReplyViewSet",
    "StudyGroupViewSet",
    "StudyGroupPostViewSet",
    "PeerReviewViewSet",
    "CodeReviewViewSet",
    "LearningBuddyViewSet",
    "LearningSessionViewSet",
    "NotificationViewSet",
]
