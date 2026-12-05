"""Tests for the views that serve the React app."""

from django.test import TestCase, override_settings


class ReactFallbackTests(TestCase):
    """An address only React knows is served the app, not a 404."""

    def test_browser_request_for_a_react_route_gets_the_app(self) -> None:
        response = self.client.get('/dashboard', headers={'Accept': 'text/html'})
        self.assertEqual(response.status_code, 200)
        self.assertIn('Accept', response['Vary'])
        self.assertIn('react/assets/', response.content.decode())

    @override_settings(DEBUG=True)
    def test_react_route_gets_the_app_in_development_too(self) -> None:
        response = self.client.get('/courses/', headers={'Accept': 'text/html'})
        self.assertEqual(response.status_code, 200)
        self.assertIn('react/assets/', response.content.decode())

    def test_unknown_api_path_stays_a_404(self) -> None:
        response = self.client.get('/api/v1/no-such-thing/', headers={'Accept': 'text/html'})
        self.assertEqual(response.status_code, 404)

    def test_request_that_does_not_want_html_stays_a_404(self) -> None:
        response = self.client.get('/dashboard/', headers={'Accept': 'application/json'})
        self.assertEqual(response.status_code, 404)

    def test_address_outside_the_react_routes_stays_a_404(self) -> None:
        for path in ('/wp-login.php', '/no-such-page/'):
            with self.subTest(path=path):
                response = self.client.get(path, headers={'Accept': 'text/html'})
                self.assertEqual(response.status_code, 404)

    def test_wagtail_redirect_wins_over_the_react_app(self) -> None:
        from wagtail.contrib.redirects.models import Redirect

        Redirect.objects.create(old_path='/courses/old-course', redirect_link='/courses/new-course/')
        response = self.client.get('/courses/old-course/', headers={'Accept': 'text/html'})
        self.assertEqual(response.status_code, 301)
        self.assertEqual(response['Location'], '/courses/new-course/')

    def test_django_playground_page_renders(self) -> None:
        # Its navigation bar linked to routes that no longer exist.
        self.assertEqual(self.client.get('/playground/').status_code, 200)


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


class ForumHomeTests(TestCase):
    """/forum/ is the React forum, although a Wagtail page holds that address."""

    @classmethod
    def setUpTestData(cls) -> None:
        from io import StringIO

        from django.core.management import call_command

        # With no Forum page, Wagtail answers 404 and the fallback middleware
        # serves the app anyway: these tests need the page to mean anything.
        call_command('create_wagtail_site', stdout=StringIO())
        call_command('seed_default_forum', stdout=StringIO())

    def test_forum_home_serves_the_react_app(self) -> None:
        response = self.client.get('/forum/')
        self.assertEqual(response.status_code, 200)
        self.assertIn('react/assets/', response.content.decode())
        self.assertTemplateNotUsed(response, 'wagtail_forum/forum_index.html')

    @override_settings(DEBUG=True)
    def test_forum_home_serves_the_app_in_development_too(self) -> None:
        response = self.client.get('/forum/')
        self.assertIn('react/assets/', response.content.decode())

    def test_other_methods_still_reach_wagtail(self) -> None:
        response = self.client.post('/forum/')
        self.assertNotIn('react/assets/', response.content.decode())

    def test_forum_address_without_the_slash_reaches_the_app(self) -> None:
        response = self.client.get('/forum', headers={'Accept': 'text/html'}, follow=True)
        self.assertEqual(response.status_code, 200)
        self.assertIn('react/assets/', response.content.decode())
