"""Who may use the AI features.

Owner rule: anything related to AI is subscription only, unless the learner is
in the free trial. The server is the check; pages only word the refusal.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from django.utils import timezone

from apps.users.models import User

TRIAL_DAYS = 3
AI_LOCKED_MESSAGE = "AI help comes with a subscription."


def can_use_ai(user: User, now: datetime | None = None) -> bool:
    """True for staff, for accounts younger than TRIAL_DAYS, and while subscribed."""
    if user.is_staff:
        return True
    now = now or timezone.now()
    if user.date_joined > now - timedelta(days=TRIAL_DAYS):
        return True
    return user.subscribed_until is not None and user.subscribed_until > now
