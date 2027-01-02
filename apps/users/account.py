"""What a learner can change about their own account: email address, password, deletion.

The rules only. Who is asking, and whether they gave their password, is checked
by the views that call this (apps.api.views.account).
"""

from __future__ import annotations

import logging
from urllib.parse import urlencode

import stripe
from allauth.account.models import EmailAddress
from django.conf import settings
from django.core import signing
from django.core.mail import send_mail
from django.db import IntegrityError, transaction

from apps.billing import gateway
from apps.billing.models import Subscription
from apps.blog.models import WagtailLessonPosition
from apps.learning.models import (
    FirstAnswer,
    LessonScore,
    PracticeAnswer,
    PracticeRound,
    PuzzleHintUse,
    TutorExchange,
)
from apps.projects.models import Project, ProjectChatMessage, ProjectChatUsage

from . import login_lockout
from .models import User

logger = logging.getLogger(__name__)

EMAIL_CHANGE_SALT = "apps.users.email_change"
# As long as a password reset link.
EMAIL_CHANGE_MAX_AGE = settings.PASSWORD_RESET_TIMEOUT

# No name in it: this goes to any address the learner types, and a name is their
# own free text, so it could carry a message to a stranger.
CONFIRM_SUBJECT = "Confirm your new email address"
CONFIRM_BODY = (
    "Hi,\n\n"
    "Someone asked to use this address for their Learning Studio account. To confirm it, "
    "open this link while signed in to the account:\n\n"
    "{link}\n\n"
    "The link works for 24 hours. Until then, the account keeps its old address.\n\n"
    "If you did not ask for this, you can ignore this email.\n"
)

EMAIL_CHANGED_SUBJECT = "Your email address was changed"
EMAIL_CHANGED_BODY = (
    "Hi {name},\n\n"
    "Your Learning Studio account now uses a different email address. This one can no "
    "longer sign in to it.\n\n"
    "If this was not you, please contact us.\n"
)

PASSWORD_CHANGED_SUBJECT = "Your password was changed"  # nosec B105  # an email's subject
PASSWORD_CHANGED_BODY = (  # nosec B105  # an email's text
    "Hi {name},\n\n"
    "The password of your Learning Studio account was just changed, and every other "
    "device was signed out.\n\n"
    "If this was not you, choose a new password here:\n\n"
    "{site}/accounts/password/reset/\n"
)


class EmailTaken(Exception):
    """The address belongs to another account."""


class LinkInvalid(Exception):
    """The link is damaged, too old, already used, or for another account."""


def _name(user: User) -> str:
    return user.first_name.strip() or user.username


def _notify(user: User, to: str, subject: str, body: str) -> None:
    """Tell the owner about a change. A mail fault is logged and does not stop it."""
    try:
        send_mail(
            subject,
            body.format(name=_name(user), site=settings.FRONTEND_BASE_URL),
            settings.DEFAULT_FROM_EMAIL,
            [to],
        )
    except Exception:
        logger.exception("Could not send %r to user %s", subject, user.pk)


def email_confirmed(user: User) -> bool:
    """Whether the account's address is confirmed.

    An account with no EmailAddress rows counts as confirmed, as it does for the
    free trial (apps.users.access.email_verified_for_trial).
    """
    addresses = EmailAddress.objects.filter(user=user)
    return (
        addresses.filter(email__iexact=user.email, verified=True).exists() or not addresses.exists()
    )


def unconfirmed_address(user: User) -> EmailAddress | None:
    """The row of the account's address when it still has to be confirmed."""
    if email_confirmed(user):
        return None
    address = EmailAddress.objects.filter(user=user, email__iexact=user.email).first()
    if address is None:
        # Staff changed the account's address in the admin, which adds no row.
        address = EmailAddress.objects.create(user=user, email=user.email)
    return address


def _email_is_taken(user: User, email: str) -> bool:
    return (
        login_lockout.identifier_in_use_by_another(user, email)
        or EmailAddress.objects.filter(email__iexact=email, verified=True)
        .exclude(user=user)
        .exists()
    )


def request_email_change(user: User, email: str) -> None:
    """Send a link to the new address. The account keeps its old one until it is used.

    Nothing is stored before that: an unconfirmed address on the account could
    ask for a password reset, and a mistyped one belongs to somebody else.
    """
    if _email_is_taken(user, email):
        raise EmailTaken
    token = signing.dumps(
        {"user": user.pk, "from": user.email, "to": email}, salt=EMAIL_CHANGE_SALT
    )
    link = f"{settings.FRONTEND_BASE_URL}/account/confirm-email?{urlencode({'token': token})}"
    send_mail(
        CONFIRM_SUBJECT,
        CONFIRM_BODY.format(link=link),
        settings.DEFAULT_FROM_EMAIL,
        [email],
    )


def confirm_email_change(user: User, token: str) -> str:
    """Give the account the address its link was sent to; returns that address.

    ``user`` is whoever is signed in. The link alone changes nothing, so a
    stranger who receives one for a mistyped address cannot take the account.
    """
    try:
        change = signing.loads(token, salt=EMAIL_CHANGE_SALT, max_age=EMAIL_CHANGE_MAX_AGE)
    except signing.BadSignature as error:
        raise LinkInvalid from error
    old, new = change["from"], change["to"]
    try:
        with transaction.atomic():
            account = User.objects.select_for_update().filter(pk=user.pk).first()
            # Another address since: this link was used, or a later one was.
            if account is None or change["user"] != account.pk or account.email != old:
                raise LinkInvalid
            if _email_is_taken(account, new):
                raise EmailTaken
            account.email = new
            account.save(update_fields=["email", "updated_at"])
            # allauth's copy: one address for each account, and this one is confirmed.
            EmailAddress.objects.filter(user=account).delete()
            EmailAddress.objects.create(user=account, email=new, primary=True, verified=True)
    except IntegrityError as error:
        # Taken by another request after the check above.
        raise EmailTaken from error
    _notify(account, old, EMAIL_CHANGED_SUBJECT, EMAIL_CHANGED_BODY)
    _update_stripe_email(account)
    return str(new)


def _update_stripe_email(user: User) -> None:
    """Send receipts to the new address. A Stripe fault leaves the change standing."""
    row = Subscription.objects.filter(user=user).first()
    if row is None or not gateway.is_configured():
        return
    try:
        gateway.update_customer_email(row.stripe_customer_id, user.email)
    except stripe.StripeError as error:
        # The class only: Stripe's text can carry request details.
        logger.error(
            "Could not update the Stripe email of user %s: %s", user.pk, type(error).__name__
        )


def change_password(user: User, password: str) -> None:
    """Set a password that has passed the validators. Ends every earlier sign-in."""
    # Before the save, which revokes this browser's cookies: until the caller has
    # sent new ones, another tab's request would be signed out, and mail is slow.
    _notify(user, user.email, PASSWORD_CHANGED_SUBJECT, PASSWORD_CHANGED_BODY)
    user.set_password(password)
    user.save(update_fields=["password", "updated_at"])


def _delete_private_rows(user: User) -> None:
    for private in (
        ProjectChatMessage,
        ProjectChatUsage,
        Project,
        TutorExchange,
        PuzzleHintUse,
        FirstAnswer,
        PracticeAnswer,
        PracticeRound,
        LessonScore,
        WagtailLessonPosition,
    ):
        private.objects.filter(user=user).delete()


def delete_own_account(user: User) -> None:
    """Delete the account at its owner's request, with what only they could see.

    ``soft_delete`` clears the personal details and leaves forum posts under a
    placeholder name. The learner's projects, chats, answers and scores have no other
    reader, and the privacy policy keeps them only as long as the account
    (owner's ruling for answers, 2026-12-27). Lesson completions stay, without
    a name, as the count of who finished what.

    A Stripe error propagates, and then nothing at all is deleted.
    """
    with transaction.atomic():
        User.objects.select_for_update().filter(pk=user.pk).first()
        _delete_private_rows(user)
        # Last, because it cancels a subscription at Stripe, which no rollback undoes.
        user.soft_delete(reason="user_request")
    # Again, for what another tab saved while Stripe was answering.
    _delete_private_rows(user)
