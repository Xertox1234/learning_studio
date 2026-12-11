"""The old editor test pages are no longer served."""

from django.test import TestCase


class DebugPagesRemovedTests(TestCase):
    """The test pages are gone and the pages that linked to them still render."""

    def test_debug_pages_are_not_found(self) -> None:
        for url in ("/test-editor/", "/test-exercise/", "/simple-test/"):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 404)

    def test_page_with_the_old_navbar_still_renders(self) -> None:
        response = self.client.get("/accounts/login/")
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "bi-puzzle me-1")  # the navbar's Exercises link
        self.assertNotContains(response, "Exercise Interface")

    def test_account_pages_link_nowhere_dead(self) -> None:
        """The old sign-in shell offered "Need Help?", which led to "#"."""
        for url in ("/accounts/login/", "/accounts/password/reset/"):
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, 200)
                self.assertNotContains(response, 'href="#"')
                self.assertNotContains(response, "Need Help?")
