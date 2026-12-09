from django.conf import settings
from django.test import TestCase, override_settings

from apps.projects.views import PREVIEW_CSP
from learning_community.settings.content_security_policy import production_policy

CSP = "Content-Security-Policy"
CSP_REPORT_ONLY = "Content-Security-Policy-Report-Only"


class PreviewFrameTests(TestCase):
    def check_headers(self) -> None:
        response = self.client.get("/preview-frame/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response[CSP], PREVIEW_CSP)
        self.assertEqual(
            [name for name in response.headers if name.lower() == CSP.lower()],
            [CSP],
        )
        self.assertNotIn(CSP_REPORT_ONLY, response)
        directives = {
            part.split(" ", 1)[0]: part.split(" ", 1)[1:] for part in response[CSP].split("; ")
        }
        self.assertEqual(set(directives["sandbox"][0].split()), {"allow-scripts", "allow-forms"})
        self.assertIn("frame-ancestors 'self'", response[CSP])
        self.assertEqual(response["X-Frame-Options"], "SAMEORIGIN")

    def test_headers(self) -> None:
        self.check_headers()

    @override_settings(CONTENT_SECURITY_POLICY=production_policy([]))
    def test_headers_under_the_site_policy(self) -> None:
        self.check_headers()

    def test_body_ignores_the_query_string(self) -> None:
        plain = self.client.get("/preview-frame/")
        probe = "<script>x</script>"
        with_query = self.client.get("/preview-frame/", {"html": probe})
        self.assertEqual(plain.content, with_query.content)
        self.assertNotIn(b"<script>x", with_query.content)
        self.assertNotIn(b"html=", with_query.content)

    def test_no_cookie_is_set(self) -> None:
        response = self.client.get("/preview-frame/")
        self.assertEqual(len(response.cookies), 0)

    def test_auth_cookies_are_not_sent_cross_site(self) -> None:
        """The preview frame depends on this.

        Learner code runs in an opaque-origin frame, so its requests to this
        site are cross-site. SameSite Lax or Strict keeps the browser from
        attaching the auth cookies to them. See "Isolation" in
        docs/superpowers/specs/2026-12-08-project-workspace-design.md.
        """
        for value in (
            settings.SIMPLE_JWT["AUTH_COOKIE_SAMESITE"],
            settings.SESSION_COOKIE_SAMESITE,
            settings.CSRF_COOKIE_SAMESITE,
        ):
            self.assertIn(value, ("Lax", "Strict"))
