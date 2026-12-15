"""
Admin configuration for User models.
"""

from typing import Any

from django.contrib import admin, messages
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.db.models import QuerySet
from django.http import HttpRequest

from .models import (
    ADMIN_DELETE_REASON,
    Achievement,
    ProgrammingLanguage,
    User,
    UserAchievement,
    UserFollow,
    UserProfile,
    soft_delete_each,
)


class UserProfileInline(admin.StackedInline):
    """Inline admin for UserProfile."""

    model = UserProfile
    can_delete = False
    verbose_name_plural = "Profile"


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    """Custom User admin."""

    inlines = (UserProfileInline,)
    list_display = [
        "username",
        "email",
        "first_name",
        "last_name",
        "experience_level",
        "is_mentor",
        "date_joined",
    ]
    list_filter = [
        "experience_level",
        "is_mentor",
        "accepts_mentees",
        "email_notifications",
        "date_joined",
    ]
    search_fields = ["username", "email", "first_name", "last_name"]
    readonly_fields = ["ai_access_emailed_at"]

    fieldsets = tuple(BaseUserAdmin.fieldsets or ()) + (
        (
            "Profile Information",
            {"fields": ("bio", "avatar", "location", "website", "github_username", "linkedin_url")},
        ),
        (
            "Learning Preferences",
            {"fields": ("preferred_programming_languages", "experience_level", "learning_goals")},
        ),
        ("Community Settings", {"fields": ("is_mentor", "accepts_mentees", "email_notifications")}),
        ("Subscription", {"fields": ("subscribed_until", "ai_access_emailed_at")}),
    )

    add_fieldsets = BaseUserAdmin.add_fieldsets + (
        ("Additional Information", {"fields": ("email", "experience_level")}),
    )

    # Deleting a user here soft-deletes the account: it is anonymised and
    # closed, and every row that points at it stays. The Wagtail admin's
    # delete does the same (apps/users/wagtail_hooks.py).

    def delete_model(self, request: HttpRequest, obj: User) -> None:
        obj.soft_delete(reason=ADMIN_DELETE_REASON)

    def delete_queryset(self, request: HttpRequest, queryset: QuerySet[User]) -> None:
        users = list(queryset)
        failed = len(users) - soft_delete_each(users, ADMIN_DELETE_REASON)
        if failed:
            self.message_user(
                request,
                f"{failed} of the selected users could not be deleted and are unchanged; "
                "the server log has the reason.",
                level=messages.ERROR,
            )

    def get_deleted_objects(
        self, objs: Any, request: HttpRequest
    ) -> tuple[list[str], dict[str, int], set[str], list[str]]:
        # The confirmation page would otherwise list every related row as
        # about to be deleted, and ask for delete permission on each model,
        # though soft_delete removes none of them.
        users = list(objs)
        return (
            [str(user) for user in users],
            {str(User._meta.verbose_name_plural): len(users)},
            set(),
            [],
        )


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    """Admin for UserProfile."""

    list_display = [
        "user",
        "skill_level",
        "total_courses_completed",
        "total_exercises_solved",
        "current_streak",
    ]
    list_filter = ["skill_level", "profile_visibility"]
    search_fields = ["user__username", "user__email"]
    filter_horizontal = ["programming_languages"]
    readonly_fields = ["followers_count", "following_count", "created_at", "updated_at"]


@admin.register(ProgrammingLanguage)
class ProgrammingLanguageAdmin(admin.ModelAdmin):
    """Admin for ProgrammingLanguage."""

    list_display = ["name", "popularity_rank", "difficulty_level", "created_at"]
    list_filter = ["difficulty_level"]
    search_fields = ["name", "description"]
    prepopulated_fields = {"slug": ("name",)}
    ordering = ["popularity_rank", "name"]


@admin.register(Achievement)
class AchievementAdmin(admin.ModelAdmin):
    """Admin for Achievement."""

    list_display = ["name", "achievement_type", "required_count", "is_hidden"]
    list_filter = ["achievement_type", "is_hidden"]
    search_fields = ["name", "description"]
    prepopulated_fields = {"slug": ("name",)}


@admin.register(UserAchievement)
class UserAchievementAdmin(admin.ModelAdmin):
    """Admin for UserAchievement."""

    list_display = ["user", "achievement", "earned_at"]
    list_filter = ["achievement__achievement_type", "earned_at"]
    search_fields = ["user__username", "achievement__name"]
    date_hierarchy = "earned_at"


@admin.register(UserFollow)
class UserFollowAdmin(admin.ModelAdmin):
    """Admin for UserFollow."""

    list_display = ["follower", "following", "created_at"]
    search_fields = ["follower__username", "following__username"]
    date_hierarchy = "created_at"
