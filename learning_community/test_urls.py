"""Tests for project-level URL routes."""

from django.test import TestCase
from django.urls import reverse


class WagtailAiCatalogTests(TestCase):
    """The admin sign-in page loads wagtail_ai's translation catalogue."""

    def test_public_route_matches_the_path_wagtail_ai_links_to(self) -> None:
        self.assertEqual(
            reverse("wagtail_ai:javascript_catalog"),
            reverse("wagtail_ai_javascript_catalog_public"),
        )

    def test_catalogue_is_served_without_a_login(self) -> None:
        response = self.client.get(reverse("wagtail_ai:javascript_catalog"))

        self.assertEqual(response.status_code, 200)
        self.assertIn("javascript", response["Content-Type"])

    def test_admin_still_requires_a_login(self) -> None:
        response = self.client.get(reverse("wagtailadmin_home"))

        self.assertEqual(response.status_code, 302)
        self.assertIn(reverse("wagtailadmin_login"), response["Location"])
