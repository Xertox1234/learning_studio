"""Tests for the production Content Security Policy."""

import re
from pathlib import Path

from django.conf import settings
from django.test import SimpleTestCase

from apps.api.content_serializers.common import ALLOWED_IFRAME_HOSTS
from learning_community.settings.content_security_policy import (
    CDN_SCRIPTS,
    CDN_STYLESHEETS,
    production_policy,
)

BASE_TEMPLATE = Path(settings.BASE_DIR) / "templates" / "base" / "base.html"


class ProductionPolicyTests(SimpleTestCase):
    def setUp(self) -> None:
        self.directives = production_policy(["https://app.example.com"])["DIRECTIVES"]

    def test_script_src_allows_no_inline_code_or_eval(self) -> None:
        # The regression guard: one policy covers the pages that render
        # user-written HTML, so it must never run inline script.
        for keyword in ("'unsafe-inline'", "'unsafe-hashes'", "'unsafe-eval'"):
            self.assertNotIn(keyword, self.directives["script-src"])
            self.assertNotIn(keyword, self.directives["default-src"])

    def test_cdn_sources_are_files_not_whole_hosts(self) -> None:
        # jsdelivr and unpkg serve any npm package: a bare host would let
        # injected markup load any script from them.
        for directive in ("script-src", "style-src", "font-src"):
            for source in self.directives[directive]:
                if "jsdelivr" in source or "unpkg" in source:
                    self.assertRegex(source, r"^https://[^/]+/.+")

    def test_base_template_scripts_and_stylesheets_are_allowed(self) -> None:
        # Every outside script and stylesheet templates/base/base.html loads
        # is listed, so the blog and account pages are not left unstyled.
        html = BASE_TEMPLATE.read_text()
        scripts = re.findall(r'<script src="(https://[^"]+)"', html)
        stylesheets = re.findall(r'<link[^>]*href="(https://[^"]+\.css)"', html)
        self.assertTrue(scripts and stylesheets)
        for url in scripts:
            self.assertIn(url, CDN_SCRIPTS)
            self.assertIn(url, self.directives["script-src"])
        for url in stylesheets:
            self.assertIn(url, CDN_STYLESHEETS)
            self.assertIn(url, self.directives["style-src"])

    def test_icon_fonts_are_allowed(self) -> None:
        self.assertIn(
            "https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/fonts/",
            self.directives["font-src"],
        )

    def test_frame_src_matches_the_rich_text_iframe_hosts(self) -> None:
        # The API's sanitiser keeps iframes for these hosts; the CSP must let
        # the same players load, and no others.
        allowed = {f"https://{host}" for host in ALLOWED_IFRAME_HOSTS}
        self.assertEqual(set(self.directives["frame-src"]) - {"'self'"}, allowed)

    def test_connect_src_adds_the_given_origins(self) -> None:
        self.assertEqual(self.directives["connect-src"], ("'self'", "https://app.example.com"))
