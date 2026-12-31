"""Lesson videos: the checks on an uploaded film, its picture and its captions.

The files are served from the site's own address under /media/, so each must be
what its name says: a page dressed up as a video would run as the site. The
checks sit on the model's fields, so they hold however a file arrives.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any

from django.core.exceptions import ValidationError
from django.core.files.base import File
from django.core.validators import FileExtensionValidator

MAX_VIDEO_BYTES = 60 * 1024 * 1024
MAX_POSTER_BYTES = 2 * 1024 * 1024
MAX_CAPTIONS_BYTES = 200 * 1024

_VIDEO_TYPES = {"video/mp4", "video/x-m4v"}
_POSTER_TYPES = {"image/jpeg", "image/png", "image/webp"}
# "WEBVTT" alone on the first line, or followed by a space and a comment.
_WEBVTT = re.compile(r"\ufeff?WEBVTT(?:[ \t][^\n]*)?\r?(?:\n|$)")

video_extension = FileExtensionValidator(["mp4"])
poster_extension = FileExtensionValidator(["jpg", "jpeg", "png", "webp"])
captions_extension = FileExtensionValidator(["vtt"])


def check_size(upload: File, limit: int) -> None:
    try:
        size_now = upload.size
    except FileNotFoundError:
        # A saved file is checked again whenever the video is edited.
        raise ValidationError("The file is no longer there. Upload it again.") from None
    if size_now > limit:
        size = f"{limit // (1024 * 1024)} MB" if limit >= 1024 * 1024 else f"{limit // 1024} KB"
        raise ValidationError(f"The file is over {size}.")


def content_type(upload: File) -> str:
    """The type the file's first bytes show, whatever its name says."""
    try:
        import magic

        upload.seek(0)
        head = upload.read(4096)
        upload.seek(0)
        return str(magic.from_buffer(head, mime=True))
    except Exception:
        # ImportError too: python-magic raises it when libmagic is missing.
        raise ValidationError(
            "The file type could not be checked, so the upload was refused."
        ) from None


def validate_video(upload: File) -> None:
    check_size(upload, MAX_VIDEO_BYTES)
    if content_type(upload) not in _VIDEO_TYPES:
        raise ValidationError("This is not an MP4 video.")


def validate_poster(upload: File) -> None:
    check_size(upload, MAX_POSTER_BYTES)
    if content_type(upload) not in _POSTER_TYPES:
        raise ValidationError("This is not a JPEG, PNG or WebP picture.")


def validate_captions(upload: File) -> None:
    check_size(upload, MAX_CAPTIONS_BYTES)
    upload.seek(0)
    raw = upload.read()
    upload.seek(0)
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        raise ValidationError("The captions are not UTF-8 text.") from None
    if not _WEBVTT.match(text) or "-->" not in text:
        raise ValidationError("This is not a WebVTT captions file.")


def video_as_json(video: Any) -> dict[str, Any] | None:
    """What the React player needs of a LessonVideo; None when there is no video."""
    if video is None:
        return None
    return {
        "title": video.title,
        "src": video.video.url,
        "poster": video.poster.url,
        "captions": video.captions.url,
        "transcript": video.transcript_lines(),
    }


def quiz_as_asked(value: Mapping[str, Any]) -> str:
    """A quiz's question and answers as `LessonVideo.asks` holds them: one a line, the right one starred."""
    right = value.get("correct_answer")
    lines = [str(value.get("question") or "")]
    for index, option in enumerate(value.get("options") or []):
        lines.append(f"* {option}" if index == right else str(option))
    return _tidy("\n".join(" ".join(line.split()) for line in lines))


def _tidy(asks: str) -> str:
    """The same words however they were typed: spaces run together, no empty lines."""
    lines = (" ".join(line.split()) for line in asks.splitlines())
    return "\n".join(line for line in lines if line)


def asks_as_quiz(asks: str) -> dict[str, Any] | None:
    """`LessonVideo.asks` read back as a quiz, or None when it isn't one with one right answer."""
    question, *answers = _tidy(asks).split("\n")
    options = [answer.removeprefix("*").strip() for answer in answers]
    right = [index for index, answer in enumerate(answers) if answer.startswith("*")]
    if len(options) < 2 or not all(options) or len(right) != 1:
        return None
    return {"question": question, "options": options, "correct": right[0]}


def film_question(video: Any) -> dict[str, Any] | None:
    """The question a film stops for, or None when it does not stop or asks nothing readable."""
    return None if video.stop_at is None else asks_as_quiz(video.asks)


def practice_film_as_json(video: Any) -> dict[str, Any] | None:
    """What the phone app needs to play a film, stop it and ask its question."""
    question = film_question(video)
    if question is None:
        return None
    return {**_stopping_as_json(video), **question}


def recap_problem(video: Any, last_type: str, last_value: Any) -> str | None:
    """Why this film can't be the recap of a lesson that ends on this card, or None."""
    if video.stop_at is None:
        return "is not a recap: it has no second to stop at"
    if last_type != "quiz" or quiz_as_asked(last_value) != _tidy(video.asks):
        return "asks another question than the lesson's last card"
    return None


def recap_as_json(video: Any, content: Any) -> dict[str, Any] | None:
    """What the React player needs to stop a recap and ask the lesson's last question.

    None once the question no longer matches the film: the lesson then shows the plain
    question, rather than a film that asks one thing beside a card that asks another.
    """
    if video is None or not len(content):
        return None
    last = content[-1]
    if recap_problem(video, last.block_type, last.value) is not None:
        return None
    return _stopping_as_json(video)


def _stopping_as_json(video: Any) -> dict[str, Any]:
    return {
        **(video_as_json(video) or {}),
        "stop_at": float(video.stop_at),
        "ending_transcript": video.ending_transcript_lines(),
        "wrong_hint": video.wrong_hint,
    }
