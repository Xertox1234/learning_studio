"""send_ai_access_emails: one email per learner, before or after the free trial ends."""

from __future__ import annotations

from datetime import timedelta
from io import StringIO
from typing import Any
from unittest import mock

from django.core import mail
from django.core.mail import send_mail as real_send_mail
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from apps.users.models import User

ENDS_TOMORROW = "Your free AI help ends tomorrow"
HAS_ENDED = "Your free AI help has ended"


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
        already = self._user(10)
        already.ai_access_emailed_at = timezone.now()
        already.save(update_fields=["ai_access_emailed_at"])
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
        self.assertIsNone(bad.ai_access_emailed_at)
        self.assertIsNotNone(good.ai_access_emailed_at)

    def test_dry_run(self) -> None:
        a = self._user(2.5)
        b = self._user(10)
        out = self._run("--dry-run")
        self.assertEqual(len(mail.outbox), 0)
        self.assertIn("1", out)
        for u in (a, b):
            u.refresh_from_db()
            self.assertIsNone(u.ai_access_emailed_at)

    def test_bodies_make_no_price_promise(self) -> None:
        self._user(2.5)
        self._user(10)
        self._run()
        for message in mail.outbox:
            lowered = f"{message.subject} {message.body}".lower()
            self.assertNotIn("$", lowered)
            self.assertNotIn("price", lowered)
            self.assertNotIn("no card", lowered)
