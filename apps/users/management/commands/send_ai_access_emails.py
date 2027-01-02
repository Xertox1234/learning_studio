"""Email each learner once about the end of their free AI trial."""

from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any

from django.conf import settings
from django.core.mail import send_mail
from django.core.management.base import BaseCommand, CommandParser
from django.utils import timezone

from apps.api.services.tutor import is_set_up as ai_is_on
from apps.billing.gateway import is_configured as subscriptions_are_open
from apps.users.access import TRIAL_DAYS
from apps.users.models import User

logger = logging.getLogger(__name__)

ENDS_TOMORROW_SUBJECT = "Your free AI help ends tomorrow"
HAS_ENDED_SUBJECT = "Your free AI help has ended"

ENDS_TOMORROW_BODY = (
    "Hi {name},\n\n"
    "Your free AI help on Learning Studio ends tomorrow. After that, the tutor on "
    "paid courses answers with the card's hints instead of AI.\n\n"
    "The free beginner courses always use the hint tutor. AI help comes back with a "
    "subscription.\n"
    "\nSubscribe: {site}/subscribe\n"
)

HAS_ENDED_BODY = (
    "Hi {name},\n\n"
    "Your free AI help on Learning Studio has ended. On paid courses, the tutor now "
    "answers with the card's hints instead of AI.\n\n"
    "The free beginner courses always use the hint tutor. AI help comes back with a "
    "subscription.\n"
    "\nSubscribe: {site}/subscribe\n"
)


class Command(BaseCommand):
    help = "Email learners whose free AI trial ends within a day or has ended (once each)."

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Print how many emails would go out and send nothing.",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        # Without AI nothing is ending, and without Stripe the link leads to a closed page.
        if not (ai_is_on() and subscriptions_are_open()):
            self.stdout.write("AI help or subscriptions are off on this site: no emails sent.")
            return
        now = timezone.now()
        trial = timedelta(days=TRIAL_DAYS)
        candidates = (
            User.objects.filter(
                is_active=True,
                is_staff=False,
                email_notifications=True,
                ai_access_emailed_at__isnull=True,
                subscribed_until__isnull=True,
                date_joined__lte=now - trial + timedelta(days=1),
            )
            .exclude(email="")
            .order_by("pk")
        )

        pending: list[tuple[User, bool]] = []
        for user in candidates:
            if not user.email.strip():
                continue
            pending.append((user, user.date_joined + trial <= now))

        if options["dry_run"]:
            ended = sum(1 for _, has_ended in pending if has_ended)
            self.stdout.write(
                f'Would send {len(pending) - ended} "ends tomorrow" and {ended} "has ended" emails.'
            )
            return

        tomorrow_sent = 0
        ended_sent = 0
        for user, has_ended in pending:
            name = user.first_name.strip() or user.username
            subject = HAS_ENDED_SUBJECT if has_ended else ENDS_TOMORROW_SUBJECT
            body = (HAS_ENDED_BODY if has_ended else ENDS_TOMORROW_BODY).format(
                name=name, site=settings.FRONTEND_BASE_URL
            )
            # Claim first, so two overlapping runs cannot email the same learner twice.
            claimed = User.objects.filter(pk=user.pk, ai_access_emailed_at__isnull=True).update(
                ai_access_emailed_at=timezone.now()
            )
            if claimed != 1:
                continue
            try:
                send_mail(
                    subject,
                    body,
                    settings.DEFAULT_FROM_EMAIL,
                    [user.email],
                )
            except Exception:
                logger.exception("Could not send the AI access email to user %s", user.pk)
                # Release the claim so the next run retries.
                User.objects.filter(pk=user.pk).update(ai_access_emailed_at=None)
                continue
            if has_ended:
                ended_sent += 1
            else:
                tomorrow_sent += 1

        self.stdout.write(
            f'Sent {tomorrow_sent} "ends tomorrow" and {ended_sent} "has ended" emails.'
        )
