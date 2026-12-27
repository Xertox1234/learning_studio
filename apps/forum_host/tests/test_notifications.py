"""Tests for in-app forum notifications, through the API a client uses."""

from io import StringIO
from typing import Any
from unittest.mock import patch
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from django.core.management import call_command
from django.db import DatabaseError
from django.test import TestCase
from rest_framework.test import APIClient
from wagtail_forum.models import (
    Forum,
    ForumSubscription,
    ForumWatchLevel,
    Notification,
    Post,
    Topic,
    TopicSubscription,
    UserBlock,
    UserMute,
)

from apps.forum_host.notifications import on_reply_added

API = "/api/v1/forum"


class ForumNotificationTests(TestCase):
    """Who is told about a topic, a reply, a mention, a quote and a solution."""

    def setUp(self) -> None:
        cache.clear()
        call_command("seed_default_forum", stdout=StringIO())
        self.board = Forum.objects.get(slug="python-help")
        self.ada, self.bob, self.cleo = (
            get_user_model().objects.create_user(
                username=name, email=f"{name}@example.com", password="forum-pass-123"
            )
            for name in ("ada", "bob", "cleo")
        )

    def post(self, user: Any, path: str, **data: Any) -> dict[str, Any]:
        client = APIClient()
        client.force_authenticate(user)
        with self.captureOnCommitCallbacks(execute=True):
            response = client.post(
                f"{API}/{path}",
                data,
                format="json",
                headers={"Idempotency-Key": str(uuid4())},
            )
        self.assertLess(response.status_code, 300, response.content)
        body: dict[str, Any] = response.json()
        return body

    def topic(self, user: Any, *blocks: dict[str, Any]) -> int:
        title = "Why is my loop endless?"
        self.post(
            user,
            f"boards/{self.board.slug}/topics/",
            title=title,
            slug="endless-loop",
            body=list(blocks) or [self.text("It never stops.")],
        )
        return int(Topic.objects.get(board=self.board, title=title).pk)

    def reply(self, user: Any, topic: int, *blocks: dict[str, Any]) -> int:
        made = self.post(user, f"topics/{topic}/posts/", body=list(blocks))
        return int(made["id"])

    @staticmethod
    def text(words: str) -> dict[str, Any]:
        return {"type": "paragraph", "value": f"<p>{words}</p>"}

    def told(self, user: Any) -> list[str]:
        """The kinds of notification the member sees in their inbox."""
        client = APIClient()
        client.force_authenticate(user)
        rows = client.get(f"{API}/notifications/").json()["results"]
        return [row["verb"] for row in rows]

    def test_a_reply_reaches_the_author_and_earlier_repliers(self) -> None:
        topic = self.topic(self.ada)
        self.reply(self.bob, topic, self.text("Add a break."))
        self.reply(self.cleo, topic, self.text("Or count up."))

        self.assertEqual(self.told(self.ada), ["reply", "reply"])
        self.assertEqual(self.told(self.bob), ["reply"])
        self.assertEqual(self.told(self.cleo), [])

    def test_someone_who_stopped_following_is_not_told(self) -> None:
        topic = self.topic(self.ada)
        TopicSubscription.objects.filter(user=self.ada).delete()
        self.reply(self.bob, topic, self.text("Add a break."))
        self.assertEqual(self.told(self.ada), [])

    def test_a_mention_replaces_the_reply_notification(self) -> None:
        topic = self.topic(self.ada)
        self.reply(self.bob, topic, self.text("@ada and @cleo, look at this."))
        self.assertEqual(self.told(self.ada), ["mention"])
        self.assertEqual(self.told(self.cleo), ["mention"])

    def test_a_mention_in_a_new_topic(self) -> None:
        self.topic(self.ada, self.text("@bob, do you know?"))
        self.assertEqual(self.told(self.bob), ["mention"])

    def test_a_quote_reaches_its_author(self) -> None:
        topic = self.topic(self.ada)
        quoted = self.reply(self.bob, topic, self.text("Add a break."))
        self.reply(
            self.cleo,
            topic,
            {"type": "post_quote", "value": {"post": quoted, "text": "Add a break."}},
            self.text("That works."),
        )
        self.assertEqual(self.told(self.bob), ["quote"])

    def test_an_accepted_answer_reaches_its_author(self) -> None:
        topic = self.topic(self.ada)
        answer = self.reply(self.bob, topic, self.text("Add a break."))
        self.post(self.ada, f"topics/{topic}/solution/", post_id=answer)
        self.assertEqual(self.told(self.bob), ["solution"])

    def test_an_accepted_answer_from_a_muted_member_tells_nobody(self) -> None:
        topic = self.topic(self.ada)
        answer = self.reply(self.bob, topic, self.text("Add a break."))
        Notification.objects.all().delete()
        UserMute.objects.create(muter=self.bob, muted=self.ada)
        self.post(self.ada, f"topics/{topic}/solution/", post_id=answer)
        self.assertFalse(Notification.objects.exists())

    def test_an_accepted_answer_whose_author_is_gone(self) -> None:
        topic = self.topic(self.ada)
        answer = self.reply(self.bob, topic, self.text("Add a break."))
        Notification.objects.all().delete()
        Post.objects.filter(pk=answer).update(author=None)
        self.post(self.ada, f"topics/{topic}/solution/", post_id=answer)
        self.assertFalse(Notification.objects.exists())

    def test_a_follower_who_can_no_longer_read_the_board_is_not_told(self) -> None:
        topic = self.topic(self.ada)
        self.reply(self.bob, topic, self.text("Add a break."))
        Notification.objects.all().delete()
        Forum.objects.filter(pk=self.board.pk).update(password_hash=make_password("open-sesame"))
        on_reply_added(
            None,
            topic=Topic.objects.get(pk=topic),
            post=Post.objects.create(topic_id=topic, author=self.cleo),
        )
        self.assertFalse(Notification.objects.exists())

    def test_accepting_your_own_reply_tells_nobody(self) -> None:
        topic = self.topic(self.ada)
        answer = self.reply(self.ada, topic, self.text("Found it."))
        self.post(self.ada, f"topics/{topic}/solution/", post_id=answer)
        self.assertFalse(Notification.objects.exists())

    def test_blocked_and_muted_members_hear_nothing(self) -> None:
        topic = self.topic(self.ada)
        UserBlock.objects.create(blocker=self.bob, blocked=self.ada)
        UserMute.objects.create(muter=self.cleo, muted=self.bob)
        self.reply(self.bob, topic, self.text("@cleo, see this."))
        # No row at all, rather than a hidden one.
        self.assertFalse(Notification.objects.exists())

    def test_a_mute_silences_one_direction_only(self) -> None:
        topic = self.topic(self.ada)
        UserMute.objects.create(muter=self.bob, muted=self.ada)
        self.reply(self.bob, topic, self.text("Add a break."))
        self.assertEqual(self.told(self.ada), ["reply"])

    def test_board_watchers_hear_of_a_new_topic(self) -> None:
        for user, level in (
            (self.bob, ForumWatchLevel.WATCHING),
            (self.cleo, ForumWatchLevel.WATCHING_FIRST_POST),
        ):
            ForumSubscription.objects.create(user=user, forum=self.board, level=level)
        topic = self.topic(self.ada)
        self.assertEqual(self.told(self.bob), ["new_topic"])
        self.assertEqual(self.told(self.cleo), ["new_topic"])

        # Only "watching" follows the topic's replies as well.
        self.reply(self.ada, topic, self.text("Still stuck."))
        self.assertEqual(self.told(self.bob), ["reply", "new_topic"])
        self.assertEqual(self.told(self.cleo), ["new_topic"])

    def test_a_failure_does_not_stop_the_post(self) -> None:
        topic = self.topic(self.ada)
        with (
            patch(
                "wagtail_forum.notifications.create_notifications",
                side_effect=DatabaseError("no room"),
            ),
            self.assertLogs("wagtail_forum", "ERROR"),
        ):
            answer = self.reply(self.bob, topic, self.text("Add a break."))
        self.assertTrue(Topic.objects.get(pk=topic).posts.filter(pk=answer, live=True))
        self.assertEqual(self.told(self.ada), [])
