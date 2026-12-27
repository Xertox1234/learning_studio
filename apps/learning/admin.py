"""
Django admin for the learning app's live models, all read only.
"""

from typing import Any

from django.contrib import admin

from .models import (
    FirstAnswer,
    LessonScore,
    PracticeAnswer,
    PracticeQuestion,
    PuzzleHintUse,
    TutorExchange,
)


@admin.register(PuzzleHintUse)
class PuzzleHintUseAdmin(admin.ModelAdmin):
    """Read-only list of the hints learners asked for."""

    list_display = ["user", "page", "puzzle_key", "level", "created_at"]
    list_filter = ["level"]
    search_fields = ["user__username", "puzzle_key"]
    list_select_related = ["user", "page"]
    readonly_fields = ["user", "page", "puzzle_key", "level", "created_at"]

    def has_add_permission(self, request: Any) -> bool:
        return False

    def has_change_permission(self, request: Any, obj: Any = None) -> bool:
        return False


@admin.register(TutorExchange)
class TutorExchangeAdmin(admin.ModelAdmin):
    """Read only: what learners asked the tutor and what it said."""

    list_display = (
        "user",
        "page",
        "card_key",
        "status",
        "emotion",
        "flagged",
        "cost_usd",
        "created_at",
    )
    list_filter = ("status", "scripted", "flagged", "created_at")
    list_select_related = ("user", "page")
    search_fields = ("user__username", "question", "reply")
    date_hierarchy = "created_at"

    def has_add_permission(self, request: Any) -> bool:
        return False

    def has_change_permission(self, request: Any, obj: Any = None) -> bool:
        return False


@admin.register(LessonScore)
class LessonScoreAdmin(admin.ModelAdmin):
    """Read only: the points learners earned on lessons."""

    list_display = ("user", "page", "points", "max_points", "created_at")
    list_select_related = ("user", "page")
    search_fields = ("user__username",)

    def has_add_permission(self, request: Any) -> bool:
        return False

    def has_change_permission(self, request: Any, obj: Any = None) -> bool:
        return False


@admin.register(FirstAnswer)
class FirstAnswerAdmin(admin.ModelAdmin):
    """Read only: how learners' first tries at lesson questions went."""

    list_display = ("user", "page", "skill", "correct", "helped", "created_at")
    list_filter = ("correct", "helped")
    list_select_related = ("user", "page")
    search_fields = ("user__username", "skill")

    def has_add_permission(self, request: Any) -> bool:
        return False

    def has_change_permission(self, request: Any, obj: Any = None) -> bool:
        return False


@admin.register(PracticeQuestion)
class PracticeQuestionAdmin(admin.ModelAdmin):
    """Read only: the course files are where a question is changed."""

    list_display = ("__str__", "course", "skill", "card_type", "retired")
    list_filter = ("retired", "card_type", "course")
    list_select_related = ("course",)
    search_fields = ("skill",)

    def has_add_permission(self, request: Any) -> bool:
        return False

    def has_change_permission(self, request: Any, obj: Any = None) -> bool:
        return False


@admin.register(PracticeAnswer)
class PracticeAnswerAdmin(admin.ModelAdmin):
    """Read only: how learners' practice went."""

    list_display = ("user", "question", "skill", "correct", "helped", "created_at")
    list_filter = ("correct", "helped")
    list_select_related = ("user", "question")
    search_fields = ("user__username", "skill")

    def has_add_permission(self, request: Any) -> bool:
        return False

    def has_change_permission(self, request: Any, obj: Any = None) -> bool:
        return False
