"""Read-only admin: Stripe is the source of truth, so staff only look."""

from typing import Any

from django.contrib import admin
from django.http import HttpRequest

from .models import Subscription


@admin.register(Subscription)
class SubscriptionAdmin(admin.ModelAdmin):
    list_display = ("user", "status", "current_period_end")
    search_fields = ("user__email", "user__username", "stripe_customer_id")

    def has_add_permission(self, request: HttpRequest) -> bool:
        return False

    def has_change_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return False

    def has_delete_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        return False
