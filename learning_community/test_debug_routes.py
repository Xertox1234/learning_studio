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
        self.assertContains(response, "Coding Exercises")  # the navbar's Practice menu
        self.assertNotContains(response, "Exercise Interface")
