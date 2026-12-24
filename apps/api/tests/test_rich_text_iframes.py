"""Rich text the API serves: iframes load only allowed video players, and no
address is a data: URL."""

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


class RichTextDataUrlTests(SimpleTestCase):
    """An SVG in a data: address can draw a fake form, so none is let through."""

    DATA_URLS = (
        "data:image/png;base64,AAAA",
        "data:image/svg+xml,<svg></svg>",
        "DATA:image/png;base64,AAAA",
        "DaTa:text/html,hello",
        "   data:image/png;base64,AAAA",
        # Browsers ignore control characters and decode entities in an address.
        "\t\ndata:image/png;base64,AAAA",
        "\x01data:image/png;base64,AAAA",
        "da\tta:image/png;base64,AAAA",
        "da\nta:image/png;base64,AAAA",
        "&#9;data:image/png;base64,AAAA",
        "&#100;ata:image/png;base64,AAAA",
        "&#x64;ata:image/png;base64,AAAA",
        "data&#58;image/png;base64,AAAA",
    )

    def test_drops_data_urls_from_images(self) -> None:
        for src in self.DATA_URLS:
            with self.subTest(src=src):
                html = sanitize_rich_text(f'<img src="{src}" alt="x">')
                self.assertEqual(html, '<img alt="x">')

    def test_drops_data_urls_from_links(self) -> None:
        for href in self.DATA_URLS:
            with self.subTest(href=href):
                html = sanitize_rich_text(f'<a href="{href}">link</a>')
                self.assertEqual(html, "<a>link</a>")

    def test_keeps_ordinary_images(self) -> None:
        for src in ("https://example.com/a.png", "/media/images/a.png"):
            with self.subTest(src=src):
                html = f'<img src="{src}" alt="x">'
                self.assertEqual(sanitize_rich_text(html), html)

    def test_keeps_ordinary_links(self) -> None:
        for href in ("https://example.com/", "/courses/", "#part", "mailto:a@example.com"):
            with self.subTest(href=href):
                html = f'<a href="{href}">link</a>'
                self.assertEqual(sanitize_rich_text(html), html)
