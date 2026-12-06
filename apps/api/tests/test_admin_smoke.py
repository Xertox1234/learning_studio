"""
Smoke test for the Wagtail admin.

The admin sidebar is built from every registered menu item, so a package that
registers one against a missing URL namespace breaks every admin page at once.
"""

from django.contrib.auth import get_user_model
from django.test import TestCase


class WagtailAdminSmokeTests(TestCase):
    """The admin must render for a superuser."""

    def setUp(self) -> None:
        self.admin = get_user_model().objects.create_superuser(
            username="smoke_admin",
            email="smoke_admin@example.com",
            password="smoke-test-pass-123",
        )
        self.client.force_login(self.admin)

    def test_admin_home_renders(self) -> None:
        """GET /admin/ returns 200 (sidebar menu reverses all its URLs)."""
        response = self.client.get("/admin/")
        self.assertEqual(response.status_code, 200)

    def test_page_explorer_renders(self) -> None:
        """GET /admin/pages/ returns 200."""
        response = self.client.get("/admin/pages/", follow=True)
        self.assertEqual(response.status_code, 200)
