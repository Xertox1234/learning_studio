"""Stripe subscription state kept locally. Stripe stays the source of truth."""

from django.conf import settings
from django.db import models


class Subscription(models.Model):
    """One row per user: the Stripe customer and, once there is one, its subscription."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="billing"
    )
    stripe_customer_id = models.CharField(max_length=64, unique=True)
    stripe_subscription_id = models.CharField(
        max_length=64, unique=True, null=True, blank=True
    )
    status = models.CharField(max_length=32, blank=True)
    price_id = models.CharField(max_length=64, blank=True)
    current_period_end = models.DateTimeField(null=True, blank=True)
    cancel_at_period_end = models.BooleanField(default=False)
    # Set the first time Stripe reports a subscription; blocks a second trial.
    had_subscription = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"{self.user_id}: {self.status or 'no subscription'}"


class StripeEvent(models.Model):
    """A webhook event already handled, for idempotency."""

    event_id = models.CharField(max_length=255, unique=True)
    received_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return self.event_id
