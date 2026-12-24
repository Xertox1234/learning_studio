"""
Admin configuration for User models.
"""

import logging
import re
from typing import Any

from django.contrib import admin, messages
from django.contrib.admin import helpers
from django.contrib.admin.options import InlineModelAdmin
from django.contrib.admin.utils import model_ngettext
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.db.models import QuerySet
from django.http import HttpRequest
from django.template.response import TemplateResponse

from .models import (
    ADMIN_DELETE_REASON,
    Achievement,
    DeletedUser,
    ProgrammingLanguage,
    User,
    UserAchievement,
    UserFollow,
    UserProfile,
    deleted_email_digests,
    soft_delete_each,
)

logger = logging.getLogger(__name__)

# An address inside a search, e.g. 'bob@example.com' or 'Bob <bob@example.com>'.
EMAIL_IN_SEARCH = re.compile(r"[^\s<>\"',;()]+@[^\s<>\"',;()]+")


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

    def get_inlines(
        self, request: HttpRequest, obj: User | None
    ) -> list[type[InlineModelAdmin]] | tuple[type[InlineModelAdmin], ...]:
        # No profile on the add page: saving the new user creates it
        # (ensure_user_profile), and the inline would then insert a second one.
        # The change page, which opens next, has it.
        if obj is None:
            return ()
        return super().get_inlines(request, obj)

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


@admin.register(DeletedUser)
class DeletedUserAdmin(admin.ModelAdmin):
    """Soft-deleted accounts: read-only, with Restore and Erase.

    Staff who can view users see the page; those who can change users may
    restore; only superusers may erase (owner's ruling, 2026-12-15). The
    permissions checked are User's, not the proxy's own, so nobody needs a
    new grant.
    """

    list_display = ["username", "email", "deleted_at", "deletion_reason", "date_joined"]
    list_filter = ["deletion_reason", "deleted_at"]
    search_fields = ["username", "email"]
    search_help_text = (
        "The email address the person had: it is matched against a keyed hash kept "
        "at deletion, so type the whole address. The account no "
        "longer has its old username; the admin history of a delete made by staff "
        "still names it. Accounts deleted before 15 December 2026 have no hash: look "
        "for them by deletion date, or by deleted_user_ and the account's id."
    )
    ordering = ["-deleted_at"]
    fields = [
        "username",
        "email",
        "first_name",
        "last_name",
        "date_joined",
        "last_login",
        "is_active",
        "was_active_before_delete",
        "deleted_at",
        "deletion_reason",
    ]
    actions = ["restore_selected", "erase_selected"]

    def has_module_permission(self, request: HttpRequest) -> bool:
        # As in Django, change implies view.
        return request.user.has_perm("users.view_user") or request.user.has_perm(
            "users.change_user"
        )

    def has_view_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return self.has_module_permission(request)

    def has_add_permission(self, request: HttpRequest) -> bool:
        return False

    def has_change_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return False

    def has_delete_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        # Django's own delete is off: erasing goes through erase_selected.
        return False

    def get_search_results(
        self, request: HttpRequest, queryset: QuerySet[DeletedUser], search_term: str
    ) -> tuple[QuerySet[DeletedUser], bool]:
        # The stored email is anonymised; a whole address also matches the
        # hash of the original one kept at deletion.
        results, may_have_duplicates = super().get_search_results(request, queryset, search_term)
        digests = [
            digest
            for address in EMAIL_IN_SEARCH.findall(search_term)
            for digest in deleted_email_digests(address)
        ]
        if digests:
            results |= queryset.filter(deleted_email_hash__in=digests)
        return results, may_have_duplicates

    def get_actions(self, request: HttpRequest, *args: Any, **kwargs: Any) -> dict[str, Any]:
        actions = super().get_actions(request, *args, **kwargs)
        if not request.user.has_perm("users.change_user"):
            actions.pop("restore_selected", None)
        if not request.user.is_superuser:
            actions.pop("erase_selected", None)
        return actions

    @admin.action(description="Restore the selected accounts")
    def restore_selected(self, request: HttpRequest, queryset: QuerySet[DeletedUser]) -> None:
        if not request.user.has_perm("users.change_user"):
            raise PermissionDenied
        users = list(User.objects.deleted_only().filter(pk__in=queryset.values("pk")))
        # restore() keeps a deactivation made before the delete. All or none,
        # so a failure part-way leaves no account restored without a message.
        restored = 0
        still_inactive = []
        with transaction.atomic():
            for user in users:
                if not user.restore():
                    continue  # another request restored it first
                restored += 1
                if user.is_active:
                    note = "Restored the soft-deleted account."
                else:
                    still_inactive.append(user.username)
                    note = "Restored the soft-deleted account; left inactive, as it was before deletion."
                self.log_change(request, user, note)
        self.message_user(
            request,
            f"Restored {restored} {model_ngettext(self.opts, restored)}. "
            "Their username, email and name were anonymised and cannot come back, and "
            "they cannot log in until they have a real address: set each one's email "
            "(and username) under Users, then they verify it on their next login, or use "
            '"Forgot password" if they signed in with Google or GitHub.',
            messages.SUCCESS,
        )
        if still_inactive:
            self.message_user(
                request,
                f"{len(still_inactive)} of them had been deactivated before they were "
                f"deleted and are still inactive: {', '.join(sorted(still_inactive))}. "
                "They cannot log in until someone ticks Active under Users.",
                messages.WARNING,
            )

    @admin.action(description="Erase the selected accounts permanently")
    def erase_selected(
        self, request: HttpRequest, queryset: QuerySet[DeletedUser]
    ) -> TemplateResponse | None:
        """Show what erasing removes; erase only after the Yes button.

        Works only on accounts that are soft-deleted: the queryset comes from
        DeletedUser's manager, and is narrowed again here.
        """
        if not request.user.is_superuser:
            raise PermissionDenied
        queryset = queryset.filter(is_deleted=True)
        deletable, model_count, perms_needed, protected = self.get_deleted_objects(
            queryset, request
        )
        # Erasing is for superusers only, and is the owner's chosen route for
        # a full erasure, so no admin's refusal of delete blocks it: Django's
        # delete is off on this page itself, and SubscriptionAdmin refuses
        # every delete because its pre_delete receiver handles Stripe. The
        # page still lists every row that goes; PROTECT still blocks.
        perms_needed = set()

        if request.POST.get("post") == "yes" and not protected:
            erased = 0
            for user in User.objects.deleted_only().filter(pk__in=queryset.values("pk")):
                label = str(user)
                try:
                    # A plain User instance, so the billing pre_delete
                    # receiver (sender=User) runs. The history entry is
                    # written first (the pk is gone after the delete) and
                    # rolls back with it on failure.
                    with transaction.atomic():
                        self.log_deletions(
                            request, User.objects.all_with_deleted().filter(pk=user.pk)
                        )
                        user.hard_delete()
                except Exception:
                    logger.exception("Could not erase user %s; the account is unchanged.", user.pk)
                    self.message_user(
                        request,
                        f"{label} could not be erased and is unchanged; "
                        "the server log has the reason.",
                        messages.ERROR,
                    )
                else:
                    erased += 1
            if erased:
                self.message_user(
                    request,
                    f"Erased {erased} {model_ngettext(self.opts, erased)} permanently.",
                    messages.SUCCESS,
                )
            return None

        context = {
            **self.admin_site.each_context(request),
            "title": "Erase accounts permanently",
            "subtitle": None,
            "objects_name": str(model_ngettext(queryset)),
            "deletable_objects": [deletable],
            "delete_confirmation_max_display": self.delete_confirmation_max_display,
            "model_count": dict(model_count).items(),
            "queryset": queryset,
            "perms_lacking": perms_needed,
            "protected": protected,
            "opts": self.opts,
            "action_checkbox_name": helpers.ACTION_CHECKBOX_NAME,
            "media": self.media,
        }
        request.current_app = self.admin_site.name
        return TemplateResponse(request, "admin/users/deleteduser/erase_confirmation.html", context)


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
