"""End a user's Stripe subscription when their account is deleted."""

import logging
from typing import TYPE_CHECKING

import stripe
from django.core.exceptions import ImproperlyConfigured

from . import gateway
from .models import Subscription

if TYPE_CHECKING:
    from apps.users.models import User as UserModel

logger = logging.getLogger(__name__)

# Statuses where Stripe has nothing left to cancel.
DEAD_STATUSES = frozenset({"canceled", "incomplete_expired"})


def cancel_for_deleted_user(user: "UserModel") -> None:
    """Cancel the user's subscription at Stripe now (no refund), then drop our row.

    Stripe keeps its customer and invoice records. A Stripe error propagates, so
    the caller's transaction rolls back and the account is not deleted while
    still billed.
    """
    row = Subscription.objects.filter(user=user).first()
    if row is None:
        return
    sub_id = row.stripe_subscription_id
    if sub_id and row.status not in DEAD_STATUSES:
        if not gateway.is_configured():
            raise ImproperlyConfigured(
                "Cannot delete an account with a live subscription while Stripe is not configured."
            )
        try:
            gateway.cancel_subscription_now(sub_id)
        except stripe.InvalidRequestError:
            # Our status may be stale: Stripe refuses to cancel what has ended.
            if not _ended_at_stripe(sub_id):
                logger.exception(
                    "Could not cancel the Stripe subscription for user %s", user.pk
                )
                raise
        except stripe.StripeError:
            logger.exception(
                "Could not cancel the Stripe subscription for user %s", user.pk
            )
            raise
    row.delete()


def _ended_at_stripe(sub_id: str) -> bool:
    """True when Stripe has nothing left to cancel: the subscription ended or is gone."""
    try:
        stripe_sub = gateway.retrieve_subscription(sub_id)
    except stripe.InvalidRequestError as exc:
        if exc.code == "resource_missing":
            return True
        raise
    return stripe_sub.get("status") in DEAD_STATUSES


def cancel_before_user_delete(sender: object, instance: "UserModel", **kwargs: object) -> None:
    """pre_delete receiver: a user deleted by any route is not left billed.

    An exception aborts the delete.
    """
    cancel_for_deleted_user(instance)
