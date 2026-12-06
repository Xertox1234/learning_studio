# Puzzle hints — design

Date: 2026-12-06. Project 1 of 3 (hints → theme system → card restyle).

## Intent

A learner stuck on a puzzle can ask for help without being punished for it. Hints are free and never lower anything the learner sees. Hint use is recorded quietly so that later practice can target weak spots. This replaces the old `ProgressiveHintPanel` (timers, a five-level ladder, purple and orange gradients) on puzzles.

## Decided by the owner

- Three hints per puzzle, free; the third shows the answer (DESIGN.md, "Hints").
- Hint content is **generated from the answer**, not written by authors. No new authoring fields.
- Order of work: this hints project first, in today's look; the three-theme system and the card restyle follow as separate projects.

## Approaches considered

- *Author-written only*: best teaching, but most existing puzzles would offer no hints until someone writes them.
- *Generated from the answer* (**picked**): works on every puzzle today; cannot explain *why*.
- *Both, author text first*: rejected by the owner in favour of one consistent behaviour.

## Behaviour

Every hint acts on the **target gap**: the first gap, in template order, whose current content is not correct (empty, partly filled or wrong). The client already holds the expected answers in the `PuzzleSpec`, so this needs no server call.

| Hint | Text blank | Slot (tap-to-build) |
|---|---|---|
| 1 | Rings the gap, moves focus to it, and says what it needs: "Line 3: a 5-character answer." | Rings the gap and says "Line 3 needs 2 pieces." |
| 2 | Replaces the gap's text with the answer's first character. | Empties the gap back to the bank and places its first correct piece. |
| 3 | Fills **every** gap with the answer (the first accepted answer for text). | Same, using the expected tokens. |

- After hint 3 the learner still presses Check, and it passes. Hint 3 does not check for them.
- Hints persist for the life of the card: Reset / Start over does not give hints back.
- The hint control disappears once the puzzle is correct. When no gap is wrong but the puzzle is unchecked, hints 1–2 say "Everything looks right — check it", and still count.
- The hint text is announced through the existing live region (`role="status"`).
- Button label counts down: "Hint · 3 left", "Hint · 2 left", "Show answer". Key **H** asks for a hint when focus is not in a text field (DESIGN.md).
- A line under the feedback, shown once a hint has been used or after a wrong check: "Hints are free. The third shows the answer."

## Where it appears

- **Lessons** (`PuzzleStep` / `StepFooter`): the hint button sits in the answer bar, left of Check.
- **Exercise pages** (`FillBlankPuzzle`, used by `WagtailExercisePage` and the fill-blank steps of `StepBasedExercisePage`): the button sits beside Check; `ProgressiveHintPanel` is removed from it.
- **Not puzzles** (free-code steps in `StepBasedExercisePage`, `MultipleChoiceQuiz`): generated hints don't apply. *Builder's call, marked as mine:* `ProgressiveHintPanel` is reduced to a neutral list that reveals the author's hints one at a time on request — no timers, no auto-reveal, no level bar, no purple or orange. It is deleted when those surfaces are rebuilt.

## Recording

- New model `PuzzleHintUse` in `apps/learning`: `user` (FK), `page` (FK to `wagtailcore.Page`: the lesson or exercise page), `puzzle_key` (CharField: the lesson block's StreamField id, `step-<n>` for a step exercise, empty for a single-exercise page), `level` (1–3), `created_at`. Indexed on `(user, page)`.
- `POST /api/v1/puzzle-hints/` with `{page_id, puzzle_key, level}`: login required, throttled like the other write routes, 201 with no body, 400 on bad input, 404 for a page that does not exist or the user may not see.
- The client sends it fire-and-forget. A failure is not shown and does not block the hint.
- Admin read-only list; no learner-facing view yet.

## Logic placement

- A pure function `nextHint(spec, state, used) → { level, targetId, message, apply }` in `components/puzzle/hints.ts`, unit-tested against every blank kind.
- `PuzzleStore` gains `fill(id, value)` / `fillSlot(id, tokenIds)` and a transient `hinted` marker for the ring (cleared on the next edit), so the CodeMirror widgets render the ring without a redraw.
- `usePuzzle` exposes `hint()` and `hintsLeft`; `page`/`puzzleKey` are passed in by the wrapper for recording.

## Non-goals

- No new colours or themes; it uses the current tokens (project 2 replaces them).
- No change to grading, scores, points or lesson completion.
- No practice mode that reads the records — that is later work.

## Tests

- `hints.test.ts`: the target gap, each level, text and slot, multi-token slots, a gap already right, everything right.
- Component tests: the button countdown, the H key, the live-region text, and Check passing after hint 3.
- Backend: the endpoint (auth, validation, throttle, 404) and the model.
