"""Tests for the production Content Security Policy."""

import re
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.template.loader import render_to_string
from django.test import RequestFactory, SimpleTestCase, TestCase

from apps.api.content_serializers.common import ALLOWED_IFRAME_HOSTS
from learning_community.settings.content_security_policy import (
    CDN_SCRIPTS,
    CDN_STYLESHEETS,
    production_policy,
)

TEMPLATES = Path(settings.BASE_DIR) / "templates"
BASE_TEMPLATE = TEMPLATES / "base" / "base.html"

# The server-rendered pages production serves: the layout and its includes,
# the Wagtail home and blog pages, and the allauth account pages.
SERVED_TEMPLATES = sorted(
    [
        BASE_TEMPLATE,
        TEMPLATES / "base" / "navbar.html",
        TEMPLATES / "base" / "footer.html",
        *(TEMPLATES / "blog").glob("*.html"),
        *(TEMPLATES / "account").rglob("*.html"),
    ]
)
INLINE_SCRIPT = re.compile(r"<script\b(?![^>]*\bsrc=)[^>]*>", re.IGNORECASE)
HANDLER_ATTRIBUTE = re.compile(r"\son[a-z]+\s*=", re.IGNORECASE)


class MediaOriginTests(SimpleTestCase):
    HOST = "https://media.example.com"

    def test_only_pictures_and_media_load_from_the_media_host(self) -> None:
        directives = production_policy([], media_origin=self.HOST)["DIRECTIVES"]
        allowing = {name for name, sources in directives.items() if self.HOST in sources}
        self.assertEqual(allowing, {"img-src", "media-src"})

    def test_media_is_the_sites_own_without_one(self) -> None:
        self.assertEqual(production_policy([])["DIRECTIVES"]["media-src"], ("'self'",))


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

    def test_served_templates_have_no_inline_script(self) -> None:
        # The policy blocks inline script, on* attributes and javascript:
        # links, so any left in these templates silently does nothing in
        # production. Behaviour goes in static/js files instead.
        self.assertGreater(len(SERVED_TEMPLATES), 10)
        for template in SERVED_TEMPLATES:
            html = template.read_text()
            name = template.relative_to(TEMPLATES)
            with self.subTest(template=str(name)):
                self.assertEqual(INLINE_SCRIPT.findall(html), [])
                self.assertEqual(HANDLER_ATTRIBUTE.findall(html), [])
                self.assertNotIn("javascript:", html.lower())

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


class BaseTemplateUserIdTests(TestCase):
    """base.html hands the user id to badge-celebrations.js in a data attribute."""

    def render_for(self, user: object) -> str:
        request = RequestFactory().get("/")
        request.user = user
        return render_to_string("base/base.html", {"user": user}, request=request)

    def test_signed_in_user_id_is_on_the_body(self) -> None:
        user = get_user_model().objects.create_user(username="cspuser", email="cspuser@example.com")
        html = self.render_for(user)
        self.assertIn(f'data-user-id="{user.pk}"', html)
        self.assertIn("js/badge-celebrations.js", html)

    def test_anonymous_page_has_no_user_id(self) -> None:
        html = self.render_for(AnonymousUser())
        self.assertNotIn("data-user-id", html)
        self.assertNotIn("js/badge-celebrations.js", html)
