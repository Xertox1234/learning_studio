"""Practice sessions: "three quick jobs" in the phone app, each a script in git.

A session is a folder of ``content/practice/``: ``session.json`` and the small pictures its
page shows. ``read_script`` finds everything that is wrong with one. The player
(``frontend/src/practice/``) checks nothing: it trusts what has passed here. The format is
explained in ``content/practice/README.md``, and ``frontend/src/practice/script.ts`` has it
as types.
"""

from __future__ import annotations

import re
from collections.abc import Iterator
from pathlib import Path
from typing import Any

from apps.blog.course_import.files import SLUG_RE, Fields, FileProblems, Problem, load

Script = dict[str, Any]
Line = dict[str, Any]

SCRIPT_FILE = "session.json"
FORMAT = 1
PARTS = 3
# Each character asks one kind of question, so a learner knows what is coming from who appears.
ASKED_BY = {"put": "alto", "call": "orb", "find": "shard", "match": "joe"}
TUTORS = frozenset(ASKED_BY.values())
# The faces and gestures the 3D characters have (frontend/src/components/tutor/).
MOODS = frozenset(
    "neutral happy glance joy wink surprised thinking worried sad angry sleepy love starstruck "
    "dizzy error loading speaking alert warning success heart question".split()
)
GESTURES = frozenset(
    "wave think point nod happy_hop turn_point_up no cheer spin boost".split()  # not 'idle'
)

# What fits above the page on a phone. Tags to be tapped need taller lines.
MAX_LINES = 6
MAX_LINES_TO_TAP = 5
MAX_PICTURE_BYTES = 200_000

TAG_RE = re.compile(r"<[^>]*>")
COLOUR_RE = re.compile(r"#[0-9a-fA-F]{6}")
SHAPE_RE = re.compile(r"[MmLlHhVvCcSsQqTtAaZz0-9 ,.\-]+")
# The page has a policy of its own that fetches nothing else; this says so before it is tried.
# A backslash could spell any of these another way.
UNSAFE_CSS = ("<", "\\", "@import", "url(", "image-set(", "src(")


def spoken(say: str) -> str:
    """The words of a line as they are said: without the stars that mark the bright ones."""
    return say.replace("*", "")


def code_after(code: list[str], steps: list[dict[str, Any]]) -> list[str]:
    """The code once these steps have been played. ``codeAfter`` in script.ts is the same."""
    code = list(code)
    for step in steps:
        for effect in step.get("does", []):
            if "code" in effect:
                code = list(effect["code"])
            elif "type" in effect:
                code[effect["type"] : effect["type"] + 1] = [effect["text"]]
    return code


def question_code(part: dict[str, Any]) -> list[str]:
    """The code that is in the panel while the part's question is asked."""
    if part["kind"] == "call":
        return list(part["run"])
    return code_after(part["start"], part["before"])


def lines_of(script: Script) -> Iterator[tuple[str, Line]]:
    """Every line of a script that has passed ``read_script``, with who says it."""

    def said(line: Line) -> tuple[str, Line]:
        return line.get("who", who), line

    who = ""
    for part in script["parts"]:
        who = part["who"]
        yield from (said(step["line"]) for step in part["before"] if "line" in step)
        yield said(part["ask"])
        if part["kind"] == "put":
            yield from (said(piece["reply"]) for piece in part["pieces"])
            yield said(part["again"])
        elif part["kind"] == "call":
            yield from (said(part[key]) for key in ("go", "knew", "found"))
            yield from (said(page["made"]["reply"]) for page in part["pages"] if "made" in page)
        elif part["kind"] == "find":
            yield from (said(wrong["reply"]) for wrong in part["wrong"])
            yield said(part["found"])
        else:
            yield from (said(line) for line in part["misplaced"].values())
            yield said(part["right"])
        yield from (said(step["line"]) for step in part["after"] if "line" in step)
    yield said(script["end"]["all"])
    yield said(script["end"]["some"])


def _is_number(value: Any) -> bool:
    return type(value) is int and value >= 0  # not isinstance: True is an int


class _Reader:
    """Reads one script, noting every problem. What it returns is None where it was wrong."""

    def __init__(self, errors: FileProblems) -> None:
        self.errors = errors

    def fields(self, value: Any, allowed: str, where: str) -> Fields | None:
        if not isinstance(value, dict):
            self.errors.add("must be an object", where)
            return None
        return Fields(value, set(allowed.split()), self.errors, where)

    def number(self, fields: Fields, key: str, below: int) -> int | None:
        value = fields.data.get(key)
        if type(value) is int and 0 <= value < below:
            return value
        self.errors.add(f"{key!r} must be a number from 0 to {below - 1}", fields.where)
        return None

    def code(self, value: Any, key: str, where: str, most: int = MAX_LINES) -> list[str] | None:
        if not isinstance(value, list) or not value or not all(isinstance(v, str) for v in value):
            self.errors.add(f"{key!r} must be a list of lines of code", where)
            return None
        if any("\n" in line for line in value):
            self.errors.add(f"{key!r}: a line of code can't hold a new line", where)
        if len(value) > most:
            self.errors.add(f"{key!r} has {len(value)} lines; at most {most} lines fit", where)
        return value

    def line(self, value: Any, where: str) -> str | None:
        """One spoken line. Returns its words as they are said."""
        fields = self.fields(value, "say mood gesture who", where)
        if fields is None:
            return None
        say = fields.text("say")
        if say.count("*") % 2:
            self.errors.add("a star in 'say' has no other to close it", where)
        for key, names in (("mood", MOODS), ("gesture", GESTURES), ("who", TUTORS)):
            if key in fields.data and not (
                isinstance(fields.data[key], str) and fields.data[key] in names
            ):
                self.errors.add(f"{key!r} must be one of {', '.join(sorted(names))}", where)
        return spoken(say)

    def fresh(self, fields: Fields, code: list[str] | None) -> None:
        """[line, the new piece in it]"""
        value = fields.data.get("fresh")
        if (
            not isinstance(value, list)
            or len(value) != 2
            or not _is_number(value[0])
            or not isinstance(value[1], str)
            or not value[1]
        ):
            self.errors.add("'fresh' must be a line and the new piece in it", fields.where)
        elif code is not None and (value[0] >= len(code) or value[1] not in code[value[0]]):
            self.errors.add(f"'fresh': {value[1]!r} is not in line {value[0]}", fields.where)

    # --- What happens before and after a question

    def steps(self, fields: Fields, key: str, code: list[str] | None) -> list[str] | None:
        """Plays the steps on this code and returns what it has become, if that is known."""
        for number, raw in enumerate(fields.items(key), start=1):
            where = f"{fields.where}, {key} {number}"
            step = self.fields(raw, "line does", where)
            if step is None:
                continue
            if not step.data:
                self.errors.add("a step needs a 'line', 'does' or both", where)
            if "line" in step.data:
                self.line(step.data["line"], where)
            for effect in step.items("does") if "does" in step.data else []:
                code = self.effect(effect, where, code)
        return code

    def effect(self, value: Any, where: str, code: list[str] | None) -> list[str] | None:
        keys = set(value) if isinstance(value, dict) else set()
        if keys == {"code"}:
            return self.code(value["code"], "code", where)
        if keys == {"type", "text"}:
            return self.typed(value, where, code)
        if keys in ({"link", "to"}, {"link", "to", "piece"}):
            self.link(value, where, code)
        elif keys == {"draw"} and isinstance(value["draw"], str) and value["draw"]:
            if not re.fullmatch(r"[a-z][a-z0-9]*", value["draw"]):
                self.errors.add("'draw' must be the name of an element, such as s", where)
        elif not (
            (keys == {"sway"} and value["sway"] is True)
            or (keys == {"light"} and value["light"] in ("down", "up"))
        ):
            self.errors.add(f"{value!r} is not an effect the player knows", where)
        return code

    def typed(self, value: dict[str, Any], where: str, code: list[str] | None) -> list[str] | None:
        at, text = value["type"], value["text"]
        if not isinstance(text, str) or not text or "\n" in text:
            self.errors.add("'text' must be one line of code", where)
            return None
        if not _is_number(at):
            self.errors.add("'type' must be the number of a line", where)
            return None
        if code is None:
            return None
        if at > len(code):
            self.errors.add(f"'type': there is no line {at}, and it is not the next one", where)
            return code
        if at == MAX_LINES:
            self.errors.add(f"'type': at most {MAX_LINES} lines fit", where)
        return code_after(code, [{"does": [value]}])

    def link(self, value: dict[str, Any], where: str, code: list[str] | None) -> None:
        at, piece = value["link"], value.get("piece", "")
        if not isinstance(value["to"], str) or not value["to"].strip():
            self.errors.add("'to' must be words on the page", where)
        if not isinstance(piece, str) or not _is_number(at):
            self.errors.add("'link' must be the number of a line, and 'piece' some of it", where)
        elif code is not None and at >= len(code):
            self.errors.add(f"'link': there is no line {at}", where)
        elif code is not None and piece not in code[at]:
            self.errors.add(f"'link': {piece!r} is not in line {at}", where)

    # --- The four kinds of question

    def different(self, replies: list[str | None], where: str) -> None:
        """Each wrong answer is explained in words of its own."""
        words = [reply for reply in replies if reply]
        if len(set(words)) < len(words):
            self.errors.add("two answers get the same words; each needs its own", where)

    def put(self, part: Fields, code: list[str] | None) -> None:
        at = part.data.get("at")
        if not isinstance(at, list) or len(at) != 2 or not all(map(_is_number, at)):
            self.errors.add("'at' must be a line and a character", part.where)
        elif code is not None and (at[0] >= len(code) or at[1] > len(code[at[0]])):
            self.errors.add(f"'at': there is no such place in {code!r}", part.where)
        pieces, replies = [], []
        raw_pieces = part.items("pieces")
        if not 2 <= len(raw_pieces) <= 4:
            self.errors.add("'pieces' must be two to four", part.where)
        for number, raw in enumerate(raw_pieces):
            piece = self.fields(raw, "code reply to", f"{part.where}, piece {number}")
            if piece is None:
                continue
            pieces.append(piece.text("code"))
            piece.text("to")
            replies.append(self.line(piece.data.get("reply"), f"{piece.where}, reply"))
        if len(set(pieces)) < len(pieces):
            self.errors.add("two pieces are the same", part.where)
        self.different(replies, part.where)
        self.number(part, "right", max(len(raw_pieces), 1))
        self.line(part.data.get("again"), f"{part.where}, again")

    def call(self, part: Fields, _code: list[str] | None) -> None:
        run = self.code(part.data.get("run"), "run", part.where)
        self.fresh(part, run)
        part.text("to")
        for key in ("go", "knew", "found"):
            self.line(part.data.get(key), f"{part.where}, {key}")
        raw_pages = part.items("pages")
        if len(raw_pages) != 3:
            self.errors.add("'pages' must be three", part.where)
        right = self.number(part, "right", max(len(raw_pages), 1))
        shown, replies = [], []
        for number, raw in enumerate(raw_pages):
            page = self.fields(raw, "code label made", f"{part.where}, page {number}")
            if page is None:
                continue
            shown.append(page.text("code"))
            page.text("label")
            if number == right and "made" in page.data:
                self.errors.add("is the right one, so it has no 'made'", page.where)
            elif number != right and "made" not in page.data:
                self.errors.add("is wrong, so it needs 'made'", page.where)
            elif "made" in page.data:
                replies.append(self.made(page, run))
        if len(set(shown)) < len(shown):
            self.errors.add("two pages are the same", part.where)
        self.different(replies, part.where)

    def made(self, page: Fields, run: list[str] | None) -> str | None:
        """The code that would have made this wrong page, and what is said about it."""
        made = self.fields(page.data["made"], "by fresh reply", f"{page.where}, made")
        if made is None:
            return None
        by = self.code(made.data.get("by"), "by", made.where)
        if by is not None and by == run:
            self.errors.add("'by' is the same as 'run'", made.where)
        self.fresh(made, by)
        return self.line(made.data.get("reply"), f"{made.where}, reply")

    def find(self, part: Fields, code: list[str] | None) -> None:
        fixed = self.code(part.data.get("fixed"), "fixed", part.where, MAX_LINES_TO_TAP)
        self.line(part.data.get("found"), f"{part.where}, found")
        if code is not None and len(code) > MAX_LINES_TO_TAP:
            self.errors.add(f"at most {MAX_LINES_TO_TAP} lines can be tapped", part.where)
        if code is not None and code == fixed:
            self.errors.add("'fixed' is the same as what is broken", part.where)
        tags = {
            (number, index): tag
            for number, line in enumerate(code or [])
            for index, tag in enumerate(TAG_RE.findall(line))
        }
        right = self.tag(part.data.get("right"), tags)
        if code is not None and right is None:
            self.errors.add("'right' must be a line and which tag on it", part.where)
        taken = {right}
        replies = []
        for number, raw in enumerate(part.items("wrong")):
            wrong = self.fields(raw, "at reply", f"{part.where}, wrong {number}")
            if wrong is None:
                continue
            replies.append(self.line(wrong.data.get("reply"), f"{wrong.where}, reply"))
            self.places(wrong, tags if code is not None else None, taken)
        self.different(replies, part.where)
        if right is None:
            return
        for place, tag in tags.items():
            if place not in taken:
                self.errors.add(f"there is no reply for {tag} on line {place[0]}", part.where)

    def tag(self, value: Any, tags: dict[tuple[int, int], str]) -> tuple[int, int] | None:
        if isinstance(value, list) and len(value) == 2 and all(map(_is_number, value)):
            place = (value[0], value[1])
            return place if place in tags else None
        return None

    def places(
        self, wrong: Fields, tags: dict[tuple[int, int], str] | None, taken: set[Any]
    ) -> None:
        """The tags one reply is for: [line, which tag, the words on the page it lights up]."""
        names = set()
        for value in wrong.items("at"):
            to = value[2] if isinstance(value, list) and len(value) == 3 else None
            if not isinstance(to, str) or not to.strip():
                self.errors.add("'at' must hold a line, which tag, and words to light", wrong.where)
                continue
            if tags is None:
                continue
            place = self.tag(value[:2], tags)
            if place is None:
                self.errors.add(f"'at': there is no tag {value[:2]}", wrong.where)
            elif place in taken:
                self.errors.add(f"{tags[place]} at {value[:2]} has a reply already", wrong.where)
            else:
                taken.add(place)
                names.add(re.sub(r"[</>]|\s.*", "", tags[place]))
        if len(names) > 1:
            self.errors.add("only the same tag may share a reply", wrong.where)

    def match(self, part: Fields, code: list[str] | None) -> None:
        wanted = self.code(part.data.get("wanted"), "wanted", part.where)
        self.line(part.data.get("right"), f"{part.where}, right")
        misplaced = part.data.get("misplaced")
        if not isinstance(misplaced, dict):
            self.errors.add("'misplaced' must be an object", part.where)
            return
        self.different(
            [
                self.line(line, f"{part.where}, misplaced {number}")
                for number, line in misplaced.items()
            ],
            part.where,
        )
        if wanted is None:
            return
        # The last line is never the first one out of place, so words for it would not be heard.
        numbers = [str(number) for number in range(len(wanted))]
        if set(misplaced) not in (set(numbers), set(numbers[:-1])):
            self.errors.add(
                "'misplaced' needs words for each line of 'wanted' but the last", part.where
            )
        if code is not None and (code == wanted or sorted(code) != sorted(wanted)):
            self.errors.add("the lines must be those of 'wanted', in another order", part.where)

    # --- The whole

    OWN_FIELDS = {
        "put": "at pieces right again",
        "call": "run fresh pages right go knew found to",
        "find": "right found fixed wrong",
        "match": "wanted misplaced right",
    }

    def part(self, value: Any, where: str, asked: set[str]) -> None:
        kind = value.get("kind") if isinstance(value, dict) else None
        if not isinstance(kind, str) or kind not in ASKED_BY:
            self.errors.add(f"'kind' must be one of {', '.join(ASKED_BY)}", where)
            return
        part = self.fields(value, f"who kind start before ask after {self.OWN_FIELDS[kind]}", where)
        if part is None:
            return
        if kind in asked:
            self.errors.add(f"another part already asks {kind!r}", where)
        asked.add(kind)
        if part.data.get("who") != ASKED_BY[kind]:
            self.errors.add(f"{kind!r} is asked by {ASKED_BY[kind]}", where)
        code = self.steps(part, "before", self.code(part.data.get("start"), "start", where))
        self.line(part.data.get("ask"), f"{where}, ask")
        getattr(self, kind)(part, code)
        self.steps(part, "after", self.done(part.data))

    def done(self, part: dict[str, Any]) -> list[str] | None:
        """The code once the part's question is answered, where that is written out whole."""
        code = part.get({"call": "run", "find": "fixed", "match": "wanted"}.get(part["kind"], ""))
        if isinstance(code, list) and all(isinstance(line, str) for line in code):
            return code
        return None

    def look(self, value: Any, pictures: Path) -> None:
        look = self.fields(value, "sky sill shape frame page", "look")
        if look is None:
            return
        for key, count in (("sky", 3), ("sill", 2)):
            colours = look.items(key)
            if len(colours) != count or not all(map(self.is_colour, colours)):
                self.errors.add(f"{key!r} must be {count} colours, #rrggbb", "look")
        if look.data.get("frame") not in ("wood", "none"):
            self.errors.add("'frame' must be wood or none", "look")
        page = look.text("page").lower()
        if any(words in page for words in UNSAFE_CSS):
            self.errors.add(f"'page' can't have {' '.join(UNSAFE_CSS)}", "look")
        drawn = isinstance(look.data.get("shape"), dict) and "path" in look.data["shape"]
        shape = self.fields(
            look.data.get("shape"), "path fill glow" if drawn else "picture glow", "look, shape"
        )
        if shape is None:
            return
        for key in ("fill", "glow") if drawn else ("glow",):
            if not self.is_colour(shape.data.get(key)):
                self.errors.add(f"{key!r} must be a colour, #rrggbb", shape.where)
        if drawn:
            path = shape.data["path"]
            if not isinstance(path, str) or not SHAPE_RE.fullmatch(path):
                self.errors.add("'path' must be an SVG path and nothing else", shape.where)
            return
        name = shape.text("picture")
        if name and ("/" in name or not (pictures / name).is_file()):
            self.errors.add(f"there is no picture {name!r}", shape.where)

    def is_colour(self, value: Any) -> bool:
        return isinstance(value, str) and COLOUR_RE.fullmatch(value) is not None

    def script(self, data: Script, pictures: Path) -> None:
        whole = Fields(data, {"format", "title", "intro", "look", "parts", "end"}, self.errors)
        if data.get("format") != FORMAT:
            self.errors.add(f"'format' must be {FORMAT}")
        whole.text("title", max_length=60)
        whole.text("intro", max_length=120)
        self.look(data.get("look"), pictures)
        parts = whole.items("parts")
        if len(parts) != PARTS:
            self.errors.add("a session has three parts")
        asked: set[str] = set()
        for number, part in enumerate(parts, start=1):
            self.part(part, f"part {number}", asked)
        end = self.fields(data.get("end"), "all some", "end")
        if end is not None:
            self.line(end.data.get("all"), "end, all")
            self.line(end.data.get("some"), "end, some")


def pictures_of(folder: Path) -> list[Path]:
    """The pictures the session's page can show, by name."""
    pictures = folder / "pictures"
    if not pictures.is_dir():
        return []
    return [path for path in sorted(pictures.iterdir()) if not path.name.startswith(".")]


def _check_picture(path: Path, errors: FileProblems) -> None:
    if not path.is_file():
        errors.add("only pictures belong in this folder")
        return
    if path.stat().st_size > MAX_PICTURE_BYTES:
        errors.add(f"is over {MAX_PICTURE_BYTES // 1000} KB")
    with path.open("rb") as file:
        head = file.read(12)
    webp = head[:4] == b"RIFF" and head[8:] == b"WEBP"
    if not (webp or head.startswith((b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff"))):
        errors.add("must be a WebP, PNG or JPEG picture")


def read_script(folder: Path) -> tuple[Script, list[Problem]]:
    """The script in this folder and everything that is wrong with it, writing nothing.

    The script is only worth using when there are no problems.
    """
    problems: list[Problem] = []
    errors = FileProblems(f"{folder.name}/{SCRIPT_FILE}", problems)
    if not SLUG_RE.match(folder.name) or len(folder.name) > 50:
        errors.add("the folder's name must be up to 50 letters, numbers, - and _ only")
    data, _digest = load(folder / SCRIPT_FILE, SCRIPT_FILE, errors)
    if data is None:
        return {}, problems
    _Reader(errors).script(data, folder / "pictures")
    for path in pictures_of(folder):
        _check_picture(path, FileProblems(f"{folder.name}/pictures/{path.name}", problems))
    return data, problems
