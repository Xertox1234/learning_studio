"""Re-read stored subscriptions from Stripe: a safety net for missed webhooks.

Each user's current subscription, and the earlier ones whose paid time is still running.
"""

import logging
from typing import Any

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.billing import gateway
from apps.billing.models import Subscription, SubscriptionAccess
from apps.billing.sync import (
    StaleReadError,
    access_state,
    sync_replaced_subscription,
    sync_stripe_subscription,
)

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = "Sync every stored Stripe subscription from Stripe (run once a day)."

    def handle(self, *args: Any, **options: Any) -> None:
        if not gateway.is_configured():
            self.stdout.write("Stripe is not configured.")
            return
        synced = 0
        current = Subscription.objects.exclude(stripe_subscription_id=None)
        replaced = SubscriptionAccess.objects.filter(access_until__gt=timezone.now()).exclude(
            stripe_subscription_id__in=current.values("stripe_subscription_id")
        )
        rows: list[Subscription | SubscriptionAccess] = [
            *current.select_related("user"),
            *replaced.select_related("user"),
        ]
        for row in rows:
            sub_id = row.stripe_subscription_id
            assert sub_id is not None  # nosec B101
            try:
                seen = access_state(sub_id)
                stripe_sub = gateway.retrieve_subscription(sub_id)
                if isinstance(row, Subscription):
                    sync_stripe_subscription(stripe_sub, row.user, seen)
                else:
                    sync_replaced_subscription(stripe_sub, row.user, seen)
            except StaleReadError:
                # A webhook has just written what Stripe says now.
                continue
            except Exception:
                logger.exception("Could not sync the subscription of user %s", row.user_id)
                continue
            synced += 1
        self.stdout.write(f"Synced {synced} subscriptions.")
