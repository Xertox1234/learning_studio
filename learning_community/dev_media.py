"""Uploaded files in development, with byte ranges.

Django's own static view sends a whole file whatever was asked. A browser then
can't jump about in a video, and Safari won't play it at all. In production
nginx serves /media/ and answers ranges itself.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from django.http import FileResponse, HttpRequest, HttpResponse
from django.http.response import HttpResponseBase
from django.utils._os import safe_join
from django.views.static import serve

# One range only; anything else gets the whole file, which HTTP allows.
_RANGE = re.compile(r"bytes=(\d*)-(\d*)$")
_CHUNK = 64 * 1024


def _slice(path: Path, start: int, length: int) -> Any:
    with path.open("rb") as file:
        file.seek(start)
        while length > 0 and (chunk := file.read(min(_CHUNK, length))):
            length -= len(chunk)
            yield chunk


def serve_media(request: HttpRequest, path: str, document_root: str) -> HttpResponseBase:
    """`django.views.static.serve`, plus an answer to a request for part of a file."""
    response = serve(request, path, document_root=document_root)
    if not isinstance(response, FileResponse):  # not modified
        return response
    response["Accept-Ranges"] = "bytes"
    if path.endswith(".vtt"):
        response["Content-Type"] = "text/vtt; charset=utf-8"
    asked = _RANGE.match(request.headers.get("Range", ""))
    if asked is None or asked.groups() == ("", ""):
        return response

    file = Path(safe_join(document_root, path))
    size = file.stat().st_size
    first, last = asked.groups()
    if first:
        start, end = int(first), min(int(last), size - 1) if last else size - 1
    else:  # the last so many bytes
        start, end = max(size - int(last), 0), size - 1
    if first and last and int(last) < int(first):  # not a range at all
        return response
    response.close()
    if start > end:
        return HttpResponse(status=416, headers={"Content-Range": f"bytes */{size}"})
    part = FileResponse(
        _slice(file, start, end - start + 1), status=206, content_type=response["Content-Type"]
    )
    part["Accept-Ranges"] = "bytes"
    part["Content-Range"] = f"bytes {start}-{end}/{size}"
    part["Content-Length"] = str(end - start + 1)
    part["Last-Modified"] = response["Last-Modified"]
    return part
