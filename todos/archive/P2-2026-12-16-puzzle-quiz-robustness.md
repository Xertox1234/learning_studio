---
title: "Puzzle/quiz robustness: stray placeholders, whitespace tokens, shared stores, unguarded quiz"
status: done
priority: medium
created: 2026-12-16
updated: 2026-12-24
labels: [frontend]
---

# Puzzle/quiz robustness: stray placeholders, whitespace tokens, shared stores, unguarded quiz

## Summary

Authoring edge cases the content format permits currently produce "all correct!" followed by a syntax error, visually identical tokens that grade differently, pre-solved second exercises, and an unguarded multiple-choice component.

## Background

From the December 2026 code audit, `frontend/src/components/`: (1) `parse.ts` (~:30, ~:107) only searches for the expected placeholder kind, so a `{{SLOT_1}}`/`{{BLANK_}}` in a fill-blank template stays literal — known blanks grade correct and code still containing `{{…}}` is submitted (`FillBlankPuzzle.tsx` ~:205); solutions for absent placeholders are ignored silently. (2) Tap-build grades tokens by exact text (`grade.ts` ~:15) but `TokenBank.tsx` (~:85) renders `t.text.trim()` — `" in "` vs `"in"` shows two identical buttons where one is always wrong. (3) `usePuzzle.ts` (~:53) keys the answer store by spec *content* (`JSON.stringify(input)`) with no exercise identity, so a second exercise reusing a template arrives already solved, hints spent. (4) `MultipleChoiceQuiz.jsx` validates nothing: unguarded `question.options.map` (~:146), `parseInt(correct)` NaN (~:37), NaN score + enabled Submit with zero questions (~:44, ~:69); no tests reference it (the lesson quiz's `isAnswerable` guard is the model). (5) Low: `PuzzleCode.tsx` (~:56, ~:72) can rebuild its editor with a stale language after a decoupled template/store change.

## Acceptance Criteria

- [x] Parse refuses (or strips-with-refusal) any `{{…}}` placeholder that isn't a matched blank of the expected kind, so code containing `{{` can never be submitted as "correct"; tests added to `parse.test.ts`
- [x] Tokens whose trimmed labels collide are made distinguishable (grading compares trimmed labels, or parse refuses such token sets) — decide, test it
- [x] The puzzle store is keyed by exercise identity (or reset on exercise change); two same-content exercises no longer share answers/hints; test covers navigation between them
- [x] `MultipleChoiceQuiz` gets an `isAnswerable`-style guard (no crash on missing options, no NaN scores, no submit with zero questions) and its first tests
- [x] The stale-language rebuild is fixed or proven unreachable with a comment/test

## Implementation Notes

Files: `frontend/src/components/puzzle/**`, `frontend/src/components/code-editor/FillBlankPuzzle.tsx`, `MultipleChoiceQuiz.jsx`, tests. Read `.claude/rules/wagtail-pages.md` first. Server-side publish validation is a sibling todo (`P2-2026-12-16-exercise-publish-validation`) — keep the client rules it mirrors named in one place.

## Scope Contract

- **Files in scope:** `frontend/src/components/puzzle/**`, `frontend/src/components/code-editor/**`, tests
- Grading semantics for well-formed content (trim-then-exact, alternatives, case sensitivity) must not change.

## Dependencies

None.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium/Low findings, frontend components).

### 2026-12-24

- Done. The refusal rules are listed at the top of `frontend/src/components/puzzle/parse.ts`.
- Any `{{` left in a template once its own placeholders are taken out refuses the puzzle. This includes code that really uses double braces (an escaped f-string brace, a JSX style, a nested C++ initialiser), as the first criterion asks. No template in the development database (57 checked), the seed commands or `content/courses/` has one.
- Pieces with the same trimmed label but different text are refused at parse. Comparing trimmed labels would have marked `i`, `in`, `range(3)` correct and built `iinrange(3)`.
- A quiz question that can't be answered is left out with a note; a quiz with none left says so and has no Submit.
