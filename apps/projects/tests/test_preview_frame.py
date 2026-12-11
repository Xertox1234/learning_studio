import ast
from pathlib import Path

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

    @override_settings(CONTENT_SECURITY_POLICY_REPORT_ONLY=production_policy([]))
    def test_no_report_only_header_under_a_report_only_site_policy(self) -> None:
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
            *production_samesite_values(),
        ):
            self.assertIn(value, ("Lax", "Strict"))


def production_samesite_values() -> list[object]:
    """The SameSite values production.py sets, read from its source without loading it.

    Loading the production settings would need its environment; parsing finds every
    top-level assignment to a *_SAMESITE name, and any AUTH_COOKIE_SAMESITE key it
    gives SIMPLE_JWT.
    """
    path = Path(settings.BASE_DIR) / "learning_community" / "settings" / "production.py"
    tree = ast.parse(path.read_text())
    found: dict[str, object] = {}
    for node in tree.body:
        if not isinstance(node, ast.Assign):
            continue
        for target in node.targets:
            if isinstance(target, ast.Name) and target.id.endswith("_SAMESITE"):
                found[target.id] = ast.literal_eval(node.value)
            if isinstance(target, ast.Name) and target.id == "SIMPLE_JWT":
                assert isinstance(node.value, ast.Dict)
                for key, value in zip(node.value.keys, node.value.values):
                    if isinstance(key, ast.Constant) and key.value == "AUTH_COOKIE_SAMESITE":
                        found[key.value] = ast.literal_eval(value)
    # production.py sets these two itself; if one disappears, this test must be looked at again.
    assert {"SESSION_COOKIE_SAMESITE", "CSRF_COOKIE_SAMESITE"} <= set(found), found
    return list(found.values())
