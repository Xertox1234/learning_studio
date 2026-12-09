"""Re-read every stored subscription from Stripe: a safety net for missed webhooks."""

import logging
from typing import Any

import stripe
from django.core.management.base import BaseCommand

from apps.billing import gateway
from apps.billing.models import Subscription
from apps.billing.sync import sync_stripe_subscription

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = "Sync every stored Stripe subscription from Stripe (run once a day)."

    def handle(self, *args: Any, **options: Any) -> None:
        if not gateway.is_configured():
            self.stdout.write("Stripe is not configured.")
            return
        synced = 0
        rows = Subscription.objects.exclude(stripe_subscription_id=None).select_related(
            "user"
        )
        for row in rows:
            assert row.stripe_subscription_id is not None  # nosec B101
            try:
                stripe_sub = gateway.retrieve_subscription(row.stripe_subscription_id)
                sync_stripe_subscription(stripe_sub, row.user)
            except stripe.StripeError:
                logger.exception(
                    "Could not sync the subscription of user %s", row.user_id
                )
                continue
            synced += 1
        self.stdout.write(f"Synced {synced} subscriptions.")
