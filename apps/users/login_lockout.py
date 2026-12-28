"""
Account lockout: too many failed sign-ins for one account lock it for a while.

The login route is also limited per client address (LOGIN_ATTEMPTS). That
limit does nothing against guesses at one account spread over many
addresses; this one counts failures per account, wherever they come from.

A failure counts against the account the identifier names (by primary key,
so its email and its username share one count) or, when no account has that
identifier, against the identifier itself. Unknown identifiers lock the same
way known ones do, so a lockout does not tell anyone whether an account
exists.

State lives in the default cache, like the rate limits.
"""

import logging
import time
from typing import Any, Optional

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db.models import Case, Q, QuerySet, When

logger = logging.getLogger(__name__)

# Failures within the window that lock the account, and for how long.
LOCKOUT_THRESHOLD = 10
LOCKOUT_WINDOW_SECONDS = 15 * 60
LOCKOUT_DURATION_SECONDS = 60 * 60

_FAILURES_KEY = "login-lockout:failures:{}"
_LOCKED_KEY = "login-lockout:locked:{}"


def account_key(user: Optional[Any], identifier: str) -> str:
    """The key failures are counted under: the account's, else the identifier's."""
    if user is not None:
        return f"user:{user.pk}"
    return f"identifier:{identifier.strip().lower()}"


def find_account(identifier: str) -> Optional[Any]:
    """
    The account an email or username names, or None.

    One account's email can equal another's username: the email match wins,
    so the login backend and the API always mean the same account.
    """
    User = get_user_model()
    return (
        User.objects.filter(Q(email__iexact=identifier) | Q(username__iexact=identifier))
        .annotate(email_match=Case(When(email__iexact=identifier, then=0), default=1))
        .order_by("email_match", "pk")
        .first()
    )


USERNAME_AT_SIGN_MESSAGE = "A username cannot contain @."


def _every_account() -> QuerySet[Any]:
    """
    Every account, soft-deleted ones included. The default manager hides
    them, but a soft-deleted account's row still holds the unique indexes
    and can be restored, so a new account must not clash with it. What it
    holds are placeholders: its old username and email are free again.
    """
    accounts: QuerySet[Any] = get_user_model().objects.all_with_deleted()
    return accounts


def email_is_a_username(email: str) -> bool:
    """True when an account's username equals this email (any case)."""
    return username_in_use(email)


def username_in_use(username: str) -> bool:
    """True when an account, soft-deleted ones included, has this username (any case)."""
    return _every_account().filter(username__iexact=username).exists()


def email_in_use(email: str) -> bool:
    """True when an account has this email (any case)."""
    return _every_account().filter(email__iexact=email).exists()


def identifiers_in_use(username: str, email: str) -> bool:
    """
    True when a new account's username or email would collide with an
    existing account as find_account sees identifiers: case-insensitively,
    and across the two fields.

    Without the cross-field check one account's email could equal another's
    username, and sign-in by that identifier (and its lockout) would mean the
    wrong account. New usernames also may not contain "@"
    (USERNAME_AT_SIGN_MESSAGE), so a later account's email cannot match them.
    """
    taken = Q()
    for identifier in (username, email):
        taken |= Q(username__iexact=identifier) | Q(email__iexact=identifier)
    return _every_account().filter(taken).exists()


def identifier_in_use_by_another(user: Any, identifier: str) -> bool:
    """True when an account other than this one has the identifier, as email or username."""
    return (
        _every_account()
        .exclude(pk=user.pk)
        .filter(Q(username__iexact=identifier) | Q(email__iexact=identifier))
        .exists()
    )


def account_key_for_identifier(identifier: str) -> str:
    """account_key for an identifier, looking the account up as the login backend does."""
    return account_key(find_account(identifier), identifier)


def seconds_locked(key: str) -> int:
    """Seconds left on the lock for this key; 0 when it is not locked."""
    locked_until = cache.get(_LOCKED_KEY.format(key))
    if locked_until is None:
        return 0
    return max(int(locked_until - time.time()), 1)


def record_failure(key: str) -> None:
    """Count a failed sign-in; lock the key when the count reaches the threshold."""
    failures_key = _FAILURES_KEY.format(key)
    # The window starts at the first failure. add() is a no-op when the key
    # exists, and incr() keeps its expiry, so concurrent failures all count.
    cache.add(failures_key, 0, LOCKOUT_WINDOW_SECONDS)
    try:
        failures = cache.incr(failures_key)
    except ValueError:
        # The count expired between add() and incr(): start a new window.
        cache.set(failures_key, 1, LOCKOUT_WINDOW_SECONDS)
        failures = 1

    if failures >= LOCKOUT_THRESHOLD:
        cache.set(
            _LOCKED_KEY.format(key),
            time.time() + LOCKOUT_DURATION_SECONDS,
            LOCKOUT_DURATION_SECONDS,
        )
        cache.delete(failures_key)
        # The identifier of an unknown account is whatever was typed, often
        # an email address: name only accounts that exist.
        logger.warning(
            "Sign-in locked for %s seconds after %s failures: %s",
            LOCKOUT_DURATION_SECONDS,
            failures,
            key if key.startswith("user:") else "an identifier with no account",
        )


def clear_failures(key: str) -> None:
    """Forget the failures counted so far (after a successful sign-in)."""
    cache.delete(_FAILURES_KEY.format(key))


def unlock(key: str) -> None:
    """Lift a lock and its count, for an administrator."""
    cache.delete_many([_LOCKED_KEY.format(key), _FAILURES_KEY.format(key)])
