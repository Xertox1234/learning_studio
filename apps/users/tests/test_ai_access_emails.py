"""send_ai_access_emails: one email per learner, before or after the free trial ends."""

from __future__ import annotations

from datetime import timedelta
from io import StringIO
from typing import Any
from unittest import mock

from django.core import mail
from django.core.mail import send_mail as real_send_mail
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone

from apps.users.models import User

ENDS_TOMORROW = "Your free AI help ends tomorrow"
HAS_ENDED = "Your free AI help has ended"


@override_settings(OPENROUTER_API_KEY="key", STRIPE_SECRET_KEY="key")
class SendAIAccessEmailsTests(TestCase):
    def _user(self, joined_days_ago: float, **extra: Any) -> User:
        n = User.objects.count()
        fields: dict[str, Any] = {
            "username": f"learner{n}",
            "email": f"learner{n}@example.com",
            "password": "x",
        }
        fields.update(extra)
        user: User = User.objects.create_user(**fields)
        user.date_joined = timezone.now() - timedelta(days=joined_days_ago)
        user.save(update_fields=["date_joined"])
        return user

    def _run(self, *args: str) -> str:
        out = StringIO()
        call_command("send_ai_access_emails", *args, stdout=out)
        return out.getvalue()

    def test_nothing_is_sent_or_marked_where_ai_or_subscriptions_are_off(self) -> None:
        user = self._user(2.5)
        for off in ("OPENROUTER_API_KEY", "STRIPE_SECRET_KEY"):
            with self.subTest(off), override_settings(**{off: ""}):
                self.assertIn("no emails sent", self._run())
        self.assertEqual(len(mail.outbox), 0)
        user.refresh_from_db()
        self.assertIsNone(user.ai_access_emailed_at)

    def test_ends_tomorrow(self) -> None:
        user = self._user(2.5, first_name="Ada")
        out = self._run()
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].subject, ENDS_TOMORROW)
        self.assertEqual(mail.outbox[0].to, [user.email])
        self.assertTrue(mail.outbox[0].body.startswith("Hi Ada,\n\n"))
        self.assertIn("ends tomorrow", mail.outbox[0].body)
        self.assertEqual(out.strip(), 'Sent 1 "ends tomorrow" and 0 "has ended" emails.')
        user.refresh_from_db()
        self.assertIsNotNone(user.ai_access_emailed_at)

    def test_mid_trial_gets_nothing(self) -> None:
        user = self._user(1)
        self._run()
        self.assertEqual(len(mail.outbox), 0)
        user.refresh_from_db()
        self.assertIsNone(user.ai_access_emailed_at)

    def test_has_ended_and_username_greeting(self) -> None:
        user = self._user(10, first_name="  ")
        out = self._run()
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].subject, HAS_ENDED)
        self.assertTrue(mail.outbox[0].body.startswith(f"Hi {user.username},\n\n"))
        self.assertIn("has ended", mail.outbox[0].body)
        self.assertEqual(out.strip(), 'Sent 0 "ends tomorrow" and 1 "has ended" emails.')

    def test_left_out(self) -> None:
        self._user(10, subscribed_until=timezone.now() + timedelta(days=5))
        self._user(10, subscribed_until=timezone.now() - timedelta(days=7))
        self._user(10, is_staff=True)
        self._user(10, is_active=False)
        self._user(10, email="")
        self._user(10, email_notifications=False)
        already = self._user(10)
        already.ai_access_emailed_at = timezone.now()
        already.save(update_fields=["ai_access_emailed_at"])
        self._run()
        self.assertEqual(len(mail.outbox), 0)

    def test_claim_happens_before_the_send(self) -> None:
        user = self._user(10)
        seen: list[Any] = []

        def peek(*args: Any, **kw: Any) -> int:
            seen.append(User.objects.get(pk=user.pk).ai_access_emailed_at)
            return 1

        with mock.patch(
            "apps.users.management.commands.send_ai_access_emails.send_mail", side_effect=peek
        ):
            self._run()
        self.assertEqual(len(seen), 1)
        self.assertIsNotNone(seen[0])

    def test_already_claimed_by_another_run_is_not_sent(self) -> None:
        user = self._user(10)
        real_filter = User.objects.filter

        def claimed_elsewhere(*args: Any, **kw: Any) -> Any:
            qs = real_filter(*args, **kw)
            if kw.get("pk") == user.pk:
                real_filter(pk=user.pk).update(ai_access_emailed_at=timezone.now())
            return qs

        with mock.patch.object(User.objects, "filter", side_effect=claimed_elsewhere):
            # The candidate query has no pk kwarg; only the claim does.
            self._run()
        self.assertEqual(len(mail.outbox), 0)

    def test_second_run_sends_nothing(self) -> None:
        self._user(2.5)
        self._user(10)
        self._run()
        self.assertEqual(len(mail.outbox), 2)
        self._run()
        self.assertEqual(len(mail.outbox), 2)

    def test_failure_is_logged_and_run_goes_on(self) -> None:
        bad = self._user(10, email="bad@example.com")
        good = self._user(10, email="good@example.com")

        def flaky(
            subject: str, message: str, from_email: Any, recipient_list: list[str], **kw: Any
        ) -> int:
            if recipient_list == ["bad@example.com"]:
                raise OSError("smtp down")
            return real_send_mail(subject, message, from_email, recipient_list, **kw)

        with mock.patch(
            "apps.users.management.commands.send_ai_access_emails.send_mail", side_effect=flaky
        ):
            with self.assertLogs("apps.users.management.commands.send_ai_access_emails", "ERROR"):
                out = self._run()
        self.assertEqual([m.to for m in mail.outbox], [["good@example.com"]])
        self.assertEqual(out.strip(), 'Sent 0 "ends tomorrow" and 1 "has ended" emails.')
        bad.refresh_from_db()
        good.refresh_from_db()
        self.assertIsNone(bad.ai_access_emailed_at)  # claim cleared, so the next run retries
        self.assertIsNotNone(good.ai_access_emailed_at)

    def test_failed_send_is_retried_on_the_next_run(self) -> None:
        user = self._user(10)
        with mock.patch(
            "apps.users.management.commands.send_ai_access_emails.send_mail",
            side_effect=OSError("smtp down"),
        ):
            with self.assertLogs("apps.users.management.commands.send_ai_access_emails", "ERROR"):
                self._run()
        user.refresh_from_db()
        self.assertIsNone(user.ai_access_emailed_at)
        self._run()
        self.assertEqual(len(mail.outbox), 1)
        user.refresh_from_db()
        self.assertIsNotNone(user.ai_access_emailed_at)

    def test_dry_run(self) -> None:
        a = self._user(2.5)
        b = self._user(10)
        out = self._run("--dry-run")
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(out.strip(), 'Would send 1 "ends tomorrow" and 1 "has ended" emails.')
        for u in (a, b):
            u.refresh_from_db()
            self.assertIsNone(u.ai_access_emailed_at)

    def test_bodies_are_exact(self) -> None:
        self._user(2.5, first_name="Ada")
        self._user(10, first_name="Bo")
        self._run()
        bodies = {m.subject: m.body for m in mail.outbox}
        self.assertEqual(
            bodies[ENDS_TOMORROW],
            "Hi Ada,\n\n"
            "Your free AI help on Learning Studio ends tomorrow. After that, the tutor on "
            "paid courses answers with the card's hints instead of AI.\n\n"
            "The free beginner courses always use the hint tutor. AI help comes back with a "
            "subscription.\n"
            "\nSubscribe: http://localhost:3000/subscribe\n",
        )
        self.assertEqual(
            bodies[HAS_ENDED],
            "Hi Bo,\n\n"
            "Your free AI help on Learning Studio has ended. On paid courses, the tutor now "
            "answers with the card's hints instead of AI.\n\n"
            "The free beginner courses always use the hint tutor. AI help comes back with a "
            "subscription.\n"
            "\nSubscribe: http://localhost:3000/subscribe\n",
        )

    def test_bodies_make_no_price_promise(self) -> None:
        self._user(2.5)
        self._user(10)
        self._run()
        for message in mail.outbox:
            lowered = f"{message.subject} {message.body}".lower()
            self.assertNotIn("$", lowered)
            self.assertNotIn("price", lowered)
            self.assertNotIn("no card", lowered)
