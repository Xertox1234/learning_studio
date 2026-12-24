"""Stripe subscription state kept locally. Stripe stays the source of truth."""

from django.conf import settings
from django.db import models


class Subscription(models.Model):
    """One row per user: the Stripe customer and, once there is one, its subscription."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="billing"
    )
    stripe_customer_id = models.CharField(max_length=64, unique=True)
    stripe_subscription_id = models.CharField(max_length=64, unique=True, null=True, blank=True)
    status = models.CharField(max_length=32, blank=True)
    price_id = models.CharField(max_length=64, blank=True)
    current_period_end = models.DateTimeField(null=True, blank=True)
    cancel_at_period_end = models.BooleanField(default=False)
    # Set the first time Stripe reports a subscription; blocks a second trial.
    had_subscription = models.BooleanField(default=False)
    # The newest checkout request. An older one still talking to Stripe sees that
    # it is no longer the newest and closes the session it made.
    checkout_attempt = models.CharField(max_length=32, blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"{self.user_id}: {self.status or 'no subscription'}"


class RevokedPeriod(models.Model):
    """A paid period whose payment was refunded or disputed: it gives no access.

    Kept so that a later sync of the same subscription, which Stripe may still
    call active, does not hand the period back.
    """

    stripe_subscription_id = models.CharField(max_length=64)
    period_end = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["stripe_subscription_id", "period_end"],
                name="billing_revoked_period_unique",
            )
        ]

    def __str__(self) -> str:
        return f"{self.stripe_subscription_id} to {self.period_end:%Y-%m-%d}"


class StripeEvent(models.Model):
    """A webhook event already handled, for idempotency."""

    event_id = models.CharField(max_length=255, unique=True)
    received_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return self.event_id
