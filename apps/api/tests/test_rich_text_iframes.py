"""Iframes in rich text the API serves load only allowed video players."""

from django.test import SimpleTestCase

from apps.api.content_serializers.common import is_allowed_iframe_src, sanitize_rich_text


class RichTextIframeTests(SimpleTestCase):
    def test_keeps_allowed_players(self) -> None:
        for src in (
            "https://www.youtube.com/embed/dQw4w9WgXcQ?feature=oembed",
            "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
            "https://player.vimeo.com/video/123456789",
        ):
            with self.subTest(src=src):
                html = sanitize_rich_text(
                    f'<iframe src="{src}" width="560" height="315" allowfullscreen></iframe>'
                )
                self.assertIn(f'src="{src.replace("&", "&amp;")}"', html)
                self.assertIn('width="560"', html)
                self.assertIn("allowfullscreen", html)

    def test_drops_src_that_is_not_an_allowed_player(self) -> None:
        for src in (
            "https://evil.example/phish",
            "http://www.youtube.com/embed/abc",
            "data:text/html,<script>alert(1)</script>",
            "javascript:alert(1)",
            "//www.youtube.com/embed/abc",
            "/embed/abc",
            "https://evil.example/?u=https://www.youtube.com/",
            "https://www.youtube.com.evil.example/embed/abc",
            "https://notwww.youtube.com/embed/abc",
            "https://www.youtube.com@evil.example/embed/abc",
            "https://user@www.youtube.com/embed/abc",
            "https://www.youtube.com:8443/embed/abc",
            "https://www.youtube.com:bad/embed/abc",
            "https://[::1/embed",
        ):
            with self.subTest(src=src):
                self.assertFalse(is_allowed_iframe_src(src))
                html = sanitize_rich_text(f'<iframe src="{src}"></iframe>')
                self.assertNotIn("src=", html)

    def test_host_match_ignores_case(self) -> None:
        self.assertTrue(is_allowed_iframe_src("HTTPS://WWW.YOUTUBE.COM/embed/abc"))

    def test_drops_other_iframe_attributes(self) -> None:
        html = sanitize_rich_text(
            '<iframe src="https://player.vimeo.com/video/1" onload="alert(1)" '
            'srcdoc="&lt;script&gt;alert(1)&lt;/script&gt;" sandbox="allow-scripts"></iframe>'
        )
        self.assertIn('src="https://player.vimeo.com/video/1"', html)
        for attribute in ("onload", "srcdoc", "sandbox"):
            self.assertNotIn(attribute, html)

    def test_images_still_allow_data_urls(self) -> None:
        html = sanitize_rich_text('<img src="data:image/png;base64,AAAA" alt="x">')
        self.assertIn('src="data:image/png;base64,AAAA"', html)
