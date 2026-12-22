"""A lesson as a beginner meets it, and the marks for a beginner's answers.

``learner_parts`` writes what a learner sees up to each scored card, so someone can
commit to an answer before reading on. A card is shown by naming the fields the app
shows, never by removing the hidden ones, so a new field cannot give an answer away.
What the app shows comes from ``WagtailLessonPage.jsx``, ``components/step-player/``
and ``components/puzzle/`` in ``frontend/src/``.

``mark`` marks as the app does: ``components/puzzle/grade.ts`` for the puzzles and
``components/step-player/QuizStep.tsx`` for a quiz.
"""

from __future__ import annotations

import json
import re
from collections.abc import Callable
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

from apps.blog.chapters import SCORED_CARD
from apps.blog.course_import.files import (
    PLACEHOLDER_KINDS,
    Fields,
    FileProblems,
    Problem,
    card_fields,
    check_card,
    lesson_content_blocks,
    load,
    placeholder_numbers,
)

POSITION_RE = re.compile(r"[1-9][0-9]*")


class _RichText(HTMLParser):
    """Rich text as Markdown that reads well as plain text."""

    MARKS = {"b": "**", "i": "*", "code": "`"}
    BLOCKS = {"p": "", "h2": "## ", "h3": "### "}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._out: list[str] = []
        self._lists: list[int | None] = []  # the last number of an ol, None for a ul
        self._href = ""

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in self.MARKS:
            self._out.append(self.MARKS[tag])
        elif tag in self.BLOCKS:
            self._out.append("\n\n" + self.BLOCKS[tag])
        elif tag in ("ul", "ol"):
            self._out.append("\n\n")
            self._lists.append(0 if tag == "ol" else None)
        elif tag == "li":
            number = self._lists[-1] if self._lists else None
            if number is None:
                self._out.append("\n- ")
            else:
                self._lists[-1] = number + 1
                self._out.append(f"\n{number + 1}. ")
        elif tag == "a":
            self._href = dict(attrs).get("href") or ""
            self._out.append("[")

    def handle_endtag(self, tag: str) -> None:
        if tag in self.MARKS:
            self._out.append(self.MARKS[tag])
        elif tag in self.BLOCKS:
            self._out.append("\n\n")
        elif tag in ("ul", "ol"):
            self._out.append("\n\n")
            if self._lists:
                self._lists.pop()
        elif tag == "a":
            self._out.append(f"]({self._href})")

    def handle_data(self, data: str) -> None:
        self._out.append(re.sub(r"\s+", " ", data))  # as a browser shows it

    def finish(self) -> str:
        self.close()
        lines = "\n".join(line.strip() for line in "".join(self._out).split("\n"))
        return re.sub(r"\n{3,}", "\n\n", lines).strip()


def _readable(html: str) -> str:
    parser = _RichText()
    parser.feed(html)
    return parser.finish()


def _join(*blocks_of_text: str) -> str:
    return "\n\n".join(block for block in blocks_of_text if block)


def _quoted(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False)


@dataclass(frozen=True)
class _Card:
    position: int
    type: str
    fields: dict[str, Any]

    @property
    def label(self) -> str:
        return f"card {self.position} ({self.type})"

    def error(self, message: str) -> ValueError:
        return ValueError(f"{self.label}: {message}")

    def text(self, key: str, *, required: bool = False) -> str:
        value = self.fields.get(key)
        if value is None:
            value = ""
        if not isinstance(value, str):
            raise self.error(f"{key!r} must be text")
        if required and not value.strip():
            raise self.error(f"{key!r} is missing or empty")
        return value

    def rich(self, key: str, *, required: bool = False) -> str:
        return _readable(self.text(key, required=required))

    def title(self) -> str:
        title = self.text("title").strip()
        return f"**{title}**" if title else ""

    def code(self, key: str, language: str = "", *, required: bool = False) -> str:
        return _fenced(self.text(key, required=required), language)

    def json(self, key: str, empty: Any) -> Any:
        """A field the block stores as JSON text and a file may hold as real JSON."""
        value = self.fields.get(key)
        if isinstance(value, str) and value:
            try:
                value = json.loads(value)
            except json.JSONDecodeError:
                raise self.error(f"{key!r} is not valid JSON") from None
        if value is None or value == "":
            return empty
        if not isinstance(value, type(empty)):
            kind = "a list" if isinstance(empty, list) else "an object keyed by blank number"
            raise self.error(f"{key!r} must be {kind}")
        return value

    def strings(self, key: str, value: Any) -> list[str]:
        """One value or a list of them as text, as ``asList`` in parse.ts reads it."""
        if value is None or value == "":
            return []
        items = [item for item in value if item is not None] if isinstance(value, list) else [value]
        if any(isinstance(item, (list, dict)) for item in items):
            raise self.error(f"{key!r} must hold text")
        return [item if isinstance(item, str) else json.dumps(item) for item in items]


def _fenced(code: str, language: str = "") -> str:
    """Code in a fence longer than any run of backticks inside it; empty for no code."""
    code = re.sub(r"\r\n?", "\n", code).rstrip("\n")
    if not code.strip():
        return ""
    longest = max((len(run) for run in re.findall(r"`+", code)), default=0)
    fence = "`" * max(3, longest + 1)
    return f"{fence}{language}\n{code}\n{fence}"


def _cards(data: dict[str, Any]) -> list[_Card]:
    """The file's cards, counted from 1 as the importer's messages count them."""
    raw_cards = data.get("cards")
    if not isinstance(raw_cards, list):
        raise ValueError("'cards' must be a list")
    if not raw_cards:
        raise ValueError("the file has no cards")
    cards: list[_Card] = []
    for position, raw in enumerate(raw_cards, start=1):
        if not isinstance(raw, dict) or not isinstance(raw.get("type"), str):
            raise ValueError(f"card {position}: a card must be an object with a type")
        cards.append(_Card(position, raw["type"], card_fields(raw)))
    return cards


# Reading cards: what each shows.


def _callout(card: _Card) -> str:
    shown = _join(card.title(), card.rich("text", required=True))
    return "\n".join(f"> {line}".rstrip() for line in shown.split("\n"))


def _code_example(card: _Card) -> str:
    return _join(
        card.title(),
        card.code("code", card.text("language"), required=True),
        card.rich("explanation"),
    )


def _runnable_code_example(card: _Card) -> str:
    output = card.code("mock_output")
    explanation = card.text("ai_explanation").strip()
    return _join(
        card.title(),
        card.code("code", card.text("language"), required=True),
        f"Expected output, shown by a button:\n\n{output}" if output else "",
        f"Explanation, shown by a button:\n\n{explanation}" if explanation else "",
    )


def _interactive_exercise(card: _Card) -> str:
    starter = card.code("starter_code", "python")
    hints = card.fields.get("hints") or []
    return _join(
        card.title(),
        card.rich("instructions", required=True),
        f"Starter code:\n\n{starter}" if starter else "",
        *(f"Hint {n}: {hint}" for n, hint in enumerate(card.strings("hints", hints), start=1)),
    )


def _video(card: _Card) -> str:
    return _join(
        card.title(),
        f"(A video, which you cannot watch here: {card.text('video_url', required=True)})",
        card.rich("description"),
    )


def _concept_card(card: _Card) -> str:
    return _join(
        card.title(),
        card.text("intro").strip(),
        "(An animated explainer plays here. You cannot watch it.)",
    )


READING_CARDS: dict[str, Callable[[_Card], str]] = {
    "text": lambda card: card.rich("value"),
    "heading": lambda card: f"## {card.text('value').strip()}",
    "callout": _callout,
    "code_example": _code_example,
    "runnable_code_example": _runnable_code_example,
    "interactive_exercise": _interactive_exercise,
    "video": _video,
    "concept_card": _concept_card,
}


# Scored cards: what each asks, and what it shows once solved.


@dataclass(frozen=True)
class _Quiz:
    card: _Card
    options: list[str]
    correct: int

    def asks(self) -> str:
        options = "\n".join(f"{index}. {option}" for index, option in enumerate(self.options))
        return _join(
            self.card.text("question", required=True).strip(),
            options,
            "Answer with the number of one option.",
        )

    def solved(self) -> str:
        return _join(
            f"The right answer is {self.correct}: {self.options[self.correct]}",
            self.card.rich("explanation"),
        )

    def mark(self, answer: Any) -> list[str]:
        if answer is None:
            return ["no answer"]
        if not isinstance(answer, int) or isinstance(answer, bool):
            return ["the answer must be an option's number"]
        if answer == self.correct:
            return []
        return [f"answered {answer}; the right answer is {self.correct}"]


@dataclass(frozen=True)
class _Puzzle:
    """A puzzle read as ``parse.ts`` reads it."""

    card: _Card
    template: str
    accepted: dict[str, list[str]]  # typed gaps: every answer that counts, the solution first
    tokens: dict[str, list[str]]  # tapped gaps: the pieces, in order
    pieces: list[str]  # what can be tapped, for all gaps together, sorted as shown
    note: str  # shown once solved

    @property
    def kind(self) -> str:
        return PLACEHOLDER_KINDS[self.card.type]

    @property
    def numbers(self) -> list[str]:
        return list(self.accepted or self.tokens)

    def _how(self) -> str:
        """How to answer, said the same way whatever the answer is."""
        names = ", ".join(f"{self.kind}_{number}" for number in self.numbers)
        if self.card.type == "fill_blank_code":
            return (
                f"Type what goes in each numbered gap: {names}. "
                "A gap shown twice takes one answer."
            )
        if self.card.type == "multiple_choice_code":
            return (
                f"Put one piece in each numbered gap: {names}. "
                "A gap shown twice takes one answer; a piece may fit more than one gap."
            )
        counts = [(number, len(tokens)) for number, tokens in self.tokens.items()]
        sizes = ", ".join(
            f"SLOT_{number} takes {count} {'piece' if count == 1 else 'pieces'}"
            for number, count in counts
        )
        return (
            f"Build each numbered gap from the pieces, in order: {sizes}. "
            "Some pieces may be left over."
        )

    def asks(self) -> str:
        output = self.card.code("expected_output")
        # Trimmed, as TokenBank.tsx shows them: the spaces could mark the right pieces.
        pieces = "\n".join(f"- {_quoted(piece.strip())}" for piece in self.pieces)
        return _join(
            self.card.title(),
            _fenced(self.template, self.card.text("language")),
            f"It should print:\n\n{output}" if output else "",
            f"Pieces:\n\n{pieces}" if pieces else "",
            self._how(),
        )

    def solved(self) -> str:
        def answer(match: re.Match[str]) -> str:
            number = match.group(1)
            if self.accepted:
                return self.accepted[number][0]
            return "".join(self.tokens[number])

        placeholder = r"\{\{" + self.kind + r"_([0-9]+)\}\}"
        finished = re.sub(placeholder, answer, self.template)
        return _join("The finished code:", _fenced(finished, self.card.text("language")), self.note)

    def mark(self, answer: Any) -> list[str]:
        if answer is None or answer == {}:
            return ["no answer"]
        if not isinstance(answer, dict):
            return ["the answer must be an object keyed by gap number"]
        lines = [
            f"{self.kind}_{number}: {wrong}"
            for number in self.numbers
            if (wrong := self._mark_gap(number, answer.get(number)))
        ]
        lines += [
            f"there is no {self.kind}_{number}" for number in answer if number not in self.numbers
        ]
        return lines

    def _piece(self, given: str) -> str:
        """The piece a learner meant, who sees its text trimmed; the text itself if none."""
        shown = given.strip()
        return next((piece for piece in self.pieces if piece.strip() == shown), given)

    def _mark_gap(self, number: str, given: Any) -> str:
        """What is wrong with one gap's answer, as ``gradeBlank`` marks it; empty if right."""
        if given is None or given == [] or (isinstance(given, str) and not given.strip()):
            return "no answer"
        if self.card.type == "tap_build_code":
            if not isinstance(given, list) or not all(isinstance(token, str) for token in given):
                return "the answer must be a list of pieces"
            expected = self.tokens[number]
            right = [self._piece(token) for token in given] == expected
            wanted = _quoted(expected)
        else:
            if not isinstance(given, str):
                return "the answer must be text"
            if self.accepted:
                right = given.strip() in self.accepted[number]
                wanted = " or ".join(_quoted(text) for text in self.accepted[number])
            else:
                right = [self._piece(given)] == self.tokens[number]
                wanted = _quoted(self.tokens[number][0])
        return "" if right else f"answered {_quoted(given)}; the right answer is {wanted}"


def _read_quiz(card: _Card) -> _Quiz:
    options = card.fields.get("options")
    correct = card.fields.get("correct_answer")
    if not isinstance(options, list):
        raise card.error("'options' must be a list")
    if not isinstance(correct, int) or isinstance(correct, bool) or not 0 <= correct < len(options):
        raise card.error("'correct_answer' must be the position of one of its options, from 0")
    return _Quiz(card, [str(option) for option in options], correct)


def _read_puzzle(card: _Card) -> _Puzzle:
    template = re.sub(r"\r\n?", "\n", card.text("template", required=True))
    kind = PLACEHOLDER_KINDS[card.type]
    numbers = placeholder_numbers(card.type, template)
    if not numbers:
        raise card.error(f"the template has no {kind} placeholder")
    solutions = {
        number: card.strings("solutions", value)
        for number, value in card.json("solutions", {}).items()
    }
    for number in numbers:
        if not any(answer.strip() for answer in solutions.get(number, [])):
            raise card.error(f"{kind}_{number} has no answer in solutions")
        if card.type != "tap_build_code" and len(solutions[number]) != 1:
            raise card.error(f"{kind}_{number} must have one answer in solutions")

    if card.type == "fill_blank_code":
        others = card.json("alternative_solutions", {})
        accepted: dict[str, list[str]] = {}
        for number in numbers:
            every = solutions[number] + card.strings("alternative_solutions", others.get(number))
            trimmed = [answer.strip() for answer in every]
            accepted[number] = list(dict.fromkeys(answer for answer in trimmed if answer))
        note = _notes(numbers, card.json("ai_hints", {}))
        return _Puzzle(card, template, accepted, {}, [], note)

    tokens = {number: solutions[number] for number in numbers}
    if card.type == "multiple_choice_code":
        choices = card.json("choices", {})
        pieces: list[str] = []
        for number in numbers:
            offered = card.strings("choices", choices.get(number))
            if tokens[number][0] not in offered:
                raise card.error(f"{kind}_{number}'s answer is not one of its choices")
            pieces += offered
        # The app adds a copy of a piece that answers two gaps; saying so here would be a hint.
        pieces = list(dict.fromkeys(pieces))
        note = _notes(numbers, card.json("ai_explanations", {}))
    else:
        extra = card.strings("distractors", card.json("distractors", []))
        pieces = [token for number in numbers for token in tokens[number]] + extra
        note = card.text("explanation").strip()
    if not all(piece.strip() for piece in pieces):
        raise card.error("one of its pieces is empty")
    alike: dict[str, str] = {}
    for piece in pieces:
        other = alike.setdefault(piece.strip(), piece)
        if other != piece:
            raise card.error(
                f"the pieces {_quoted(other)} and {_quoted(piece)} look the same to a learner"
            )
    # The app shuffles them. Sorted by what is shown, so the order gives nothing away either.
    pieces.sort(key=str.strip)
    return _Puzzle(card, template, {}, tokens, pieces, note)


def _notes(numbers: list[str], notes: dict[str, Any]) -> str:
    """The notes of a puzzle's gaps, which the app joins and shows once it is solved."""
    found = [notes.get(number) for number in numbers]
    return " ".join(note for note in found if isinstance(note, str) and note.strip())


def _scored(card: _Card) -> _Quiz | _Puzzle:
    return _read_quiz(card) if card.type == "quiz" else _read_puzzle(card)


def learner_parts(data: dict[str, Any]) -> list[str]:
    """What a learner sees, as Markdown, cut after each scored card.

    ``data`` is a lesson file or a pool file, which has only ``cards``. A part holds the
    reading cards since the last scored card, then that card without its answer. The next
    part opens with what the app showed once the card was solved. Raises ``ValueError``
    for a card the app could not show and for a card type this module does not know.
    """
    title = data.get("title")
    intro = data.get("intro")
    current = [
        f"# {title}" if isinstance(title, str) else "",
        _readable(intro) if isinstance(intro, str) else "",
    ]
    parts: list[str] = []
    for card in _cards(data):
        heading = f"### {card.label.capitalize()}"
        if card.type in SCORED_CARD:
            scored = _scored(card)
            parts.append(_join(*current, heading, scored.asks()))
            current = ["The app then showed:", f"Correct, {card.label}.", scored.solved()]
        elif card.type in READING_CARDS:
            current += [heading, READING_CARDS[card.type](card)]
        else:
            raise card.error("this card type has no beginner's view")
    parts.append(_join(*current))
    return parts


def mark(data: dict[str, Any], answers: dict[str, Any]) -> list[str]:
    """One line for each wrong, missing or unusable answer; empty when all are right.

    ``answers`` is keyed by card position from 1. A quiz's answer is an option's index; a
    puzzle's is keyed by gap number: ``{"1": "h1"}``, or a list of pieces per gap for
    ``tap_build_code``.
    """
    lines: list[str] = []
    cards = _cards(data)
    for card in cards:
        if card.type in SCORED_CARD:
            answer = answers.get(str(card.position))
            lines += [f"{card.label}: {line}" for line in _scored(card).mark(answer)]
        elif str(card.position) in answers:
            lines.append(f"{card.label}: not a scored card")
    known = {str(card.position) for card in cards}
    for key in answers:
        if key not in known:
            is_position = POSITION_RE.fullmatch(key) is not None
            lines.append(
                f"card {key}: no such card" if is_position else f"{key!r} is not a card position"
            )
    return lines


def _refuse(problems: list[Problem]) -> None:
    if problems:
        raise ValueError("\n".join(str(problem) for problem in problems))


def read_object(path: Path) -> dict[str, Any]:
    """The JSON object in a file. Raises ``ValueError`` when there is none."""
    problems: list[Problem] = []
    data, _digest = load(path, str(path), FileProblems(str(path), problems))
    _refuse(problems)
    return data or {}


def read_cards_file(path: Path) -> dict[str, Any]:
    """A lesson or pool file whose cards pass the importer's own card check.

    Raises ``ValueError`` with every problem found.
    """
    data = read_object(path)
    problems: list[Problem] = []
    errors = FileProblems(str(path), problems)
    block_defs = lesson_content_blocks()
    cards = Fields(data, set(data), errors).items("cards")
    for position, card in enumerate(cards, start=1):
        check_card(card, position, block_defs, errors)
    _refuse(problems)
    return data
