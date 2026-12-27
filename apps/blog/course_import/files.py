"""Read a course folder of JSON files into typed specs, writing nothing.

``read_course`` returns the course spec, the lesson specs and a list of every
problem found, so an author sees them all in one pass. Later steps build pages
from the specs.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Iterator
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

from wagtail import blocks

from apps.blog.models import CoursePage, LessonPage
from apps.users.models import UserProfile

SLUG_RE = re.compile(r"^[-a-zA-Z0-9_]+$")
LESSON_FILE_RE = re.compile(r"^(\d+)-(.+)\.json$")

# Fields a block stores as JSON text; the files hold them as real JSON.
JSON_TEXT_FIELDS = frozenset(
    {"solutions", "alternative_solutions", "ai_hints", "choices", "ai_explanations", "distractors"}
)

# The placeholder each puzzle card fills, written as the app reads it (puzzle/parse.ts).
PLACEHOLDER_KINDS = {
    "fill_blank_code": "BLANK",
    "multiple_choice_code": "CHOICE",
    "tap_build_code": "SLOT",
}

# The extra a welcome screen may have beside its words; at most one.
WELCOME_EXTRAS = ("pictures", "example", "chapters", "points", "people")
MAX_WELCOME_SCREENS = 8
MAX_PARAGRAPH = 400
CHARACTER_IDS = tuple(value for value, _name in UserProfile.TUTOR_CHOICES)

# What one item of these lists is called in a problem's place, such as "card 3".
ITEM_NOUNS = {
    "cards": "card",
    "chapters": "chapter",
    "skills": "skill",
    "welcome": "welcome screen",
    "points": "point",
    "people": "person",
}
NUL = "\x00"

# What JavaScript's trim() takes off. Python's strip() differs: it keeps U+FEFF and
# takes off some control characters.
JS_WHITESPACE = (
    "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a"
    "\u2028\u2029\u202f\u205f\u3000\ufeff"
)

ALLOWED_TAGS = frozenset({"p", "h2", "h3", "b", "i", "code", "ul", "ol", "li", "a"})
EXTERNAL_HREF = re.compile(r"^https?://\S+$", re.IGNORECASE)


@dataclass(frozen=True)
class Problem:
    path: str
    where: str
    message: str

    def __str__(self) -> str:
        if not self.where:
            return f"{self.path}: {self.message}"
        return f"{self.path}: {self.where}: {self.message}"


@dataclass
class SkillSpec:
    slug: str
    name: str
    description: str


@dataclass
class ChapterSpec:
    key: str
    title: str
    description: str
    skills: list[SkillSpec]
    end_video: str = ""


@dataclass
class CourseSpec:
    slug: str
    course_code: str
    title: str
    short_description: str
    detailed_description: str
    difficulty_level: str
    estimated_duration: str
    is_free: bool
    chapters: list[ChapterSpec]
    welcome: list[dict[str, Any]]
    source_hash: str


@dataclass
class LessonSpec:
    source: str
    number: int
    slug: str
    title: str
    intro: str
    chapter: str
    is_chapter_quiz: bool
    estimated_duration: str
    cards: list[dict[str, Any]]
    source_hash: str
    intro_video: str = ""
    voice: str = ""
    recap_video: str = ""


class _RichTextChecker(HTMLParser):
    """Collects what in a piece of rich text is outside the allowed subset."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.problems: list[str] = []
        self._open: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag not in ALLOWED_TAGS:
            self.problems.append(f"<{tag}> is not allowed in rich text")
            return
        for name, value in attrs:
            if tag == "a" and name == "href":
                if not EXTERNAL_HREF.match((value or "").strip()):
                    self.problems.append(
                        f"<a href={value!r}> must be an external http:// or https:// link"
                    )
            else:
                self.problems.append(f"<{tag}> may not have a {name} attribute")
        self._open.append(tag)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.problems.append(f"<{tag}/> is not allowed in rich text")

    def handle_endtag(self, tag: str) -> None:
        if tag not in ALLOWED_TAGS:
            return  # its opening tag was already reported
        if tag in self._open:
            while self._open and self._open.pop() != tag:
                pass
        else:
            self.problems.append(f"</{tag}> has no matching opening tag")

    def handle_comment(self, data: str) -> None:
        self.problems.append("HTML comments are not allowed in rich text")

    def handle_decl(self, decl: str) -> None:
        self.problems.append("declarations are not allowed in rich text")

    def handle_pi(self, data: str) -> None:
        self.problems.append("processing instructions are not allowed in rich text")

    def finish(self) -> list[str]:
        self.close()
        for tag in self._open:
            self.problems.append(f"<{tag}> is never closed")
        return self.problems


def rich_text_problems(html: str) -> list[str]:
    checker = _RichTextChecker()
    checker.feed(html)
    return checker.finish()


class FileProblems:
    """Problems of one file, with the path and card position filled in."""

    def __init__(self, path: str, sink: list[Problem]) -> None:
        self.path = path
        self.sink = sink
        self.count = 0

    def add(self, message: str, where: str = "") -> None:
        self.count += 1
        self.sink.append(Problem(self.path, where, message))


def lesson_content_blocks() -> dict[str, blocks.Block]:
    stream_block: blocks.StreamBlock = LessonPage.content.field.stream_block
    return dict(stream_block.child_blocks)


def _check_rich_text(value: Any, where: str, label: str, errors: FileProblems) -> None:
    if not isinstance(value, str):
        errors.add(f"{label} must be text", where)
        return
    for message in rich_text_problems(value):
        errors.add(f"{label}: {message}", where)


def _walk_value(
    block: blocks.Block, value: Any, where: str, label: str, errors: FileProblems
) -> Any:
    """Check a card value against its block and return it ready for the stream."""
    if isinstance(block, blocks.RichTextBlock):
        _check_rich_text(value, where, label, errors)
    elif isinstance(block, blocks.StructBlock):
        if not isinstance(value, dict):
            errors.add(f"{label} must be an object", where)
            return value
        return _walk_struct(block, value, where, label, errors)
    elif isinstance(block, blocks.ListBlock):
        if not isinstance(value, list):
            errors.add(f"{label} must be a list", where)
            return value
        return [
            _walk_value(block.child_block, item, where, f"{label}[{index}]", errors)
            for index, item in enumerate(value)
        ]
    return value


def _walk_struct(
    block: blocks.StructBlock,
    fields: dict[str, Any],
    where: str,
    label: str,
    errors: FileProblems,
) -> dict[str, Any]:
    prefix = f"{label}." if label else ""
    result: dict[str, Any] = {}
    for key, value in fields.items():
        child = block.child_blocks.get(key)
        if child is None:
            errors.add(f"unknown field {prefix}{key!r}", where)
            continue
        if key in JSON_TEXT_FIELDS and not isinstance(value, str):
            value = json.dumps(value, ensure_ascii=False)
        result[key] = _walk_value(child, value, where, f"{prefix}{key}", errors)
    return result


def _parsed(value: Any) -> Any:
    """A JSON text field as real JSON; text that is not JSON stays as it is."""
    if isinstance(value, str):
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            pass
    return value


def app_text(value: Any) -> str:
    """A JSON value as the app turns it into text, JavaScript's ``String(value)``."""
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        return ",".join("" if item is None else app_text(item) for item in value)
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return json.dumps(value)


def app_list(value: Any) -> list[str]:
    """One value or a list of them as text, as ``asList`` in puzzle/parse.ts reads it."""
    if value is None or value == "":
        return []
    items = value if isinstance(value, list) else [value]
    return [app_text(item) for item in items if item is not None]


def _by_blank_number(
    fields: dict[str, Any], key: str, where: str, errors: FileProblems
) -> dict[str, Any] | None:
    """A puzzle field keyed by blank number, also when written as JSON text.

    None when it is missing or empty, which block validation reports, or when it
    is not an object, which is reported here.
    """
    value = fields.get(key, "")
    if value == "":
        return None
    value = _parsed(value)
    if not isinstance(value, dict):
        errors.add(f"{key!r} must be an object keyed by blank number", where)
        return None
    return value


def placeholder_numbers(card_type: str, template: str) -> list[str]:
    """The numbers of a puzzle's placeholders as written, each once, in order of first use.

    The app looks them up as text, so "01" is not "1".
    """
    kind = PLACEHOLDER_KINDS[card_type]
    return list(dict.fromkeys(re.findall(r"\{\{" + kind + r"_([0-9]+)\}\}", template)))


def stray_placeholders(card_type: str, template: str) -> list[str]:
    """Each different ``{{...}}`` that is not one of the puzzle's own blanks.

    The app refuses the puzzle for the first of them (``strayPlaceholder`` in
    puzzle/parse.ts), code that really uses ``{{`` included.
    """
    kind = PLACEHOLDER_KINDS[card_type]
    template = re.sub(r"\r\n?", "\n", template)
    # A newline in each gap's place, so the braces around a gap can't join up into a new "{{".
    rest = re.sub(r"\{\{" + kind + r"_[0-9]+\}\}", "\n", template)
    return list(dict.fromkeys(re.findall(r"\{\{[^\n}]{0,40}\}{0,2}", rest)))


def lookalike_pieces(
    card_type: str, numbers: list[str], solutions: Any, choices: Any, distractors: Any
) -> list[str]:
    """Pairs of different pieces that the app's bank would show with the same label.

    Each pair is ready for a message, such as ``" in " and "in"``. The app refuses
    the puzzle for the first (``lookalikes`` in puzzle/parse.ts). Only the pieces
    it would put in the bank count, and typed blanks have none.
    """
    pieces: list[str] = []
    if card_type == "multiple_choice_code" and isinstance(choices, dict):
        pieces = [piece for number in numbers for piece in app_list(choices.get(number))]
    elif card_type == "tap_build_code":
        if isinstance(solutions, dict):
            pieces = [piece for number in numbers for piece in app_list(solutions.get(number))]
        if isinstance(distractors, list):
            pieces += app_list(distractors)
    first: dict[str, str] = {}
    pairs: list[str] = []
    for piece in dict.fromkeys(pieces):
        label = piece.strip(JS_WHITESPACE)
        if not label:
            continue  # an empty piece is a problem of its own
        seen = first.setdefault(label, piece)
        if seen != piece:
            pairs.append(
                f"{json.dumps(seen, ensure_ascii=False)} and {json.dumps(piece, ensure_ascii=False)}"
            )
    return pairs


def card_fields(card: dict[str, Any]) -> dict[str, Any]:
    """A card's fields without its type.

    They sit beside "type"; a struct whose own field is called "type" (callout)
    puts its fields under "value" instead.
    """
    rest = {key: value for key, value in card.items() if key != "type"}
    if set(rest) == {"value"} and isinstance(rest["value"], dict):
        return dict(rest["value"])
    return rest


def _has_blank_piece(value: Any) -> bool:
    return any(not piece.strip(JS_WHITESPACE) for piece in app_list(value))


def _answer_problem(
    card_type: str, number: str, answer: Any, choices: dict[str, Any] | None
) -> str:
    """Why the app could not show a puzzle with this answer, said after the gap's name."""
    if card_type == "tap_build_code":
        if not app_list(answer):
            return " has an empty answer in solutions"
        if _has_blank_piece(answer):
            return " has a piece in solutions that is empty or only spaces"
        return ""
    if answer is None or not app_text(answer).strip(JS_WHITESPACE):
        return " has an empty answer in solutions"
    if choices is not None and number in choices:
        if app_text(answer) not in app_list(choices[number]):
            return "'s answer is not one of its choices"
    return ""


def _check_blanks(card_type: str, fields: dict[str, Any], where: str, errors: FileProblems) -> None:
    """The app can show the puzzle, and every answer has a placeholder.

    ``puzzle_problems`` in apps/blog/models.py has the same rules for the Wagtail
    editor; puzzle-examples.json beside puzzle/parse.ts is checked against both.
    """
    kind = PLACEHOLDER_KINDS[card_type]
    solutions = _by_blank_number(fields, "solutions", where, errors)
    choices = None
    if card_type == "multiple_choice_code":
        choices = _by_blank_number(fields, "choices", where, errors)
    distractors = None
    if card_type == "tap_build_code":
        distractors = _parsed(fields.get("distractors"))
        if isinstance(distractors, list) and _has_blank_piece(distractors):
            errors.add("distractors has a piece that is empty or only spaces", where)
    template = fields.get("template", "")
    if not isinstance(template, str):
        if template is not None:  # None is left to block validation, as missing
            errors.add("'template' must be text", where)
        return
    if not template.strip():
        return
    numbers = placeholder_numbers(card_type, template)
    if not numbers:
        errors.add(f"the template has no {kind} placeholder, such as {{{{{kind}_1}}}}", where)
        return
    for stray in stray_placeholders(card_type, template):
        errors.add(f"{stray} in the template is not one of its {kind} placeholders", where)
    for pair in lookalike_pieces(card_type, numbers, solutions, choices, distractors):
        errors.add(f"the pieces {pair} look the same to the learner", where)
    if solutions is not None:
        for number in numbers:
            if number not in solutions:
                errors.add(f"{kind}_{number} has no answer in solutions", where)
            elif message := _answer_problem(card_type, number, solutions[number], choices):
                errors.add(f"{kind}_{number}{message}", where)
        for number in solutions:
            if number not in numbers:
                errors.add(
                    f"solutions has an answer for {number}, "
                    f"but the template has no {kind}_{number}",
                    where,
                )
    if choices is not None:
        for number in numbers:
            if number not in choices:
                errors.add(f"{kind}_{number} has no entry in choices", where)
            elif _has_blank_piece(choices[number]):
                errors.add(
                    f"{kind}_{number} has a piece in choices that is empty or only spaces", where
                )


def check_card(
    card: Any, number: int, block_defs: dict[str, blocks.Block], errors: FileProblems
) -> dict[str, Any] | None:
    if not isinstance(card, dict):
        errors.add("a card must be an object", f"card {number}")
        return None
    block_type = card.get("type")
    if not isinstance(block_type, str) or block_type not in block_defs:
        shown = block_type if isinstance(block_type, str) else repr(block_type)
        known = ", ".join(sorted(block_defs))
        errors.add(
            f"unknown card type {shown!r}; the types are {known}", f"card {number} ({shown})"
        )
        return None
    where = f"card {number} ({block_type})"
    block = block_defs[block_type]
    if isinstance(block, blocks.StructBlock):
        rest = card_fields(card)
        # A missing language would quietly fall back to the block's default
        # (python), so a code card must name its language.
        if "language" in block.child_blocks and "language" not in rest:
            errors.add("missing 'language'", where)
        if block_type in PLACEHOLDER_KINDS:
            _check_blanks(block_type, rest, where, errors)
        return {"type": block_type, "value": _walk_struct(block, rest, where, "", errors)}
    rest = {key: value for key, value in card.items() if key != "type"}
    unknown = sorted(set(rest) - {"value"})
    for key in unknown:
        errors.add(f"unknown field {key!r}", where)
    if "value" not in rest:
        errors.add("missing 'value'", where)
        return None
    return {"type": block_type, "value": _walk_value(block, rest["value"], where, "value", errors)}


def _nul_paths(
    value: Any, path: tuple[str | int, ...] = ()
) -> Iterator[tuple[tuple[str | int, ...], bool]]:
    """The path of every string in ``value`` with a NUL, and whether it is an object's key."""
    if isinstance(value, str):
        if NUL in value:
            yield path, False
    elif isinstance(value, list):
        for index, item in enumerate(value):
            yield from _nul_paths(item, (*path, index))
    elif isinstance(value, dict):
        for key, item in value.items():
            if NUL in key:
                yield (*path, key), True
            yield from _nul_paths(item, (*path, key))


def _shown_key(key: str) -> str:
    """A key as a message shows it: one with a NUL is quoted, the NUL as the file writes it."""
    return repr(key).replace(r"\x00", r"\u0000") if NUL in key else key


def _place(data: dict[str, Any], path: tuple[str | int, ...]) -> tuple[str, str]:
    """Where a path into the file is and what its field is called, as other problems say it."""
    places: list[str] = []
    rest = path
    while len(rest) > 2 and rest[0] in ITEM_NOUNS and isinstance(rest[1], int):
        place = f"{ITEM_NOUNS[str(rest[0])]} {rest[1] + 1}"
        if not places and rest[0] == "cards":
            card = data["cards"][rest[1]]
            card_type = card.get("type") if isinstance(card, dict) else None
            if isinstance(card_type, str) and NUL not in card_type:
                place += f" ({card_type})"
        places.append(place)
        rest = rest[2:]
    if places and len(rest) > 1 and rest[0] == "example":
        places.append("example")
        rest = rest[1:]
    label = ""
    for part in rest:
        if isinstance(part, int):
            label += f"[{part}]"
        else:
            label += f".{_shown_key(part)}" if label else _shown_key(part)
    if len(rest) == 1 and isinstance(rest[0], str) and NUL not in rest[0]:
        label = repr(rest[0])
    return ", ".join(places), label


def _check_no_nul(data: dict[str, Any], errors: FileProblems) -> None:
    """PostgreSQL cannot store a NUL character, so no key or text may hold one."""
    for path, is_key in _nul_paths(data):
        where, label = _place(data, path)
        name = f"the key {label}" if is_key else label
        errors.add(rf"{name} has a NUL character (\u0000), which cannot be stored", where)


def load(path: Path, rel: str, errors: FileProblems) -> tuple[dict[str, Any] | None, str]:
    """Parse one JSON file: its object (None if unusable) and the hash of its bytes."""
    try:
        raw = path.read_bytes()
    except FileNotFoundError:
        errors.add("file not found")
        return None, ""
    except OSError as exc:
        errors.add(f"cannot read file: {exc.strerror or exc}")
        return None, ""
    digest = hashlib.sha256(raw).hexdigest()
    try:
        data = json.loads(raw.decode("utf-8"))
    except UnicodeDecodeError:
        errors.add("file is not UTF-8 text")
        return None, digest
    except json.JSONDecodeError as exc:
        errors.add(f"invalid JSON at line {exc.lineno}, column {exc.colno}: {exc.msg}")
        return None, digest
    if not isinstance(data, dict):
        errors.add("the file must hold one JSON object")
        return None, digest
    before = errors.count
    _check_no_nul(data, errors)
    if errors.count > before:
        # Read no further: later messages quote the file, and would print the NUL.
        return None, digest
    return data, digest


class Fields:
    """Typed access to the keys of one JSON object, noting problems as it goes."""

    def __init__(
        self, data: dict[str, Any], allowed: set[str], errors: FileProblems, where: str = ""
    ) -> None:
        self.data = data
        self.errors = errors
        self.where = where
        for key in data:
            if key not in allowed:
                errors.add(f"unknown key {key!r}", where)

    def text(
        self,
        key: str,
        *,
        required: bool = True,
        max_length: int | None = None,
        slug: bool = False,
        rich: bool = False,
    ) -> str:
        if key not in self.data:
            if required:
                self.errors.add(f"missing {key!r}", self.where)
            return ""
        value = self.data[key]
        if not isinstance(value, str):
            self.errors.add(f"{key!r} must be text", self.where)
            return ""
        if required and not value.strip():
            self.errors.add(f"{key!r} is empty", self.where)
        if max_length is not None and len(value) > max_length:
            self.errors.add(
                f"{key!r} is {len(value)} characters; the limit is {max_length}", self.where
            )
        if slug and value and not SLUG_RE.match(value):
            self.errors.add(f"{key!r} must be letters, numbers, - and _ only", self.where)
        if rich:
            _check_rich_text(value, self.where, key, self.errors)
        return value

    def flag(self, key: str) -> bool:
        value = self.data.get(key, False)
        if not isinstance(value, bool):
            self.errors.add(f"{key!r} must be true or false", self.where)
            return False
        return value

    def items(self, key: str) -> list[Any]:
        if key not in self.data:
            self.errors.add(f"missing {key!r}", self.where)
            return []
        value = self.data[key]
        if not isinstance(value, list):
            self.errors.add(f"{key!r} must be a list", self.where)
            return []
        return value


def _read_chapters(fields: Fields, errors: FileProblems) -> tuple[list[ChapterSpec], set[str]]:
    chapters: list[ChapterSpec] = []
    seen_keys: dict[str, int] = {}
    seen_skills: dict[str, str] = {}
    for position, raw in enumerate(fields.items("chapters"), start=1):
        where = f"chapter {position}"
        if not isinstance(raw, dict):
            errors.add("a chapter must be an object", where)
            continue
        item = Fields(raw, {"key", "title", "description", "skills", "end_video"}, errors, where)
        key = item.text("key", slug=True, max_length=60)
        title = item.text("title", max_length=120)
        description = item.text("description", required=False)
        end_video = item.text("end_video", required=False, slug=True, max_length=50)
        if key:
            if key in seen_keys:
                errors.add(f"chapter key {key!r} is also used by chapter {seen_keys[key]}", where)
            else:
                seen_keys[key] = position
        skills: list[SkillSpec] = []
        raw_skills = item.items("skills") if "skills" in raw else []
        for skill_position, raw_skill in enumerate(raw_skills, start=1):
            skill_where = f"{where}, skill {skill_position}"
            if not isinstance(raw_skill, dict):
                errors.add("a skill must be an object", skill_where)
                continue
            skill = Fields(raw_skill, {"slug", "name", "description"}, errors, skill_where)
            slug = skill.text("slug", slug=True, max_length=60)
            name = skill.text("name", max_length=80)
            skill_description = skill.text("description", required=False, max_length=200)
            if slug:
                if slug in seen_skills:
                    errors.add(
                        f"skill slug {slug!r} is also used in {seen_skills[slug]}", skill_where
                    )
                else:
                    seen_skills[slug] = skill_where
            skills.append(SkillSpec(slug, name, skill_description))
        chapters.append(ChapterSpec(key, title, description, skills, end_video))
    return chapters, set(seen_keys)


def _check_length(value: Any, low: int, high: int, key: str, fields: Fields) -> bool:
    """Whether ``value`` is a list of ``low`` to ``high`` items, noting the problem if not."""
    if not isinstance(value, list):
        fields.errors.add(f"{key!r} must be a list", fields.where)
    elif not low <= len(value) <= high:
        fields.errors.add(f"{key!r} must have {low} to {high} items", fields.where)
    else:
        return True
    return False


def _check_paragraphs(key: str, fields: Fields) -> None:
    for index, paragraph in enumerate(fields.items(key) if key in fields.data else []):
        label = f"{key}[{index}]"
        if not isinstance(paragraph, str):
            fields.errors.add(f"{label} must be text", fields.where)
        elif not paragraph.strip():
            fields.errors.add(f"{label} is empty", fields.where)
        elif len(paragraph) > MAX_PARAGRAPH:
            fields.errors.add(
                f"{label} is {len(paragraph)} characters; the limit is {MAX_PARAGRAPH}",
                fields.where,
            )


def _check_picture(value: Any, fields: Fields) -> None:
    if value not in CHARACTER_IDS:
        known = ", ".join(CHARACTER_IDS)
        fields.errors.add(f"unknown picture {value!r}; the pictures are {known}", fields.where)


def _check_extra(key: str, fields: Fields) -> None:
    """Check the one extra of a welcome screen."""
    value = fields.data[key]
    errors, where = fields.errors, fields.where
    if key == "chapters":
        if value is not True:
            errors.add("'chapters' must be true", where)
    elif key == "pictures":
        if _check_length(value, 1, 6, key, fields):
            for picture in value:
                _check_picture(picture, fields)
    elif key == "example":
        if not isinstance(value, dict):
            errors.add("'example' must be an object", where)
            return
        example = Fields(value, {"before", "after", "label"}, errors, f"{where}, example")
        example.text("before")
        example.text("after", rich=True)
        example.text("label")
    else:  # points and people are lists of objects
        high, keys = (4, ("title", "text")) if key == "points" else (6, ("name", "picture", "line"))
        if not _check_length(value, 1, high, key, fields):
            return
        for index, raw in enumerate(value):
            if not isinstance(raw, dict):
                errors.add(f"{key}[{index}] must be an object", where)
                continue
            noun = "point" if key == "points" else "person"
            item = Fields(raw, set(keys), errors, f"{where}, {noun} {index + 1}")
            for name in keys:
                text = item.text(name)
                if name == "picture" and text.strip():
                    _check_picture(text, item)


def _read_welcome(fields: Fields, errors: FileProblems) -> list[dict[str, Any]]:
    """The welcome screens as the file writes them, checked; none if it has no welcome."""
    screens = fields.items("welcome") if "welcome" in fields.data else []
    for position, raw in enumerate(screens, start=1):
        where = f"welcome screen {position}"
        if position == MAX_WELCOME_SCREENS + 1:
            errors.add(f"a course has at most {MAX_WELCOME_SCREENS} welcome screens", where)
        if not isinstance(raw, dict):
            errors.add("a screen must be an object", where)
            continue
        before = errors.count
        screen = Fields(raw, {"title", "text", "more_text", *WELCOME_EXTRAS}, errors, where)
        screen.text("title", max_length=80)
        _check_paragraphs("text", screen)
        _check_paragraphs("more_text", screen)
        extras = [key for key in WELCOME_EXTRAS if key in raw]
        if len(extras) > 1:
            errors.add(
                f"a screen has one of {', '.join(WELCOME_EXTRAS)}; "
                f"this one has {' and '.join(extras)}",
                where,
            )
        elif extras:
            _check_extra(extras[0], screen)
        # Not after another problem: a misspelt key would be reported twice.
        elif errors.count == before and not (raw.get("text") or raw.get("more_text")):
            errors.add("a screen needs text, more_text or an extra", where)
    return screens


def _read_course_file(
    course_dir: Path, sink: list[Problem]
) -> tuple[CourseSpec | None, set[str] | None]:
    rel = "course.json"
    errors = FileProblems(rel, sink)
    data, digest = load(course_dir / rel, rel, errors)
    if data is None:
        return None, None
    fields = Fields(
        data,
        {
            "slug",
            "course_code",
            "title",
            "short_description",
            "detailed_description",
            "difficulty_level",
            "estimated_duration",
            "is_free",
            "chapters",
            "welcome",
        },
        errors,
    )
    slug = fields.text("slug", slug=True, max_length=255)
    course_code = fields.text("course_code", max_length=20)
    title = fields.text("title", max_length=255)
    short_description = fields.text("short_description", max_length=300)
    detailed_description = fields.text("detailed_description", rich=True)
    difficulty_level = fields.text("difficulty_level")
    estimated_duration = fields.text("estimated_duration", required=False, max_length=50)
    is_free = fields.flag("is_free")
    chapters, keys = _read_chapters(fields, errors)
    welcome = _read_welcome(fields, errors)

    choices = [value for value, _label in CoursePage._meta.get_field("difficulty_level").choices]
    if difficulty_level and difficulty_level not in choices:
        errors.add(f"'difficulty_level' must be one of {', '.join(choices)}")

    if errors.count:
        return None, keys
    return (
        CourseSpec(
            slug,
            course_code,
            title,
            short_description,
            detailed_description,
            difficulty_level,
            estimated_duration,
            is_free,
            chapters,
            welcome,
            digest,
        ),
        keys,
    )


def _read_lesson_file(
    path: Path,
    rel: str,
    number: int,
    chapter_keys: set[str] | None,
    block_defs: dict[str, blocks.Block],
    sink: list[Problem],
) -> LessonSpec | None:
    errors = FileProblems(rel, sink)
    data, digest = load(path, rel, errors)
    if data is None:
        return None
    fields = Fields(
        data,
        {
            "slug",
            "title",
            "intro",
            "intro_video",
            "recap_video",
            "voice",
            "chapter",
            "is_chapter_quiz",
            "estimated_duration",
            "cards",
        },
        errors,
    )
    slug = fields.text("slug", slug=True, max_length=255)
    title = fields.text("title", max_length=255)
    intro = fields.text("intro", rich=True)
    intro_video = fields.text("intro_video", required=False, slug=True, max_length=50)
    recap_video = fields.text("recap_video", required=False, slug=True, max_length=50)
    voice = fields.text("voice", required=False, slug=True, max_length=50)
    chapter = fields.text("chapter")
    is_chapter_quiz = fields.flag("is_chapter_quiz")
    duration = fields.text("estimated_duration", required=False, max_length=50)
    if chapter and chapter_keys is not None and chapter not in chapter_keys:
        known = ", ".join(sorted(chapter_keys)) or "none"
        errors.add(f"chapter {chapter!r} is not a chapter key of the course (keys: {known})")
    cards: list[dict[str, Any]] = []
    for position, raw in enumerate(fields.items("cards"), start=1):
        card = check_card(raw, position, block_defs, errors)
        if card is not None:
            cards.append(card)
    if errors.count:
        return None
    return LessonSpec(
        rel,
        number,
        slug,
        title,
        intro,
        chapter,
        is_chapter_quiz,
        duration,
        cards,
        digest,
        intro_video,
        voice,
        recap_video,
    )


def read_course(course_dir: Path) -> tuple[CourseSpec | None, list[LessonSpec], list[Problem]]:
    """Read ``course_dir`` and return the course, its lessons and every problem found.

    A file with any problem yields no spec, so a caller that sees no problems
    has a complete course. Nothing is written anywhere.
    """
    problems: list[Problem] = []
    course, chapter_keys = _read_course_file(course_dir, problems)
    block_defs = lesson_content_blocks()

    lessons_dir = course_dir / "lessons"
    if not lessons_dir.is_dir():
        problems.append(Problem("lessons", "", "folder not found"))
        return course, [], problems

    lessons: list[LessonSpec] = []
    first_with_number: dict[int, str] = {}
    first_with_slug: dict[str, str] = {}
    for path in sorted(lessons_dir.glob("*.json")):
        rel = f"lessons/{path.name}"
        match = LESSON_FILE_RE.match(path.name)
        if match is None:
            problems.append(
                Problem(
                    rel, "", "file name must look like 01-lesson-slug.json (digits, a dash, a name)"
                )
            )
            continue
        number = int(match.group(1))
        duplicate_number = number in first_with_number
        if duplicate_number:
            problems.append(
                Problem(
                    rel,
                    "",
                    f"lesson number {number} is also used by {first_with_number[number]}",
                )
            )
        else:
            first_with_number[number] = rel
        lesson = _read_lesson_file(path, rel, number, chapter_keys, block_defs, problems)
        if lesson is None:
            continue
        if lesson.slug in first_with_slug:
            problems.append(
                Problem(
                    rel,
                    "",
                    f"lesson slug {lesson.slug!r} is also used by {first_with_slug[lesson.slug]}",
                )
            )
            continue
        first_with_slug[lesson.slug] = rel
        if not duplicate_number:
            lessons.append(lesson)
    if not first_with_number and not any(p.path.startswith("lessons") for p in problems):
        problems.append(Problem("lessons", "", "no lesson files found"))
    lessons.sort(key=lambda spec: spec.number)
    return course, lessons, problems
