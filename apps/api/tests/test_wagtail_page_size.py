"""The public Wagtail lists bound the page_size a client may ask for."""

from django.test import TestCase
from rest_framework.test import APIClient

# Each list route and its default page size.
LISTS = {
    "/api/v1/blog/": 9,
    "/api/v1/learning/courses/": 12,
    "/api/v1/wagtail/exercises/": 12,
}


class WagtailPageSizeTests(TestCase):
    """Requests are made as a visitor: the routes are public."""

    def setUp(self) -> None:
        self.client = APIClient()

    def assert_page_size(self, url: str, params: dict[str, str], expected: int) -> None:
        with self.subTest(url=url, params=params):
            response = self.client.get(url, params)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["pagination"]["page_size"], expected)

    def test_page_size_in_range_is_used(self) -> None:
        for url in LISTS:
            for value in (1, 5, 100):
                self.assert_page_size(url, {"page_size": str(value)}, value)

    def test_page_size_over_the_maximum_is_clamped(self) -> None:
        for url in LISTS:
            for value in ("101", "1000000"):
                self.assert_page_size(url, {"page_size": value}, 100)

    def test_page_size_below_one_is_clamped(self) -> None:
        for url in LISTS:
            for value in ("0", "-5"):
                self.assert_page_size(url, {"page_size": value}, 1)

    def test_malformed_or_missing_page_size_uses_the_default(self) -> None:
        for url, default in LISTS.items():
            self.assert_page_size(url, {}, default)
            for value in ("abc", "", "2.5"):
                self.assert_page_size(url, {"page_size": value}, default)
