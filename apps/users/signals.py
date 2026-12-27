"""Signal handlers, connected when the app loads (apps.py)."""

from __future__ import annotations

from typing import Any

from allauth.account.signals import password_reset
from django.dispatch import receiver

from . import login_lockout
from .models import User


@receiver(password_reset)
def unlock_after_password_reset(sender: Any, user: User, **kwargs: Any) -> None:
    """A reset by email proves who they are: do not leave the account locked.

    Forgetting a password is the usual way to be locked out in the first place.
    """
    login_lockout.unlock(login_lockout.account_key(user, ""))
