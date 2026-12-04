"""Tests for the views that serve the React app."""

from django.test import TestCase, override_settings


class AuthPageTests(TestCase):
    """/login/ and /register/ serve the current app, not the 2025 webpack bundle."""

    def test_auth_pages_serve_the_vite_build(self) -> None:
        for path in ('/login/', '/register/'):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                html = response.content.decode()
                self.assertIn('react/assets/', html)
                self.assertNotIn('react-app.bundle.js', html)

    @override_settings(DEBUG=True)
    def test_auth_pages_serve_the_build_in_development_too(self) -> None:
        response = self.client.get('/login/?next=/courses')
        self.assertEqual(response.status_code, 200)
        self.assertIn('react/assets/', response.content.decode())
