---
title: "Puzzle/quiz robustness: stray placeholders, whitespace tokens, shared stores, unguarded quiz"
status: backlog
priority: medium
created: 2026-12-16
updated: 2026-12-16
labels: [frontend]
---

# Puzzle/quiz robustness: stray placeholders, whitespace tokens, shared stores, unguarded quiz

## Summary

Authoring edge cases the content format permits currently produce "all correct!" followed by a syntax error, visually identical tokens that grade differently, pre-solved second exercises, and an unguarded multiple-choice component.

## Background

From the December 2026 code audit, `frontend/src/components/`: (1) `parse.ts` (~:30, ~:107) only searches for the expected placeholder kind, so a `{{SLOT_1}}`/`{{BLANK_}}` in a fill-blank template stays literal — known blanks grade correct and code still containing `{{…}}` is submitted (`FillBlankPuzzle.tsx` ~:205); solutions for absent placeholders are ignored silently. (2) Tap-build grades tokens by exact text (`grade.ts` ~:15) but `TokenBank.tsx` (~:85) renders `t.text.trim()` — `" in "` vs `"in"` shows two identical buttons where one is always wrong. (3) `usePuzzle.ts` (~:53) keys the answer store by spec *content* (`JSON.stringify(input)`) with no exercise identity, so a second exercise reusing a template arrives already solved, hints spent. (4) `MultipleChoiceQuiz.jsx` validates nothing: unguarded `question.options.map` (~:146), `parseInt(correct)` NaN (~:37), NaN score + enabled Submit with zero questions (~:44, ~:69); no tests reference it (the lesson quiz's `isAnswerable` guard is the model). (5) Low: `PuzzleCode.tsx` (~:56, ~:72) can rebuild its editor with a stale language after a decoupled template/store change.

## Acceptance Criteria

- [ ] Parse refuses (or strips-with-refusal) any `{{…}}` placeholder that isn't a matched blank of the expected kind, so code containing `{{` can never be submitted as "correct"; tests added to `parse.test.ts`
- [ ] Tokens whose trimmed labels collide are made distinguishable (grading compares trimmed labels, or parse refuses such token sets) — decide, test it
- [ ] The puzzle store is keyed by exercise identity (or reset on exercise change); two same-content exercises no longer share answers/hints; test covers navigation between them
- [ ] `MultipleChoiceQuiz` gets an `isAnswerable`-style guard (no crash on missing options, no NaN scores, no submit with zero questions) and its first tests
- [ ] The stale-language rebuild is fixed or proven unreachable with a comment/test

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
