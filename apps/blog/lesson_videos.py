"""Lesson videos: the checks on an uploaded film, its picture and its captions.

The files are served from the site's own address under /media/, so each must be
what its name says: a page dressed up as a video would run as the site. The
checks sit on the model's fields, so they hold however a file arrives.
"""

from __future__ import annotations

import re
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


def _check_size(upload: File, limit: int) -> None:
    try:
        size_now = upload.size
    except FileNotFoundError:
        # A saved file is checked again whenever the video is edited.
        raise ValidationError("The file is no longer there. Upload it again.") from None
    if size_now > limit:
        size = f"{limit // (1024 * 1024)} MB" if limit >= 1024 * 1024 else f"{limit // 1024} KB"
        raise ValidationError(f"The file is over {size}.")


def _content_type(upload: File) -> str:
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
    _check_size(upload, MAX_VIDEO_BYTES)
    if _content_type(upload) not in _VIDEO_TYPES:
        raise ValidationError("This is not an MP4 video.")


def validate_poster(upload: File) -> None:
    _check_size(upload, MAX_POSTER_BYTES)
    if _content_type(upload) not in _POSTER_TYPES:
        raise ValidationError("This is not a JPEG, PNG or WebP picture.")


def validate_captions(upload: File) -> None:
    _check_size(upload, MAX_CAPTIONS_BYTES)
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
