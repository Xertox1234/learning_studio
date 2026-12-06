"""Tests for the forum host integration: bootstrap, API mount, rate limits."""

from typing import Any

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.contrib.contenttypes.models import ContentType
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from wagtail.models import WorkflowContentType
from wagtail_forum.models import Post, Topic

from apps.forum_host.bootstrap import (
    MEMBER_GROUP_NAME,
    MODERATOR_CODENAMES,
    MODERATOR_GROUP_NAME,
    ensure_forum_bootstrap,
)
from apps.forum_host.throttling import forum_scope_for

BOARDS_URL = "/api/v1/forum/boards/"
NOTIFICATIONS_URL = "/api/v1/forum/notifications/unread-count/"
MY_IMAGES_URL = "/api/v1/forum/images/mine/"


class _Sender:
    """Stands in for the app config that post_migrate passes as sender."""

    def __init__(self, label: str) -> None:
        self.label = label


class ForumBootstrapTests(TestCase):
    """The post-migrate bootstrap creates what the package's migrations do not."""

    def test_workflow_assigned_to_topic_and_post(self) -> None:
        """Without a workflow, untrusted posts would stay drafts forever."""
        for model in (Topic, Post):
            with self.subTest(model=model.__name__):
                self.assertTrue(
                    WorkflowContentType.objects.filter(
                        content_type=ContentType.objects.get_for_model(model)
                    ).exists()
                )

    def test_moderator_group_has_forum_and_admin_permissions(self) -> None:
        group = Group.objects.get(name=MODERATOR_GROUP_NAME)
        codenames = set(group.permissions.values_list("codename", flat=True))
        self.assertEqual(codenames, set(MODERATOR_CODENAMES) | {"access_admin"})

    def test_rerun_keeps_hand_granted_permissions(self) -> None:
        """Running again must not strip permissions an admin added."""
        from django.contrib.auth.models import Permission

        group = Group.objects.get(name=MODERATOR_GROUP_NAME)
        extra = Permission.objects.get(
            content_type__app_label="wagtail_forum", codename="delete_report"
        )
        group.permissions.add(extra)
        before = group.permissions.count()

        ensure_forum_bootstrap(sender=_Sender("forum_host"))

        self.assertEqual(group.permissions.count(), before)
        self.assertTrue(group.permissions.filter(pk=extra.pk).exists())

    def test_ignores_other_apps(self) -> None:
        """The receiver only acts on this app's own post_migrate."""
        Group.objects.filter(name=MODERATOR_GROUP_NAME).delete()
        ensure_forum_bootstrap(sender=_Sender("blog"))
        self.assertFalse(Group.objects.filter(name=MODERATOR_GROUP_NAME).exists())


class ForumImagePermissionTests(TestCase):
    """Members may upload forum images; the right is tied to a group."""

    def setUp(self) -> None:
        cache.clear()
        self.user = get_user_model().objects.create_user(
            username="uploader",
            email="uploader@example.com",
            password="forum-test-pass-123",
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def test_new_user_joins_forum_members(self) -> None:
        self.assertTrue(self.user.groups.filter(name=MEMBER_GROUP_NAME).exists())

    def test_member_group_cannot_enter_the_admin(self) -> None:
        self.assertFalse(self.user.has_perm("wagtailadmin.access_admin"))

    def test_member_may_browse_own_forum_images(self) -> None:
        self.assertEqual(self.client.get(MY_IMAGES_URL).status_code, 200)

    def test_user_removed_from_group_is_refused(self) -> None:
        self.user.groups.clear()
        self.assertEqual(self.client.get(MY_IMAGES_URL).status_code, 403)

    def test_member_upload_reaches_validation(self) -> None:
        """An empty upload fails validation (400), not permission (403)."""
        response = self.client.post("/api/v1/forum/images/", {}, format="multipart")
        self.assertEqual(response.status_code, 400)

    def test_rerun_does_not_readd_removed_users(self) -> None:
        self.user.groups.clear()
        ensure_forum_bootstrap(sender=_Sender("forum_host"))
        self.assertFalse(self.user.groups.filter(name=MEMBER_GROUP_NAME).exists())


class ForumApiMountTests(TestCase):
    """The package API is reachable and uses this project's authentication."""

    def setUp(self) -> None:
        cache.clear()
        self.client = APIClient()
        self.user = get_user_model().objects.create_user(
            username="forum_member",
            email="forum_member@example.com",
            password="forum-test-pass-123",
        )

    def test_board_list_is_open_to_guests(self) -> None:
        """Reading is public (see test_public_reading.py for what guests may
        and may not see)."""
        self.assertEqual(self.client.get(BOARDS_URL).status_code, 200)

    def test_board_list_for_member(self) -> None:
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get(BOARDS_URL).status_code, 200)

    def test_member_endpoint_rejects_anonymous(self) -> None:
        response = self.client.get(NOTIFICATIONS_URL)
        self.assertIn(response.status_code, (401, 403))

    def test_member_endpoint_accepts_project_login(self) -> None:
        self.client.force_authenticate(self.user)
        response = self.client.get(NOTIFICATIONS_URL)
        self.assertEqual(response.status_code, 200)


def _rest_framework_with_rates(**rates: str) -> dict[str, Any]:
    """The project's DRF settings with some throttle rates replaced."""
    from django.conf import settings

    merged = {**settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"], **rates}
    return {**settings.REST_FRAMEWORK, "DEFAULT_THROTTLE_RATES": merged}


class ForumThrottleTests(TestCase):
    """Forum requests are rate limited; the rest of the API is untouched."""

    def setUp(self) -> None:
        cache.clear()
        self.client = APIClient()
        self.client.force_authenticate(
            get_user_model().objects.create_user(
                username="forum_reader",
                email="forum_reader@example.com",
                password="forum-test-pass-123",
            )
        )

    def tearDown(self) -> None:
        cache.clear()

    def test_scope_selection(self) -> None:
        from rest_framework.test import APIRequestFactory

        factory = APIRequestFactory()
        forum = "/api/v1/forum/"
        cases = [
            ("get", "boards/", "forum_read"),
            ("get", "notifications/unread-count/", "forum_read"),
            ("get", "search/", "forum_search"),
            ("get", "users/search/", "forum_search"),
            ("post", "boards/general/topics/", "forum_write"),
            ("patch", "posts/1/", "forum_write"),
            ("post", "posts/1/reactions/", "forum_light"),
            ("post", "boards/general/read/", "forum_light"),
            ("post", "images/", "forum_upload"),
            ("post", "posts/1/reports/", "forum_report"),
            ("post", "messages/1/report/", "forum_report"),
            ("post", "users/ada/messages/", "forum_message"),
            ("post", "conversations/1/messages/", "forum_message"),
            ("post", "boards/general/unlock/", "forum_unlock"),
        ]
        for method, path, expected in cases:
            with self.subTest(method=method, path=path):
                request = getattr(factory, method)(f"{forum}{path}")
                self.assertEqual(forum_scope_for(request), expected)
        self.assertIsNone(forum_scope_for(factory.get("/api/v1/auth/user/")))  # type: ignore[arg-type]
        self.assertIsNone(forum_scope_for(factory.get("/no/such/route/")))  # type: ignore[arg-type]

    def test_every_scope_has_a_rate(self) -> None:
        from django.conf import settings

        from apps.forum_host.throttling import ALL_SCOPES, READ_SCOPES, WRITE_SCOPES

        rates = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
        for scope in ALL_SCOPES:
            with self.subTest(scope=scope):
                self.assertIn(scope, rates)
        self.assertLessEqual(
            set(READ_SCOPES.values()) | set(WRITE_SCOPES.values()), set(ALL_SCOPES)
        )

    def test_every_listed_route_exists_in_the_package(self) -> None:
        """A route the package renames must not silently fall back to the
        general write bucket."""
        from wagtail_forum.api import urls as package_urls

        from apps.forum_host.throttling import READ_SCOPES, WRITE_SCOPES

        names = {pattern.name for pattern in package_urls.urlpatterns}
        self.assertLessEqual(set(READ_SCOPES) | set(WRITE_SCOPES), names)

    def test_missing_rate_is_an_error_not_unlimited(self) -> None:
        from django.conf import settings
        from django.core.exceptions import ImproperlyConfigured

        rates = dict(settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"])
        del rates["forum_read"]
        with override_settings(
            REST_FRAMEWORK={**settings.REST_FRAMEWORK, "DEFAULT_THROTTLE_RATES": rates}
        ):
            with self.assertRaises(ImproperlyConfigured):
                self.client.get(BOARDS_URL)

    def test_buckets_are_separate(self) -> None:
        """Using up the search bucket leaves plain reads alone."""
        with override_settings(
            REST_FRAMEWORK=_rest_framework_with_rates(forum_search="1/minute")
        ):
            search = [
                self.client.get("/api/v1/forum/search/?q=python").status_code
                for _ in range(2)
            ]
            read = self.client.get(BOARDS_URL).status_code
        self.assertEqual(search, [200, 429])
        self.assertEqual(read, 200)

    def test_guests_are_limited_by_address(self) -> None:
        guest = APIClient()
        with override_settings(
            REST_FRAMEWORK=_rest_framework_with_rates(forum_read="1/minute")
        ):
            statuses = [guest.get(BOARDS_URL).status_code for _ in range(2)]
            other_address = guest.get(BOARDS_URL, REMOTE_ADDR="203.0.113.9")
        self.assertEqual(statuses, [200, 429])
        self.assertEqual(other_address.status_code, 200)

    def test_forwarded_for_header_cannot_dodge_the_limit(self) -> None:
        """With no trusted proxy (NUM_PROXIES=0) the header is ignored."""
        guest = APIClient()
        rest = {**_rest_framework_with_rates(forum_read="1/minute"), "NUM_PROXIES": 0}
        with override_settings(REST_FRAMEWORK=rest):
            statuses = [
                guest.get(BOARDS_URL, HTTP_X_FORWARDED_FOR=f"198.51.100.{n}").status_code
                for n in range(2)
            ]
        self.assertEqual(statuses, [200, 429])

    def test_forum_reads_are_limited(self) -> None:
        with override_settings(
            REST_FRAMEWORK=_rest_framework_with_rates(forum_read="2/minute")
        ):
            statuses = [self.client.get(BOARDS_URL).status_code for _ in range(3)]
        self.assertEqual(statuses, [200, 200, 429])

    def test_other_api_requests_are_not_limited(self) -> None:
        with override_settings(
            REST_FRAMEWORK=_rest_framework_with_rates(forum_read="1/minute")
        ):
            statuses = {
                self.client.get("/api/v1/auth/user/").status_code for _ in range(4)
            }
        # 200 every time: a real API view outside the forum, never throttled.
        self.assertEqual(statuses, {200})


class ForumPackageFilesTests(TestCase):
    """The installed package carries its templates and static files.

    A build of the package without them (its pyproject.toml once declared no
    package data) still imports and serves the API, so only pages that render
    a package template show the problem. These tests load those pages.
    """

    @classmethod
    def setUpTestData(cls) -> None:
        from io import StringIO

        from django.core.management import call_command

        call_command("create_wagtail_site", stdout=StringIO())
        call_command("seed_default_forum", stdout=StringIO())
        cls.admin = get_user_model().objects.create_superuser(
            username="forum_admin",
            email="forum_admin@example.com",
            password="forum-test-pass-123",
        )

    def test_templates_and_static_files_are_installed(self) -> None:
        from django.contrib.staticfiles import finders
        from django.template.loader import get_template

        for name in (
            "wagtail_forum/forum_index.html",
            "wagtail_forum/admin/forum_structure.html",
            "wagtail_forum/admin/forum_permissions.html",
            "wagtail_forum/email/digest.html",
        ):
            with self.subTest(template=name):
                get_template(name)
        self.assertIsNotNone(finders.find("wagtail_forum/js/forum-structure.js"))

    def test_forum_admin_pages_render(self) -> None:
        from django.urls import reverse
        from wagtail_forum.models import Forum

        board = Forum.objects.filter(forum_type=Forum.FORUM).first()
        self.client.force_login(self.admin)
        for url in (
            reverse("wagtail_forum_forums:index"),
            # The only admin screen for making a board private.
            reverse("wagtail_forum_forums:permissions", args=[board.pk]),
            reverse("wagtail_forum_pending:index"),
        ):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 200)

    def test_admin_home_renders_with_posts_awaiting_moderation(self) -> None:
        """The moderation panel is only drawn when something is pending."""
        from unittest import mock

        self.client.force_login(self.admin)
        with mock.patch(
            "wagtail_forum.wagtail_hooks._pending_moderation_count", return_value=3
        ):
            response = self.client.get("/admin/")
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "/admin/forum/pending/")

    def test_forum_index_page_renders(self) -> None:
        """Without a built React app, /forum/ falls back to the package's page."""
        from unittest import mock

        from django.http import HttpResponse

        # /forum/ normally serves the React app (apps.frontend.views.forum_home_view).
        with mock.patch(
            "apps.frontend.views.built_react_app",
            return_value=HttpResponse(status=503),
        ):
            response = self.client.get("/forum/")
        self.assertEqual(response.status_code, 200)
        self.assertTemplateUsed(response, "wagtail_forum/forum_index.html")
