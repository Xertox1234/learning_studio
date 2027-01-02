"""Join a practice session's script, a folder in git, with its recordings and save it.

The recordings are a folder for each character, ``<who>/<any name>.mp3``, because two may say
the same words. Each has a ``.json`` of the same name holding its ``text``, ``duration`` and
``mouth``; a line finds its recording by its words. Everything is checked before anything is
saved.
"""

from __future__ import annotations

import copy
from collections.abc import Callable
from pathlib import Path
from typing import Any

from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db import transaction
from django.db.models import Max

from apps.blog.course_import.files import Problem
from apps.blog.course_import.importer import ImportProblems
from apps.blog.course_import.voices import recordings, store_file
from apps.blog.lesson_voices import sound_problem, validate_recording
from apps.blog.models import PracticeSession
from apps.blog.practice_sessions import SCRIPT_FILE, lines_of, pictures_of, read_script, spoken

FOLDER = "practice_sessions"


def _unusable(sound: Path, timings: dict[str, Any]) -> str | None:
    problem = sound_problem(timings.get("duration"), timings.get("mouth"))
    if problem:
        return f"The recording can't be used: {problem}."
    try:
        validate_recording(ContentFile(sound.read_bytes(), name=sound.name))
    except ValidationError as error:
        return " ".join(error.messages)
    return None


def load_session(
    folder: Path, recorded: Path, *, dry_run: bool = False
) -> tuple[PracticeSession, int]:
    """Save a session, or its new script. Returns it and the number of its lines.

    A new one goes last and is not in use. Raises ``ImportProblems``, with nothing saved,
    when anything is wrong. Safe to repeat.
    """
    folder = folder.resolve()
    script, problems = read_script(folder)
    if problems:
        raise ImportProblems(problems)
    script = copy.deepcopy(script)
    lines = list(lines_of(script))
    by_words = {who: recordings(recorded / who, problems) for who in sorted({w for w, _ in lines})}

    found: list[tuple[dict[str, Any], Path]] = []
    checked: set[Path] = set()
    for who, line in lines:
        words = spoken(line["say"])
        if words not in by_words[who]:
            if (recorded / who).is_dir():  # else that is the one problem to mention
                why = f"there is no recording of {words!r} by {who}"
                problems.append(Problem(f"{folder.name}/{SCRIPT_FILE}", "", why))
            continue
        sound, timings = by_words[who][words]
        if sound not in checked:
            checked.add(sound)
            unusable = _unusable(sound, timings)
            if unusable:
                problems.append(Problem(f"{who}/{sound.name}", "", unusable))
        line["duration"], line["mouth"] = timings.get("duration"), timings.get("mouth")
        found.append((line, sound))
    if problems:
        raise ImportProblems(problems)
    if dry_run:
        return PracticeSession(slug=folder.name, title=script["title"]), len(lines)

    for line, sound in found:
        line["audio"] = store_file(sound, FOLDER)
    script["pictures"] = {path.name: store_file(path, FOLDER) for path in pictures_of(folder)}
    with transaction.atomic():
        last = PracticeSession.objects.aggregate(last=Max("position"))["last"] or 0
        changes = {"title": script["title"], "script": script}
        session, _created = PracticeSession.objects.update_or_create(
            slug=folder.name,
            defaults=changes,
            create_defaults={**changes, "position": last + 1, "in_use": False},
        )
    return session, len(lines)


def session_as_json(session: PracticeSession, absolute: Callable[[str], str]) -> dict[str, Any]:
    """The script as the player reads it: each file by its full address."""

    def addressed(value: Any) -> Any:
        if isinstance(value, list):
            return [addressed(item) for item in value]
        if not isinstance(value, dict):
            return value
        return {
            key: (
                absolute(default_storage.url(item))
                if key == "audio"
                # Long lists of numbers, with no file in them.
                else item if key == "mouth" else addressed(item)
            )
            for key, item in value.items()
        }

    script: dict[str, Any] = addressed(session.script)
    script["pictures"] = {
        name: absolute(default_storage.url(file)) for name, file in script["pictures"].items()
    }
    return script
