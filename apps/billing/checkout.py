"""Rules for starting a Checkout Session."""

from datetime import datetime, timedelta
from typing import TYPE_CHECKING

from apps.users.access import TRIAL_DAYS

from .models import Subscription

if TYPE_CHECKING:
    from apps.users.models import User as UserModel

# Stripe rejects a trial_end under 48 hours away; 5 minutes more allow for its clock.
MIN_TRIAL_LEFT = timedelta(hours=48, minutes=5)


def trial_end_for(
    user: "UserModel", sub: Subscription | None, now: datetime
) -> int | None:
    """Unix time the free trial ends, when some of it is left and not yet used up.

    None once the learner has had a subscription, or when under 48 h 5 min remain.
    """
    if sub is not None and sub.had_subscription:
        return None
    end = user.date_joined + timedelta(days=TRIAL_DAYS)
    if end < now + MIN_TRIAL_LEFT:
        return None
    return int(end.timestamp())
