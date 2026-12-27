"""In-app forum notifications: who gets one when something happens.

The ``wagtail_forum`` package stores and serves notifications but leaves
creating them to its host. The rules here follow plant_id_community's
``apps/forum_host/notifications.py``, without its push and email delivery,
which this site does not have.

The package fires its signals inside the transaction that publishes the post,
through ``send_robust``, which logs an exception and carries on. Each receiver
therefore runs in its own ``atomic`` block: a database error rolls back to that
savepoint, and the member's post is still published.
"""

from typing import TYPE_CHECKING, Any

from django.contrib.auth.models import AbstractBaseUser
from django.db import transaction

if TYPE_CHECKING:
    from wagtail_forum.models import Post, Topic


def _without_blocked(
    users: list[AbstractBaseUser], actor: AbstractBaseUser | None
) -> list[AbstractBaseUser]:
    """``users`` minus those who hear nothing from ``actor``.

    A block works in both directions; a mute only for the member who set it.
    """
    from wagtail_forum.models import UserBlock, UserMute

    if actor is None or not users:
        return users
    ids = [user.pk for user in users]
    silent = {
        *UserBlock.objects.filter(blocker=actor, blocked__in=ids).values_list(
            "blocked_id", flat=True
        ),
        *UserBlock.objects.filter(blocked=actor, blocker__in=ids).values_list(
            "blocker_id", flat=True
        ),
        *UserMute.objects.filter(muted=actor, muter__in=ids).values_list("muter_id", flat=True),
    }
    return [user for user in users if user.pk not in silent]


def _notify_mentioned_and_quoted(
    topic: "Topic", post: "Post", author: AbstractBaseUser | None
) -> set[Any]:
    """Tell the members a post mentions or quotes; returns their ids.

    Someone who is both mentioned and quoted gets the mention only.
    """
    from wagtail_forum.mentions import resolve_mentioned_users
    from wagtail_forum.models import NotificationVerb
    from wagtail_forum.notifications import create_notifications
    from wagtail_forum.quotes import resolve_quoted_authors

    own = {author.pk} if author is not None else set()
    mentioned = _without_blocked(resolve_mentioned_users(post, exclude_pks=own), author)
    create_notifications(
        recipients=mentioned,
        verb=NotificationVerb.MENTION,
        actor=author,
        topic=topic,
        post=post,
    )
    told = {user.pk for user in mentioned}

    quoted = resolve_quoted_authors(post, exclude_pks=own | told)
    allowed = {user.pk for user in _without_blocked([user for user, _ in quoted], author)}
    for user, quoted_post in quoted:
        if user.pk in allowed:
            create_notifications(
                recipients=[user],
                verb=NotificationVerb.QUOTE,
                actor=author,
                topic=topic,
                post=post,
                quoted_post=quoted_post,
            )
    return told | allowed


@transaction.atomic
def on_topic_created(sender: Any, topic: "Topic", post: "Post | None", **kwargs: Any) -> None:
    """The author follows their topic; members watching the board hear of it."""
    from wagtail_forum.models import (
        ForumSubscription,
        ForumWatchLevel,
        NotificationVerb,
        TopicRead,
        TopicSubscription,
    )
    from wagtail_forum.models.subscriptions import NEW_TOPIC_LEVELS
    from wagtail_forum.notifications import create_notifications
    from wagtail_forum.services.forum_permissions import readers_of_forum

    author = topic.author
    if author is not None:
        TopicSubscription.subscribe(author, topic)
        if post is not None:
            # Otherwise their own new topic shows as unread to them.
            TopicRead.mark_read(author, topic.pk, when=post.first_published_at)
    if post is None:
        # Created in the admin without an opening post: nothing to tell yet.
        return

    told = _notify_mentioned_and_quoted(topic, post, author)

    levels = {
        row.user: row.level
        for row in ForumSubscription.objects.filter(
            forum_id=topic.board_id, level__in=NEW_TOPIC_LEVELS, user__is_active=True
        ).select_related("user")
        if row.user != author
    }
    watchers = _without_blocked(readers_of_forum(list(levels), topic.board_id), author)
    create_notifications(
        recipients=[user for user in watchers if user.pk not in told],
        verb=NotificationVerb.NEW_TOPIC,
        actor=author,
        topic=topic,
        post=post,
    )
    # "Watching" a board means every post in it, so they follow the topic too.
    TopicSubscription.objects.bulk_create(
        [
            TopicSubscription(user=user, topic=topic)
            for user in watchers
            if levels[user] == ForumWatchLevel.WATCHING
        ],
        ignore_conflicts=True,
    )


@transaction.atomic
def on_reply_added(sender: Any, topic: "Topic", post: "Post", **kwargs: Any) -> None:
    """The replier follows the topic; its other followers hear of the reply."""
    from wagtail_forum.models import NotificationVerb, TopicRead, TopicSubscription
    from wagtail_forum.notifications import create_notifications
    from wagtail_forum.services.forum_permissions import readers_of_forum

    author = post.author
    if author is not None:
        TopicSubscription.subscribe(author, topic)
        TopicRead.mark_read(author, topic.pk, when=post.first_published_at)

    told = _notify_mentioned_and_quoted(topic, post, author)

    followers = [
        row.user
        for row in TopicSubscription.objects.filter(topic=topic)
        .exclude(user_id__in=told)
        .select_related("user")
    ]
    # A follower may have lost access to the board since.
    followers = readers_of_forum(followers, topic.board_id)
    # create_notifications leaves out the author.
    create_notifications(
        recipients=_without_blocked(followers, author),
        verb=NotificationVerb.REPLY,
        actor=author,
        topic=topic,
        post=post,
    )


@transaction.atomic
def on_solution_marked(
    sender: Any,
    topic: "Topic",
    post: "Post",
    actor: AbstractBaseUser | None = None,
    **kwargs: Any,
) -> None:
    """Tell a member that their reply was accepted as the answer."""
    from wagtail_forum.models import NotificationVerb
    from wagtail_forum.notifications import create_notifications

    create_notifications(
        recipients=_without_blocked([post.author] if post.author else [], actor),
        verb=NotificationVerb.SOLUTION,
        actor=actor,
        topic=topic,
        post=post,
    )


def connect() -> None:
    """Register the receivers (called from the app config)."""
    from wagtail_forum.signals import reply_added, solution_marked, topic_created

    topic_created.connect(on_topic_created, dispatch_uid="forum_host.on_topic_created")
    reply_added.connect(on_reply_added, dispatch_uid="forum_host.on_reply_added")
    solution_marked.connect(on_solution_marked, dispatch_uid="forum_host.on_solution_marked")
