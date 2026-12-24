"""Guests may read public forums; private forums stay private.

The forum package decides per forum who may see it. These tests pin that the
host's routing (`apps.forum_host.api_urls`) opens reading to guests without
exposing a forum the package's rules hide, and that writing still needs a
login.
"""

from __future__ import annotations

from io import StringIO
from typing import Any

from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse
from rest_framework.response import Response
from rest_framework.settings import api_settings
from rest_framework.test import APIClient
from wagtail_forum.api import urls as package_urls
from wagtail_forum.models import Forum, ForumGrant, ForumIndex, ForumProfile, ForumRole, Post, Topic
from wagtail_forum.services.forum_permissions import hide_for_everyone, set_grant

from apps.forum_host import api_urls
from apps.forum_host.management.commands.seed_default_forum import STARTER_BOARDS

API = "/api/v1/forum/"
User = get_user_model()

PUBLIC = "general-discussion"
MEMBERS_ONLY = "members-lounge"
HIDDEN = "staff-room"
PASSWORD = "secret-garden"
PRIVATE_BOARDS = (MEMBERS_ONLY, HIDDEN, PASSWORD)


def make_topic(board: Forum, title: str, author: Any) -> Topic:
    """A live topic with a published opening post."""
    slug = title.lower().replace(" ", "-")
    topic = Topic.objects.create(board=board, title=title, slug=slug, author=author)
    Post.objects.create(topic=topic, author=author, is_opening_post=True).save_revision().publish()
    return topic


class PublicReadingTestCase(TestCase):
    """One public board and three private ones, each holding one topic."""

    author: Any
    member: Any
    topics: dict[str, Topic]

    @classmethod
    def setUpTestData(cls) -> None:
        call_command("seed_default_forum", stdout=StringIO())
        category = Forum.objects.get(forum_type=Forum.CATEGORY)
        cls.author = User.objects.create_user(
            username="author", email="author@example.com", password="pw-author-1"
        )
        cls.member = User.objects.create_user(
            username="member", email="member@example.com", password="pw-member-1"
        )

        def board(name: str, slug: str, **fields: Any) -> Forum:
            return Forum.objects.create(
                forum_type=Forum.FORUM, parent=category, name=name, slug=slug, **fields
            )

        # Guests get "No access"; members keep their default role.
        members_only = board("Members Lounge", MEMBERS_ONLY)
        set_grant(members_only, ForumGrant.ANONYMOUS, ForumRole.NO_ACCESS)
        # "No access" for guests and members alike.
        hidden = board("Staff Room", HIDDEN)
        hide_for_everyone(hidden)
        password = board("Secret Garden", PASSWORD, password_hash=make_password("open-sesame"))

        boards = {
            PUBLIC: Forum.objects.get(slug=PUBLIC),
            MEMBERS_ONLY: members_only,
            HIDDEN: hidden,
            PASSWORD: password,
        }
        cls.topics = {
            slug: make_topic(forum, f"Zebrawood notes {slug}", cls.author)
            for slug, forum in boards.items()
        }

    def setUp(self) -> None:
        cache.clear()  # rate-limit counters and the package's read caches
        self.guest = APIClient()
        self.member_client = APIClient()
        self.member_client.force_authenticate(self.member)

    def get(self, client: APIClient, path: str) -> Response:
        return client.get(f"{API}{path}")


class GuestCanReadPublicForumTests(PublicReadingTestCase):
    def test_guest_reads_every_public_route(self) -> None:
        topic = self.topics[PUBLIC]
        paths = [
            "boards/",
            "categories/",
            f"boards/{PUBLIC}/topics/",
            f"boards/{PUBLIC}/contributors/",
            "topics/recent/",
            f"topics/{topic.pk}/",
            f"topics/{topic.pk}/posts/",
            f"topics/{topic.pk}/latest-replies/",
            "search/?q=zebrawood",
            "sync/",
            "community/stats/",
        ]
        for path in paths:
            with self.subTest(path=path):
                self.assertEqual(self.get(self.guest, path).status_code, 200)

    def test_guest_sees_the_public_board_and_topic(self) -> None:
        boards = self.get(self.guest, "boards/").json()["results"]
        self.assertIn(PUBLIC, [board["slug"] for board in boards])
        body = self.get(self.guest, f"boards/{PUBLIC}/topics/").content.decode()
        self.assertIn(self.topics[PUBLIC].title, body)

    def test_guest_search_finds_the_public_topic(self) -> None:
        body = self.get(self.guest, "search/?q=zebrawood").content.decode()
        self.assertIn(self.topics[PUBLIC].title, body)


class DeletedAuthorTests(PublicReadingTestCase):
    def test_a_soft_deleted_authors_old_name_is_not_shown(self) -> None:
        # Name an author no board or topic text mentions.
        self.author.username = "john.smith.1987"
        self.author.save()
        profile = ForumProfile.for_user(self.author)
        profile.display_name = "John.Smith.1987"
        profile.save()
        topic = self.topics[PUBLIC]
        paths = [
            f"boards/{PUBLIC}/topics/",
            f"boards/{PUBLIC}/contributors/",
            "boards/",
            "categories/",
            "topics/recent/",
            f"topics/{topic.pk}/",
            f"topics/{topic.pk}/posts/",
            f"topics/{topic.pk}/latest-replies/",
            "search/?q=zebrawood",
            "sync/",
            "community/stats/",
        ]
        before = self.get(self.guest, f"topics/{topic.pk}/").content.decode().lower()
        self.assertIn("john.smith.1987", before)

        self.author.soft_delete()
        cache.clear()
        for path in paths:
            with self.subTest(path=path):
                response = self.get(self.guest, path)
                self.assertEqual(response.status_code, 200)
                self.assertNotIn("john.smith.1987", response.content.decode().lower())

        self.author.refresh_from_db()
        shown = self.get(self.guest, f"topics/{topic.pk}/").json()["author"]
        self.assertEqual(shown["username"], self.author.username)
        self.assertEqual(shown["display_name"], self.author.username)
        profile_path = "users/john.smith.1987/"
        self.assertEqual(self.get(self.member_client, profile_path).status_code, 404)


class PrivateForumsStayPrivateTests(PublicReadingTestCase):
    def assert_refused(self, client: APIClient, slug: str, path: str) -> None:
        """A hidden board does not exist (404). A password board is known to
        exist, shown with a lock, so its own routes say "locked" (403) while
        its topics stay 404. Neither response carries the topic."""
        response = self.get(client, path)
        locked_board_route = slug == PASSWORD and path.startswith("boards/")
        self.assertEqual(response.status_code, 403 if locked_board_route else 404)
        self.assertNotIn(self.topics[slug].title, response.content.decode())

    def test_guest_is_refused_private_boards_and_topics(self) -> None:
        for slug in PRIVATE_BOARDS:
            topic = self.topics[slug]
            for path in (
                f"boards/{slug}/topics/",
                f"boards/{slug}/contributors/",
                f"topics/{topic.pk}/",
                f"topics/{topic.pk}/posts/",
                f"topics/{topic.pk}/latest-replies/",
            ):
                with self.subTest(path=path):
                    self.assert_refused(self.guest, slug, path)

    def test_guest_listings_never_mention_private_boards(self) -> None:
        for path in (
            "boards/",
            "topics/recent/",
            "search/?q=zebrawood",
            "sync/",
            "community/stats/",
        ):
            body = self.get(self.guest, path).content.decode()
            for slug in PRIVATE_BOARDS:
                with self.subTest(path=path, board=slug):
                    self.assertNotIn(slug, body)
                    self.assertNotIn(self.topics[slug].title, body)

    def test_guest_category_index_hides_boards_guests_cannot_read(self) -> None:
        body = self.get(self.guest, "categories/").content.decode()
        self.assertIn(PUBLIC, body)
        for slug in (MEMBERS_ONLY, HIDDEN):
            with self.subTest(board=slug):
                self.assertNotIn(slug, body)

    def test_member_reads_the_members_only_board(self) -> None:
        """Proves the 404s above come from the guest rule, not a broken setup."""
        topic = self.topics[MEMBERS_ONLY]
        for path in (f"boards/{MEMBERS_ONLY}/topics/", f"topics/{topic.pk}/"):
            with self.subTest(path=path):
                self.assertEqual(self.get(self.member_client, path).status_code, 200)
        boards = self.get(self.member_client, "boards/").json()["results"]
        self.assertIn(MEMBERS_ONLY, [board["slug"] for board in boards])

    def test_member_cannot_read_hidden_or_locked_boards(self) -> None:
        for slug in (HIDDEN, PASSWORD):
            topic = self.topics[slug]
            for path in (f"boards/{slug}/topics/", f"topics/{topic.pk}/"):
                with self.subTest(path=path):
                    self.assert_refused(self.member_client, slug, path)

    def test_wrong_password_does_not_unlock(self) -> None:
        response = self.member_client.post(
            f"{API}boards/{PASSWORD}/unlock/", {"password": "guess"}, format="json"
        )
        self.assertEqual(response.status_code, 400)
        self.assert_refused(self.member_client, PASSWORD, f"boards/{PASSWORD}/topics/")

    def test_right_password_unlocks_for_that_member_only(self) -> None:
        """The counterpart: proves the refusals above are about the password."""
        response = self.member_client.post(
            f"{API}boards/{PASSWORD}/unlock/",
            {"password": "open-sesame"},
            format="json",
        )
        self.assertLess(response.status_code, 300)
        opened = self.get(self.member_client, f"boards/{PASSWORD}/topics/")
        self.assertEqual(opened.status_code, 200)
        self.assertContains(opened, "Zebrawood")
        self.assert_refused(self.guest, PASSWORD, f"boards/{PASSWORD}/topics/")

    def test_open_profile_and_event_routes_show_nothing_private(self) -> None:
        """These package views allow anyone; their content must still be
        filtered to boards the reader may see."""
        for path in ("users/author/", "users/experts/", "event/"):
            with self.subTest(path=path):
                response = self.get(self.guest, path)
                self.assertEqual(response.status_code, 200)
                body = response.content.decode()
                for slug in PRIVATE_BOARDS:
                    self.assertNotIn(f"Zebrawood notes {slug}", body)
        # Not vacuous: the author's profile does list the public topic.
        self.assertContains(self.get(self.guest, "users/author/"), f"Zebrawood notes {PUBLIC}")

    def test_closed_forum_index_hides_everything_from_guests(self) -> None:
        """An unpublished index page takes the whole forum offline."""
        ForumIndex.objects.get().unpublish()
        cache.clear()
        self.assertEqual(self.get(self.guest, "boards/").json()["results"], [])
        self.assertEqual(self.get(self.guest, f"topics/{self.topics[PUBLIC].pk}/").status_code, 404)


class GuestCannotWriteTests(PublicReadingTestCase):
    def test_guest_writes_are_rejected(self) -> None:
        topic = self.topics[PUBLIC]
        attempts = [
            ("post", f"boards/{PUBLIC}/topics/", {"title": "Hello", "body": "Hi"}),
            ("post", f"topics/{topic.pk}/posts/", {"body": "Hi"}),
            ("post", f"topics/{topic.pk}/bookmark/", {}),
            ("post", "images/", {}),
            ("post", "read-all/", {}),
            ("get", "notifications/", None),
            ("get", "conversations/", None),
            ("get", "me/profile/", None),
        ]
        before = (Topic.objects.count(), Post.objects.count())
        for method, path, data in attempts:
            with self.subTest(method=method, path=path):
                response = getattr(self.guest, method)(f"{API}{path}", data, format="json")
                self.assertIn(response.status_code, (401, 403))
        self.assertEqual((Topic.objects.count(), Post.objects.count()), before)


class GuestReadingWiringTests(TestCase):
    """The host's routing stays in step with the package."""

    @staticmethod
    def _inherits_default_permission(view_class: type) -> bool:
        declared = any(
            "permission_classes" in vars(klass)
            for klass in view_class.__mro__
            if klass.__module__.startswith("wagtail_forum")
        )
        return not declared

    def test_guest_readable_list_matches_the_package(self) -> None:
        """Fails when a package update adds or removes a view that inherits
        the DRF default. Read the new view, then update GUEST_READABLE_VIEWS
        (or leave it out to keep it members-only and list it here)."""
        inheriting = {
            pattern.callback.view_class.__name__
            for pattern in package_urls.urlpatterns
            if self._inherits_default_permission(pattern.callback.view_class)
        }
        self.assertEqual(inheriting, set(api_urls.GUEST_READABLE_VIEWS))

    def test_guest_readable_views_only_answer_safe_methods(self) -> None:
        """They are opened with a read-only permission; a write handler on one
        of them would need its own look."""
        for pattern in api_urls.urlpatterns:
            view_class = pattern.callback.view_class
            if view_class.__name__ in api_urls.GUEST_READABLE_VIEWS:
                with self.subTest(view=view_class.__name__):
                    names = [
                        klass.__name__
                        for klass in pattern.callback.view_initkwargs["permission_classes"]
                    ]
                    self.assertEqual(names, ["IsAuthenticatedOrReadOnly"])
                    for method in ("post", "put", "patch", "delete"):
                        self.assertFalse(
                            hasattr(view_class, method),
                            f"{view_class.__name__} now answers {method.upper()}",
                        )

    def test_project_default_permission_is_unchanged(self) -> None:
        names = [klass.__name__ for klass in api_settings.DEFAULT_PERMISSION_CLASSES]
        self.assertEqual(names, ["IsAuthenticated"])

    def test_every_route_keeps_its_name_and_namespace(self) -> None:
        self.assertEqual(len(api_urls.urlpatterns), len(package_urls.urlpatterns))
        self.assertEqual(reverse("wagtail_forum_api:board-list"), f"{API}boards/")


class SeedDefaultForumTests(TestCase):
    def test_creates_index_boards_and_is_repeatable(self) -> None:
        for _ in range(2):
            call_command("seed_default_forum", stdout=StringIO())
        index = ForumIndex.objects.get()
        self.assertTrue(index.live)
        self.assertIsNotNone(index.url)
        self.assertEqual(
            list(Forum.objects.filter(forum_type=Forum.FORUM).values_list("slug", flat=True)),
            [slug for _name, slug, _description in STARTER_BOARDS],
        )
