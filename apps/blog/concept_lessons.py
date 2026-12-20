"""Concept lessons: explainers built with the Visualize skill, shown as concept cards.

A lesson arrives as one self-contained HTML file. It is stored in the database,
not under MEDIA_ROOT, because a file there would be served from the site's own
origin with no sandbox. Only `concept_frame` in apps/blog/views.py serves it,
under CONCEPT_FRAME_CSP. Design: docs/superpowers/specs/2026-12-20-concept-cards-design.md.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any

from django import forms
from wagtail.admin.forms import WagtailAdminModelForm

MAX_LESSON_BYTES = 5 * 1024 * 1024

# The Visualize build writes its configuration as `const STUDIO_CONFIG = {...}`.
# The last one wins, as in the skill's own reader (src/contracts/embedded.mjs).
_CONFIG_MARK = re.compile(r"(?:^|<script>|\n)\s*const\s+STUDIO_CONFIG\s*=\s*")


class LessonFileError(ValueError):
    """The upload is not a lesson file this site can show."""


@dataclass(frozen=True)
class ParsedLesson:
    html: str
    transcript: str


def _step_text(step: dict[str, Any]) -> str:
    title = str(step.get("title") or step.get("tab") or "").strip()
    narration = re.sub(r"\s+", " ", str(step.get("narration") or "")).strip()
    if title and narration:
        return f"{title}. {narration}"
    return title or narration


def parse_lesson_html(raw: bytes) -> ParsedLesson:
    """Check an uploaded lesson file and read its transcript. Raises LessonFileError."""
    if len(raw) > MAX_LESSON_BYTES:
        raise LessonFileError(f"The file is over {MAX_LESSON_BYTES // (1024 * 1024)} MB.")
    try:
        html = raw.decode("utf-8")
    except UnicodeDecodeError as error:
        raise LessonFileError("The file is not UTF-8 text.") from error
    marks = list(_CONFIG_MARK.finditer(html))
    if not marks:
        raise LessonFileError("This is not a Visualize lesson: it has no STUDIO_CONFIG.")
    start = marks[-1].end()
    try:
        config, _ = json.JSONDecoder().raw_decode(html, start)
    except json.JSONDecodeError as error:
        raise LessonFileError("The lesson's STUDIO_CONFIG is not valid JSON.") from error
    steps = config.get("steps") if isinstance(config, dict) else None
    if not isinstance(steps, list) or not steps or not all(isinstance(s, dict) for s in steps):
        raise LessonFileError("The lesson has no steps.")
    lines = [text for text in (_step_text(step) for step in steps) if text]
    return ParsedLesson(html=html, transcript="\n\n".join(lines))


def transcript_lines(transcript: str) -> list[str]:
    """The transcript as one line per step."""
    return [line.strip() for line in transcript.split("\n\n") if line.strip()]


class ConceptLessonForm(WagtailAdminModelForm):
    """Adds the file upload; the HTML and transcript are taken from it, never typed."""

    lesson_file = forms.FileField(
        required=False,
        help_text="The lesson's built HTML file from the Visualize skill (at most 5 MB).",
    )

    def clean_lesson_file(self) -> ParsedLesson | None:
        upload = self.cleaned_data.get("lesson_file")
        if not upload:
            if not getattr(self.instance, "html", ""):
                raise forms.ValidationError("Upload the lesson's HTML file.")
            return None
        if upload.size > MAX_LESSON_BYTES:
            raise forms.ValidationError("The file is over 5 MB.")
        try:
            return parse_lesson_html(upload.read())
        except LessonFileError as error:
            raise forms.ValidationError(str(error)) from error

    def save(self, commit: bool = True) -> Any:
        parsed = self.cleaned_data.get("lesson_file")
        if isinstance(parsed, ParsedLesson):
            self.instance.html = parsed.html
            self.instance.transcript = parsed.transcript
        return super().save(commit=commit)
