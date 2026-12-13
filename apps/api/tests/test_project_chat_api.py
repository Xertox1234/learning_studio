"""The project chat endpoint: who may ask, the limits, and what is stored."""

from __future__ import annotations

import json
import threading
import time
from datetime import date, timedelta
from decimal import Decimal
from types import SimpleNamespace
from typing import Any
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, TransactionTestCase, override_settings
from django.utils import timezone
from openai import OpenAIError
from rest_framework.test import APIClient

from apps.api.services import project_chat
from apps.api.views import project_chat as project_chat_view
from apps.learning.tests.concurrency_utils import db_thread
from apps.projects.models import Project, ProjectChatMessage, ProjectChatUsage, ProjectFile

User = get_user_model()

MODEL = "anthropic/claude-haiku-5.5"
NO_ACCESS = "AI help is part of a subscription."
NOT_SET_UP = "AI help is not set up on this site yet."
BAD_MESSAGE = "Write a message of up to 2,000 characters."
SLOW_DOWN = "Slow down a little, then try again."
DAILY = "You have used all of today's AI messages. They come back tomorrow."
WAITING = "Wait for the answer to your last message."
BUSY = "AI help is busy right now. Try again in a moment."
COULD_NOT = "The AI could not answer that. Try again in a moment."

PENDING = ProjectChatMessage.Status.PENDING
ANSWERED = ProjectChatMessage.Status.ANSWERED
FAILED = ProjectChatMessage.Status.FAILED


def chat_url(project_id: int) -> str:
    return f"/api/v1/projects/{project_id}/chat/"


def model_reply(say: str = "I made the button blue.", files: Any = None) -> SimpleNamespace:
    """What the OpenRouter client returns, cut down to what the code reads."""
    content = json.dumps({"say": say, "files": files if files is not None else []})
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=content), finish_reason="stop")],
        model=MODEL,
        usage=SimpleNamespace(cost=0.0042),
    )


def make_user(name: str, **extra: Any) -> Any:
    return User.objects.create_user(
        username=name, email=f"{name}@example.com", password="pw12345!x", **extra
    )


def make_project(user: Any, name: str = "Mine", content: str = "<p>hi</p>") -> Project:
    project = Project.objects.create(user=user, name=name)
    ProjectFile.objects.create(project=project, name="index.html", content=content)
    return project


def add_row(
    project: Project, status: str = ANSWERED, ago: timedelta | None = None, **extra: Any
) -> ProjectChatMessage:
    row = ProjectChatMessage.objects.create(
        user=project.user,
        project=project,
        question=extra.pop("question", "q"),
        status=status,
        **extra,
    )
    if ago is not None:
        ProjectChatMessage.objects.filter(pk=row.pk).update(created_at=timezone.now() - ago)
        row.refresh_from_db()
    count_message(project.user, row.created_at.date())
    return row


def count_message(user: Any, day: date) -> None:
    """Count one sent message on the learner's day, as the view does."""
    usage, _ = ProjectChatUsage.objects.get_or_create(user=user, day=day)
    usage.count += 1
    usage.save(update_fields=["count"])


def make_lapsed(user: Any) -> None:
    user.date_joined = timezone.now() - timedelta(days=10)
    user.subscribed_until = None
    user.save(update_fields=["date_joined", "subscribed_until"])


@override_settings(
    OPENROUTER_API_KEY="test-key",
    PROJECT_CHAT_MODELS=[MODEL],
    PROJECT_CHAT_DAILY_LIMIT=30,
    PROJECT_CHAT_TIMEOUT=60,
    PROJECT_CHAT_MAX_CONCURRENT=3,
)
class ChatTestCase(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.learner = make_user("learner")  # in the trial
        self.other = make_user("other")
        self.project = make_project(self.learner, content="<p>mine</p>")
        self.foreign = make_project(self.other, name="Theirs", content="<p>SECRET-OTHER</p>")
        self.client = APIClient()
        self.client.force_authenticate(self.learner)
        complete = patch.object(project_chat, "complete", return_value=model_reply())
        self.complete: MagicMock = complete.start()
        self.addCleanup(complete.stop)

    def ask(self, message: Any = "Make it blue", project: Project | None = None) -> Any:
        project = project or self.project
        return self.client.post(chat_url(project.pk), {"message": message}, format="json")

    def assert_error(self, response: Any, status: int, sentence: str) -> None:
        self.assertEqual(response.status_code, status, response.content)
        self.assertEqual(response.json()["error"], sentence)


class OrderOfChecksTests(ChatTestCase):
    def test_visitor_gets_401(self) -> None:
        response = APIClient().post(chat_url(self.project.pk), {"message": "hi"}, format="json")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(APIClient().get(chat_url(self.project.pk)).status_code, 401)
        self.complete.assert_not_called()

    def test_foreign_project_is_404(self) -> None:
        self.assertEqual(self.ask(project=self.foreign).status_code, 404)
        self.complete.assert_not_called()

    def test_missing_project_is_404(self) -> None:
        response = self.client.post(chat_url(999999), {"message": "hi"}, format="json")
        self.assertEqual(response.status_code, 404)

    def test_lapsed_learner_on_foreign_project_gets_404(self) -> None:
        make_lapsed(self.learner)
        self.assertEqual(self.ask(project=self.foreign).status_code, 404)

    def test_lapsed_learner_gets_403(self) -> None:
        make_lapsed(self.learner)
        self.assert_error(self.ask(), 403, NO_ACCESS)
        self.complete.assert_not_called()
        self.assertFalse(ProjectChatMessage.objects.exists())

    @override_settings(OPENROUTER_API_KEY="")
    def test_lapsed_without_key_gets_403(self) -> None:
        make_lapsed(self.learner)
        self.assert_error(self.ask(), 403, NO_ACCESS)

    @override_settings(OPENROUTER_API_KEY="")
    def test_no_key_gets_503(self) -> None:
        self.assert_error(self.ask(), 503, NOT_SET_UP)
        self.complete.assert_not_called()

    @override_settings(PROJECT_CHAT_MODELS=[])
    def test_no_model_gets_503(self) -> None:
        self.assert_error(self.ask(), 503, NOT_SET_UP)

    @override_settings(OPENROUTER_API_KEY="")
    def test_no_key_with_empty_message_gets_503(self) -> None:
        self.assert_error(self.ask(""), 503, NOT_SET_UP)

    def test_bad_messages_get_400(self) -> None:
        for message in ["", "   ", "a" * 2001, "a\x00b", 42, None, ["hi"]]:
            with self.subTest(message=message):
                self.assert_error(self.ask(message), 400, BAD_MESSAGE)
        response = self.client.post(chat_url(self.project.pk), ["hi"], format="json")
        self.assert_error(response, 400, BAD_MESSAGE)
        self.complete.assert_not_called()
        self.assertFalse(ProjectChatMessage.objects.exists())

    def test_message_of_2000_characters_is_accepted(self) -> None:
        self.assertEqual(self.ask("a" * 2000).status_code, 200)

    def rate_limit(self) -> None:
        for _ in range(6):
            self.assertEqual(self.ask().status_code, 200)

    def test_seventh_message_in_a_minute_gets_429(self) -> None:
        self.rate_limit()
        self.complete.reset_mock()
        self.assert_error(self.ask(), 429, SLOW_DOWN)
        self.complete.assert_not_called()
        self.assertEqual(ProjectChatMessage.objects.count(), 6)

    def test_rate_limit_is_checked_after_400(self) -> None:
        self.rate_limit()
        self.assert_error(self.ask(""), 400, BAD_MESSAGE)
        self.assert_error(self.ask(), 429, SLOW_DOWN)

    def test_rate_limit_is_checked_after_403(self) -> None:
        self.rate_limit()
        make_lapsed(self.learner)
        self.assert_error(self.ask(), 403, NO_ACCESS)

    def test_get_is_not_throttled_by_the_chat_scope(self) -> None:
        self.rate_limit()
        for _ in range(3):
            self.assertEqual(self.client.get(chat_url(self.project.pk)).status_code, 200)

    @override_settings(PROJECT_CHAT_DAILY_LIMIT=2)
    def test_daily_limit_gets_429_with_remaining_0(self) -> None:
        add_row(self.project)
        add_row(self.project, FAILED)
        response = self.ask()
        self.assert_error(response, 429, DAILY)
        self.assertEqual(response.json()["remaining"], 0)
        self.complete.assert_not_called()
        self.assertEqual(ProjectChatMessage.objects.count(), 2)

    @override_settings(PROJECT_CHAT_DAILY_LIMIT=2)
    def test_daily_limit_comes_before_409(self) -> None:
        add_row(self.project)
        add_row(self.project, PENDING)
        self.assert_error(self.ask(), 429, DAILY)

    def test_pending_message_gets_409(self) -> None:
        add_row(self.project, PENDING)
        self.assert_error(self.ask(), 409, WAITING)
        self.complete.assert_not_called()
        self.assertEqual(ProjectChatMessage.objects.count(), 1)
        self.assertEqual(ProjectChatUsage.objects.get().count, 1)

    def test_pending_message_in_another_project_gets_409(self) -> None:
        second = make_project(self.learner, name="Second")
        add_row(second, PENDING)
        self.assert_error(self.ask(), 409, WAITING)

    def busy_site(self) -> None:
        for number in range(3):
            add_row(make_project(make_user(f"busy{number}")), PENDING)

    def test_busy_site_gets_503_and_does_not_count(self) -> None:
        self.busy_site()
        before = self.client.get(chat_url(self.project.pk)).json()["remaining"]
        self.assert_error(self.ask(), 503, BUSY)
        self.complete.assert_not_called()
        self.assertFalse(ProjectChatMessage.objects.filter(user=self.learner).exists())
        self.assertEqual(self.client.get(chat_url(self.project.pk)).json()["remaining"], before)

    def test_409_comes_before_busy(self) -> None:
        self.busy_site()
        add_row(self.project, PENDING)
        self.assert_error(self.ask(), 409, WAITING)

    def test_stale_pending_neither_blocks_nor_holds_a_slot(self) -> None:
        stale = timedelta(seconds=71)
        add_row(self.project, PENDING, ago=stale)
        for number in range(3):
            add_row(make_project(make_user(f"crashed{number}")), PENDING, ago=stale)
        self.assertEqual(self.ask().status_code, 200)

    def test_two_pending_of_others_leave_a_slot(self) -> None:
        for number in range(2):
            add_row(make_project(make_user(f"busy{number}")), PENDING)
        self.assertEqual(self.ask().status_code, 200)


class AccessTests(ChatTestCase):
    def test_trial_learner_may_ask(self) -> None:
        self.assertEqual(self.ask().status_code, 200)

    def test_subscribed_learner_may_ask(self) -> None:
        make_lapsed(self.learner)
        self.learner.subscribed_until = timezone.now() + timedelta(days=30)
        self.learner.save(update_fields=["subscribed_until"])
        self.assertEqual(self.ask().status_code, 200)

    def test_staff_may_ask_on_own_project_only(self) -> None:
        staff = make_user("staff", is_staff=True, is_superuser=True)
        make_lapsed(staff)
        client = APIClient()
        client.force_authenticate(staff)
        own = make_project(staff, name="Staff project")
        response = client.post(chat_url(own.pk), {"message": "hi"}, format="json")
        self.assertEqual(response.status_code, 200)
        response = client.post(chat_url(self.project.pk), {"message": "hi"}, format="json")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(client.get(chat_url(self.project.pk)).status_code, 404)


class AnswerTests(ChatTestCase):
    def test_success_stores_the_reply(self) -> None:
        files = [{"name": "style.css", "content": "button { color: blue; }"}]
        self.complete.return_value = model_reply("Blue now.", files)
        response = self.ask("Make the button blue")
        self.assertEqual(response.status_code, 200)
        row = ProjectChatMessage.objects.get()
        self.assertEqual(
            response.json(), {"id": row.pk, "say": "Blue now.", "files": files, "remaining": 29}
        )
        self.assertEqual(row.user, self.learner)
        self.assertEqual(row.project, self.project)
        self.assertEqual(row.question, "Make the button blue")
        self.assertEqual(row.status, ANSWERED)
        self.assertEqual(row.say, "Blue now.")
        self.assertEqual(row.files, files)
        self.assertEqual(row.model, MODEL)
        self.assertEqual(row.cost_usd, Decimal("0.004200"))

    def test_remaining_counts_messages_in_every_project(self) -> None:
        second = make_project(self.learner, name="Second")
        add_row(second)
        self.assertEqual(self.ask().json()["remaining"], 28)
        self.assertEqual(self.client.get(chat_url(self.project.pk)).json()["remaining"], 28)

    @override_settings(PROJECT_CHAT_DAILY_LIMIT=1)
    def test_yesterdays_messages_do_not_count(self) -> None:
        midnight = timezone.now().replace(hour=0, minute=0, second=0, microsecond=0)
        add_row(self.project, ago=timezone.now() - midnight + timedelta(minutes=1))
        response = self.ask()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["remaining"], 0)

    @override_settings(PROJECT_CHAT_DAILY_LIMIT=1)
    def test_messages_sent_in_a_project_deleted_today_still_count(self) -> None:
        self.assertEqual(self.ask().status_code, 200)
        deleted = self.client.delete(f"/api/v1/projects/{self.project.pk}/")
        self.assertEqual(deleted.status_code, 204)
        self.assertFalse(ProjectChatMessage.objects.exists())
        second = make_project(self.learner, name="Second")
        response = self.ask(project=second)
        self.assert_error(response, 429, DAILY)
        self.assertEqual(response.json()["remaining"], 0)
        self.assertEqual(self.complete.call_count, 1)
        listing = self.client.get(chat_url(second.pk)).json()
        self.assertEqual(listing["messages"], [])
        self.assertEqual(listing["remaining"], 0)

    def test_a_refused_message_is_not_counted(self) -> None:
        add_row(self.project, PENDING)
        self.assert_error(self.ask(), 409, WAITING)
        self.assertEqual(ProjectChatUsage.objects.get().count, 1)

    def test_unusable_reply_is_stored_failed_and_counts(self) -> None:
        reply = model_reply()
        reply.choices[0].finish_reason = "length"
        self.complete.return_value = reply
        with self.assertLogs(project_chat.logger, "WARNING"):
            response = self.ask()
        self.assert_error(response, 503, COULD_NOT)
        self.assertEqual(response.json()["remaining"], 29)
        row = ProjectChatMessage.objects.get()
        self.assertEqual(row.status, FAILED)
        self.assertEqual(row.model, MODEL)
        self.assertEqual(row.cost_usd, Decimal("0.004200"))
        self.assertEqual(self.client.get(chat_url(self.project.pk)).json()["remaining"], 29)

    def test_unreachable_model_is_stored_failed(self) -> None:
        self.complete.side_effect = OpenAIError("down")
        with self.assertLogs(project_chat.logger, "WARNING"):
            response = self.ask()
        self.assert_error(response, 503, COULD_NOT)
        self.assertEqual(ProjectChatMessage.objects.get().status, FAILED)

    def test_a_bug_marks_the_row_failed_and_raises(self) -> None:
        self.complete.side_effect = RuntimeError("bug")
        with self.assertRaises(RuntimeError):
            self.ask()
        self.assertEqual(ProjectChatMessage.objects.get().status, FAILED)

    def test_a_reply_the_database_refuses_marks_the_row_failed_and_raises(self) -> None:
        refused = project_chat.ChatReply(
            say="bad\x00text", files=[], model=MODEL, cost_usd=Decimal("0.001")
        )
        with patch.object(project_chat, "answer", return_value=refused):
            # psycopg refuses NUL in text before it reaches PostgreSQL.
            with self.assertRaises(ValueError):
                self.ask()
        row = ProjectChatMessage.objects.get()
        self.assertEqual(row.status, FAILED)
        self.assertEqual(row.say, "")

    def test_a_project_deleted_while_the_model_thinks_leaves_no_row(self) -> None:
        files = [{"name": "style.css", "content": "button { color: blue; }"}]

        def delete_then_reply(*args: Any, **kwargs: Any) -> SimpleNamespace:
            Project.objects.filter(pk=self.project.pk).delete()
            return model_reply("Blue now.", files)

        self.complete.side_effect = delete_then_reply
        self.assertEqual(self.ask().status_code, 200)
        self.assertFalse(ProjectChatMessage.objects.exists())

    def test_context_holds_this_projects_files_only(self) -> None:
        self.ask()
        messages = self.complete.call_args.args[0]
        text = "\n".join(message["content"] for message in messages)
        self.assertIn("<p>mine</p>", text)
        self.assertNotIn("SECRET-OTHER", text)
        self.assertEqual(messages[-1], {"role": "user", "content": "Make it blue"})

    def test_history_is_this_projects_recent_answers_oldest_first(self) -> None:
        second = make_project(self.learner, name="Second")
        add_row(second, question="OTHER-PROJECT", say="x")
        add_row(self.project, question="TOO-OLD", say="x", ago=timedelta(hours=13))
        add_row(self.project, FAILED, question="FAILED-ONE")
        for number in range(7):
            add_row(
                self.project,
                question=f"turn {number}",
                say="ok",
                ago=timedelta(minutes=10 - number),
            )
        self.ask()
        messages = self.complete.call_args.args[0]
        questions = [m["content"] for m in messages[3:-1] if m["role"] == "user"]
        self.assertEqual(questions, [f"turn {number}" for number in range(1, 7)])


class ConversationTests(ChatTestCase):
    def test_shape(self) -> None:
        files = [{"name": "a.css", "content": "x"}]
        row = add_row(self.project, question="Q", say="S", files=files)
        response = self.client.get(chat_url(self.project.pk))
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["remaining"], 29)
        self.assertEqual(body["limit"], 30)
        self.assertEqual(len(body["messages"]), 1)
        message = body["messages"][0]
        self.assertEqual(set(message), {"id", "question", "say", "files", "status", "created_at"})
        self.assertEqual(message["id"], row.pk)
        self.assertEqual(message["question"], "Q")
        self.assertEqual(message["say"], "S")
        self.assertEqual(message["files"], files)
        self.assertEqual(message["status"], "answered")

    def test_last_50_oldest_first(self) -> None:
        rows = [
            add_row(self.project, question=f"q{n}", ago=timedelta(minutes=60 - n))
            for n in range(55)
        ]
        # Two rows at the same moment are ordered by id.
        same = rows[-1].created_at
        extra = add_row(self.project, question="same moment")
        ProjectChatMessage.objects.filter(pk=extra.pk).update(created_at=same)
        ids = [m["id"] for m in self.client.get(chat_url(self.project.pk)).json()["messages"]]
        expected = [row.pk for row in rows[6:]] + [extra.pk]
        self.assertEqual(ids, expected)

    def test_other_projects_rows_are_not_shown(self) -> None:
        second = make_project(self.learner, name="Second")
        add_row(second, question="elsewhere")
        self.assertEqual(self.client.get(chat_url(self.project.pk)).json()["messages"], [])

    def test_lapsed_learner_can_read(self) -> None:
        add_row(self.project)
        make_lapsed(self.learner)
        response = self.client.get(chat_url(self.project.pk))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()["messages"]), 1)

    def test_foreign_project_is_404(self) -> None:
        self.assertEqual(self.client.get(chat_url(self.foreign.pk)).status_code, 404)

    def test_stale_pending_is_shown_failed(self) -> None:
        stale = add_row(self.project, PENDING, ago=timedelta(seconds=71))
        fresh = add_row(self.project, PENDING)
        messages = self.client.get(chat_url(self.project.pk)).json()["messages"]
        self.assertEqual([m["status"] for m in messages], ["failed", "pending"])
        stale.refresh_from_db()
        fresh.refresh_from_db()
        self.assertEqual(stale.status, FAILED)
        self.assertEqual(fresh.status, PENDING)


@override_settings(
    OPENROUTER_API_KEY="test-key",
    PROJECT_CHAT_MODELS=[MODEL],
    PROJECT_CHAT_DAILY_LIMIT=1,
    PROJECT_CHAT_TIMEOUT=60,
    PROJECT_CHAT_MAX_CONCURRENT=3,
)
class ConcurrencyTests(TransactionTestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.learner = make_user("racer")
        self.project = make_project(self.learner)
        complete = patch.object(project_chat, "complete", return_value=model_reply())
        self.complete: MagicMock = complete.start()
        self.addCleanup(complete.stop)

    def test_the_daily_limit_under_two_requests_at_once(self) -> None:
        statuses: list[int] = []

        @db_thread
        def post() -> None:
            client = APIClient()
            client.force_authenticate(self.learner)
            response = client.post(chat_url(self.project.pk), {"message": "hi"}, format="json")
            statuses.append(response.status_code)

        threads = [threading.Thread(target=post) for _ in range(2)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        self.assertEqual(sorted(statuses), [200, 429])
        self.assertEqual(self.complete.call_count, 1)
        self.assertEqual(ProjectChatMessage.objects.count(), 1)
        self.assertEqual(ProjectChatUsage.objects.get().count, 1)

    @override_settings(PROJECT_CHAT_MAX_CONCURRENT=1)
    def test_the_busy_cap_under_two_learners_at_once(self) -> None:
        """Two learners ask together when one slot is free: one gets it, one is told busy.

        The count is slowed so that, without the site-wide lock, both requests
        would read it before either row exists. The model call waits until the
        other request has finished, so the first row is still pending then.
        """
        second = make_user("second")
        projects = {self.learner.pk: self.project, second.pk: make_project(second)}
        statuses: list[int] = []
        finished = threading.Event()

        def answer_late(*args: Any, **kwargs: Any) -> SimpleNamespace:
            finished.wait(timeout=5)
            return model_reply()

        self.complete.side_effect = answer_late
        real_stale_before = project_chat_view._stale_before

        def slow_stale_before() -> Any:
            time.sleep(0.3)
            return real_stale_before()

        @db_thread
        def post(user: Any) -> None:
            client = APIClient()
            client.force_authenticate(user)
            project = projects[user.pk]
            response = client.post(chat_url(project.pk), {"message": "hi"}, format="json")
            statuses.append(response.status_code)
            finished.set()

        with patch.object(project_chat_view, "_stale_before", slow_stale_before):
            threads = [
                threading.Thread(target=post, args=(user,)) for user in (self.learner, second)
            ]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join()
        self.assertEqual(sorted(statuses), [200, 503])
        self.assertEqual(self.complete.call_count, 1)
        self.assertEqual(ProjectChatMessage.objects.count(), 1)
