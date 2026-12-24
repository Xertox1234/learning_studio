"""The public content routes leave out restricted pages and deleted accounts."""

from __future__ import annotations

import datetime
from typing import Any

from django.contrib.auth import get_user_model
from django.test import TestCase
from wagtail.models import Page, PageViewRestriction, Site

from apps.blog.models import BlogCategory, BlogIndexPage, BlogPage, HomePage, LearningIndexPage

User = get_user_model()


def restrict(page: Page) -> None:
    PageViewRestriction.objects.create(page=page, restriction_type=PageViewRestriction.LOGIN)


class PublicContentRouteTests(TestCase):

    def setUp(self) -> None:
        self.home = Site.objects.get(is_default_site=True).root_page
        self.author = User.objects.create_user(
            username="writer",
            email="writer@example.com",
            password="testpass123",
            first_name="Ada",
            last_name="Writer",
        )
        self.category = BlogCategory.objects.create(name="Loops", slug="loops")
        self.index = self.home.add_child(instance=BlogIndexPage(title="Blog", slug="blog"))
        self.post = self.add_post("first")

    def add_post(self, slug: str) -> BlogPage:
        post: BlogPage = self.index.add_child(
            instance=BlogPage(
                title=slug,
                slug=slug,
                intro="i",
                date=datetime.date(2026, 12, 1),
                author=self.author,
            )
        )
        post.categories.add(self.category)
        post.save()
        return post

    def get(self, path: str) -> Any:
        response = self.client.get(f"/api/v1/{path}")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def authors(self) -> list[Any]:
        return [self.get("blog/")["posts"][0]["author"], self.get("blog/first/")["author"]]

    def test_a_post_names_its_author(self) -> None:
        expected = {"username": "writer", "display_name": "Ada Writer"}
        self.assertEqual(self.authors(), [expected, expected])

    def test_a_soft_deleted_author_is_not_named(self) -> None:
        self.author.is_deleted = True
        self.author.save(update_fields=["is_deleted"])
        self.assertEqual(self.authors(), [None, None])

    def test_category_counts_leave_out_restricted_and_draft_posts(self) -> None:
        restrict(self.add_post("members-only"))
        self.add_post("draft").unpublish()
        BlogCategory.objects.create(name="Empty", slug="empty")
        counts = {c["slug"]: c["post_count"] for c in self.get("blog/categories/")["categories"]}
        self.assertEqual(counts["loops"], 1)
        self.assertEqual(counts["empty"], 0)

    def test_a_restricted_home_page_is_not_served(self) -> None:
        HomePage.objects.all().delete()
        root = Page.objects.get(depth=1)
        page = root.add_child(instance=HomePage(title="Private", slug="private", hero_title="P"))
        self.assertEqual(self.get("wagtail/homepage/")["title"], "Private")
        restrict(page)
        self.assertEqual(self.get("wagtail/homepage/")["title"], "Learning Studio")

    def test_a_restricted_learning_index_is_not_served(self) -> None:
        LearningIndexPage.objects.all().delete()
        page = self.home.add_child(instance=LearningIndexPage(title="Learn", slug="learn-private"))
        self.assertEqual(self.get("learning/")["title"], "Learn")
        restrict(page)
        self.assertEqual(self.client.get("/api/v1/learning/").status_code, 404)
