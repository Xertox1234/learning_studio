"""An editor's search title reaches the React app, which shows it in the browser tab."""

from __future__ import annotations

from datetime import date

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient
from wagtail.models import Page

from apps.blog.models import BlogIndexPage, BlogPage, CoursePage, SkillLevel


class SeoTitleInApiTests(TestCase):
    post: BlogPage
    course: CoursePage

    @classmethod
    def setUpTestData(cls) -> None:
        root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
        blog = root.add_child(instance=BlogIndexPage(title="Blog", slug="blog-seo-title"))
        cls.post = blog.add_child(
            instance=BlogPage(
                title="Loops, slowly",
                slug="loops-seo-title",
                date=date(2026, 12, 1),
                intro="What a loop does.",
                seo_title="Loops for beginners",
            )
        )
        owner = get_user_model().objects.create_user(
            username="seo-author", email="seo-author@example.com", password="testpass123"
        )
        skill = SkillLevel.objects.create(name="Beginner", slug="beginner-seo-title", order=1)
        cls.course = root.add_child(
            instance=CoursePage(
                title="Course",
                slug="course-seo-title",
                course_code="SEO",
                short_description="s",
                detailed_description="d",
                difficulty_level="beginner",
                estimated_duration=1,
                is_free=True,
                instructor=owner,
                skill_level=skill,
                seo_title="Start coding",
            )
        )

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)

    def test_blog_post_carries_the_search_title(self) -> None:
        response = APIClient().get("/api/v1/blog/loops-seo-title/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["seo_title"], "Loops for beginners")

    def test_course_carries_the_search_title(self) -> None:
        response = APIClient().get("/api/v1/learning/courses/course-seo-title/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["seo_title"], "Start coding")

    def test_an_unset_search_title_is_empty(self) -> None:
        self.post.seo_title = ""
        self.post.save()
        response = APIClient().get("/api/v1/blog/loops-seo-title/")
        self.assertEqual(response.data["seo_title"], "")
