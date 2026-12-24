"""The blog's own rules: what its listing shows, and what became of its embed block."""

from __future__ import annotations

import json
from datetime import date
from importlib import import_module
from typing import Any

from django.db import connection
from django.db.migrations.loader import MigrationLoader
from django.test import RequestFactory, TestCase
from wagtail.models import Page, PageViewRestriction

from apps.blog.models import BlogIndexPage, BlogPage


class BlogPagesCase(TestCase):
    def setUp(self) -> None:
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        self.index: BlogIndexPage = root.add_child(instance=BlogIndexPage(title="Blog", slug="b"))

    def post(self, slug: str) -> BlogPage:
        page: BlogPage = self.index.add_child(
            instance=BlogPage(title=slug, slug=slug, date=date(2026, 12, 1), intro="x")
        )
        return page


class BlogIndexListingTests(BlogPagesCase):
    def test_a_post_behind_a_login_is_not_listed(self) -> None:
        self.post("open")
        PageViewRestriction.objects.create(
            page=self.post("members"), restriction_type=PageViewRestriction.LOGIN
        )
        context = self.index.get_context(RequestFactory().get("/blog/"))
        self.assertEqual([page.slug for page in context["blogpages"]], ["open"])


class EmbedBlockMigrationTests(BlogPagesCase):
    """Migration 0026 keeps what an embed block held, as links or as plain text."""

    BODY = [
        {"type": "heading", "value": "Watch", "id": "1"},
        {
            "type": "embed",
            "value": '<script src="https://evil.example/x.js"></script>'
            '<iframe src="https://www.youtube.com/embed/abc?a=1&amp;b=2"></iframe>',
            "id": "2",
        },
        {"type": "embed", "value": '<a href="javascript:alert(1)">x</a>', "id": "3"},
        {"type": "embed", "value": "https://youtu.be/abc", "id": "4"},
        {"type": "embed", "value": " ", "id": "5"},
    ]
    KEPT = [
        {"type": "heading", "value": "Watch", "id": "1"},
        {
            "type": "paragraph",
            "value": '<p><a href="https://www.youtube.com/embed/abc?a=1&amp;b=2">'
            "https://www.youtube.com/embed/abc?a=1&amp;b=2</a></p>",
            "id": "2",
        },
        {
            "type": "paragraph",
            "value": "<p>&lt;a href=&quot;javascript:alert(1)&quot;&gt;x&lt;/a&gt;</p>",
            "id": "3",
        },
        {"type": "paragraph", "value": "<p>https://youtu.be/abc</p>", "id": "4"},
    ]

    def stored_body(self, page: BlogPage) -> Any:
        with connection.cursor() as cursor:
            cursor.execute("SELECT body FROM blog_blogpage WHERE page_ptr_id = %s", [page.pk])
            raw = cursor.fetchone()[0]
        return json.loads(raw) if isinstance(raw, str) else raw

    def test_embeds_become_paragraphs_in_the_page_and_its_revisions(self) -> None:
        page = self.post("video")
        revision = page.save_revision()
        revision.content["body"] = json.dumps(self.BODY)
        revision.save()
        with connection.cursor() as cursor:
            cursor.execute(
                "UPDATE blog_blogpage SET body = %s WHERE page_ptr_id = %s",
                [json.dumps(self.BODY), page.pk],
            )

        migration = import_module("apps.blog.migrations.0026_remove_blog_embed_block").Migration
        before = MigrationLoader(connection).project_state(("blog", "0025_course_welcome"))
        migration.operations[0].code(before.apps, None)

        self.assertEqual(self.stored_body(page), self.KEPT)
        revision.refresh_from_db()
        self.assertEqual(json.loads(revision.content["body"]), self.KEPT)
