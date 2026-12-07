"""The tap_build_code lesson block and how the API serializes it."""

from __future__ import annotations

from typing import Any

from django.test import RequestFactory, SimpleTestCase

from apps.api.content_serializers.streamfield import serialize_streamfield
from apps.blog.models import LessonPage


def _content(blocks: list[dict[str, Any]]) -> Any:
    """A LessonPage.content StreamValue built from raw block data, no database needed."""
    stream_block = LessonPage._meta.get_field("content").stream_block
    return stream_block.to_python(blocks)


class TapBuildBlockTests(SimpleTestCase):
    def setUp(self) -> None:
        self.request = RequestFactory().get("/")

    def test_json_fields_are_parsed(self) -> None:
        content = _content(
            [
                {
                    "type": "tap_build_code",
                    "value": {
                        "title": "Loop header",
                        "language": "python",
                        "template": "for {{SLOT_1}}:\n    print(i)",
                        "solutions": '{"1": ["i", " in ", "range(3)"]}',
                        "distractors": '[" of "]',
                        "explanation": "range(3) gives 0, 1 and 2.",
                    },
                }
            ]
        )

        [entry] = serialize_streamfield(content, self.request)

        self.assertEqual(entry["type"], "tap_build_code")
        self.assertEqual(
            entry["value"],
            {
                "title": "Loop header",
                "language": "python",
                "template": "for {{SLOT_1}}:\n    print(i)",
                "solutions": {"1": ["i", " in ", "range(3)"]},
                "distractors": [" of "],
                "explanation": "range(3) gives 0, 1 and 2.",
                "expected_output": "",
            },
        )

    def test_invalid_or_missing_json_falls_back(self) -> None:
        content = _content(
            [
                {
                    "type": "tap_build_code",
                    "value": {
                        "template": "{{SLOT_1}}",
                        "solutions": '{"1": ["x"]}',
                        "distractors": "[not json",
                    },
                }
            ]
        )

        [entry] = serialize_streamfield(content, self.request)

        self.assertEqual(entry["value"]["distractors"], [])
        self.assertEqual(entry["value"]["language"], "python")
        self.assertEqual(entry["value"]["explanation"], "")

    def test_tokens_keep_their_spaces(self) -> None:
        content = _content(
            [
                {
                    "type": "tap_build_code",
                    "value": {"template": "a{{SLOT_1}}b", "solutions": '{"1": [" in "]}'},
                }
            ]
        )

        [entry] = serialize_streamfield(content, self.request)

        self.assertEqual(entry["value"]["solutions"], {"1": [" in "]})


class ExpectedOutputTests(SimpleTestCase):
    def test_expected_output_is_passed_through(self) -> None:
        request = RequestFactory().get("/")
        bases = {
            "fill_blank_code": {"template": "print({{BLANK_1}})", "solutions": '{"1": "3"}'},
            "multiple_choice_code": {
                "template": "print({{CHOICE_1}})",
                "solutions": '{"1": "3"}',
                "choices": '{"1": ["3", "4"]}',
            },
            "tap_build_code": {"template": "print({{SLOT_1}})", "solutions": '{"1": ["3"]}'},
        }
        for btype, base in bases.items():
            with self.subTest(block=btype):
                content = _content(
                    [
                        {"type": btype, "value": {**base, "expected_output": "3\n"}},
                        {"type": btype, "value": base},
                    ]
                )

                with_output, without = serialize_streamfield(content, request)

                self.assertEqual(with_output["value"]["expected_output"], "3\n")
                self.assertEqual(without["value"]["expected_output"], "")
