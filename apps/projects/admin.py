from typing import Any

from django.contrib import admin

from .models import Project, ProjectChatMessage, ProjectFile


class ProjectFileInline(admin.TabularInline):
    model = ProjectFile
    extra = 0
    readonly_fields = ("content",)


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ("name", "user", "kind", "updated_at")
    inlines = [ProjectFileInline]


@admin.register(ProjectFile)
class ProjectFileAdmin(admin.ModelAdmin):
    list_display = ("name", "project", "updated_at")
    readonly_fields = ("content",)


@admin.register(ProjectChatMessage)
class ProjectChatMessageAdmin(admin.ModelAdmin):
    """Read only: what learners asked the project AI chat and what it answered."""

    list_display = ("project", "user", "status", "model", "cost_usd", "created_at")
    list_filter = ("status", "created_at")
    list_select_related = ("project", "user")
    search_fields = ("user__username", "question", "say")
    date_hierarchy = "created_at"

    def has_add_permission(self, request: Any) -> bool:
        return False

    def has_change_permission(self, request: Any, obj: Any = None) -> bool:
        return False
