"""
Performance Integration Test.

Validates performance fixes including:
- Query count optimization
- Wagtail API N+1 prevention
"""

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

User = get_user_model()


@override_settings(DEBUG=True)  # Required for query logging
class PerformanceIntegrationTest(TestCase):
    """Validate performance fixes (N+1 query prevention)."""

    def setUp(self):
        """Set up test data."""
        # Create test user for posts
        self.user = User.objects.create_user(
            username="testuser", email="test@example.com", password="testpass123"
        )

    def test_wagtail_blog_query_count(self):
        """
        Wagtail blog listing should use optimized queries.

        Validates fix for #025 - N+1 Query Storm.
        """
        try:
            from wagtail.models import Page, Site

            from apps.blog.models import BlogCategory, BlogPage, HomePage

            # Create root and home page
            root_page = Page.objects.filter(depth=1).first()
            if not root_page:
                root_page = Page.add_root(title="Root", slug="root")

            site, created = Site.objects.get_or_create(
                is_default_site=True, defaults={"hostname": "localhost", "root_page": root_page}
            )

            home_page = root_page.add_child(
                instance=HomePage(
                    title="Test Home",
                    slug="test-home",  # "home" is taken by Wagtail's default welcome page
                )
            )

            # Create categories
            categories = []
            for i in range(3):
                category = BlogCategory.objects.create(name=f"Category {i}", slug=f"category-{i}")
                categories.append(category)

            # Create 50 blog posts with categories and tags
            for i in range(50):
                blog_page = home_page.add_child(
                    instance=BlogPage(
                        title=f"Blog Post {i}",
                        slug=f"blog-post-{i}",
                        intro=f"Intro for post {i}",
                        body=[("paragraph", f"<p>Content for post {i}</p>")],
                        date=timezone.now().date(),
                    )
                )

                # Add categories
                blog_page.categories.add(categories[i % 3])
                blog_page.save_revision().publish()

            # Test query count for blog listing
            with CaptureQueriesContext(connection) as ctx:
                response = self.client.get("/api/v1/blog/")

            query_count = len(ctx.captured_queries)
            self.assertEqual(response.status_code, 200)

            # Should use prefetch_related to prevent N+1
            # Expected: ~5-12 queries (base query + prefetches)
            # NOT: 50+ queries (one per blog post for categories)
            self.assertLessEqual(
                query_count, 15, f"Too many queries: {query_count}. Likely N+1 issue."
            )

        except ImportError:
            self.skipTest("Wagtail models not available")

    def test_wagtail_courses_query_count(self):
        """
        Wagtail course listing should use optimized queries.

        Validates fix for #025 - N+1 Query Storm.
        """
        try:
            from wagtail.models import Page, Site

            from apps.blog.models import CoursePage, HomePage

            # Create root and home page
            root_page = Page.objects.filter(depth=1).first()
            if not root_page:
                root_page = Page.add_root(title="Root", slug="root")

            site, created = Site.objects.get_or_create(
                is_default_site=True, defaults={"hostname": "localhost", "root_page": root_page}
            )

            home_page = root_page.add_child(
                instance=HomePage(
                    title="Test Home",
                    slug="test-home",  # "home" is taken by Wagtail's default welcome page
                )
            )

            # Create 30 courses
            for i in range(30):
                course_page = home_page.add_child(
                    instance=CoursePage(
                        title=f"Course {i}",
                        slug=f"course-{i}",
                        course_code=f"COURSE-{i}",
                        short_description=f"Course {i} in brief",
                        detailed_description=f"<p>Course {i} in detail</p>",
                    )
                )
                course_page.save_revision().publish()

            # Test query count for course listing
            with CaptureQueriesContext(connection) as ctx:
                response = self.client.get("/api/v1/learning/courses/")

            query_count = len(ctx.captured_queries)
            self.assertEqual(response.status_code, 200)

            # Should use select_related/prefetch_related
            # Expected: ~5-12 queries
            # NOT: 30+ queries
            self.assertLessEqual(
                query_count, 15, f"Too many queries: {query_count}. Likely N+1 issue."
            )

        except ImportError:
            self.skipTest("Wagtail models not available")
