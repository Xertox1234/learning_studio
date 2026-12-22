"""A course's question pool: ``pool/<chapter key>.json``, extra tagged quizzes and puzzles.

The pool is checked along with the course and never imported.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from wagtail import blocks

from apps.blog.chapters import SCORED_CARD
from apps.blog.course_import.files import (
    ChapterSpec,
    Fields,
    FileProblems,
    LessonSpec,
    Problem,
    check_card,
    lesson_content_blocks,
    load,
)


def _read_pool_file(
    path: Path, block_defs: dict[str, blocks.Block], sink: list[Problem]
) -> tuple[list[dict[str, Any]], str] | None:
    """The file's cards and the hash of its bytes, or None when it has any problem."""
    rel = f"pool/{path.name}"
    errors = FileProblems(rel, sink)
    data, digest = load(path, rel, errors)
    if data is None:
        return None
    fields = Fields(data, {"cards"}, errors)
    raw_cards = fields.items("cards")
    cards: list[dict[str, Any]] = []
    has_quiz = False
    for position, raw in enumerate(raw_cards, start=1):
        card_type = raw.get("type") if isinstance(raw, dict) else None
        has_quiz = has_quiz or card_type == "quiz"
        # A type that is no card at all is left to check_card, which names the types.
        if isinstance(card_type, str) and card_type in block_defs and card_type not in SCORED_CARD:
            errors.add(
                f"a pool holds only quizzes and puzzles, not {card_type!r}",
                f"card {position} ({card_type})",
            )
            continue
        card = check_card(raw, position, block_defs, errors)
        if card is not None:
            cards.append(card)
    if isinstance(data.get("cards"), list) and not has_quiz:
        errors.add("a pool needs at least one quiz card")
    if errors.count:
        return None
    return cards, digest


def read_pool(
    course_dir: Path, chapters: list[ChapterSpec] | None
) -> tuple[list[LessonSpec], list[Problem]]:
    """One lesson-shaped spec per pool file, in chapter order, and every problem found.

    A file with any problem yields no spec. ``chapters`` is None when the course
    file is unusable: each file then stands as its own chapter, so its cards can
    still be checked. A course without a ``pool/`` folder has no pool.
    """
    pool_dir = course_dir / "pool"
    if not pool_dir.is_dir():
        return [], []
    problems: list[Problem] = []
    paths = {path.stem: path for path in sorted(pool_dir.glob("*.json"))}
    block_defs = lesson_content_blocks()
    if chapters is None:
        chapters = [ChapterSpec(stem, stem, "", []) for stem in paths]

    keys = {chapter.key for chapter in chapters}
    known = ", ".join(sorted(keys)) or "none"
    for stem, path in paths.items():
        if stem not in keys:
            message = f"{stem!r} is not a chapter key of the course (keys: {known})"
            problems.append(Problem(f"pool/{path.name}", "", message))
            _read_pool_file(path, block_defs, problems)  # for its own problems

    specs: list[LessonSpec] = []
    for chapter in chapters:
        chapter_file = paths.get(chapter.key)
        if chapter_file is None:
            continue
        read = _read_pool_file(chapter_file, block_defs, problems)
        if read is None:
            continue
        cards, digest = read
        specs.append(
            LessonSpec(
                source=f"pool/{chapter_file.name}",
                number=len(specs) + 1,
                slug=f"pool-{chapter.key}",
                title=f"Pool: {chapter.title}",
                intro="<p>Question pool.</p>",
                chapter=chapter.key,
                is_chapter_quiz=False,
                estimated_duration="",
                cards=cards,
                source_hash=digest,
            )
        )
    return specs, problems
