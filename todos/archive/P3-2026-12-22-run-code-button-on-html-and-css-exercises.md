---
title: "HTML and CSS puzzles on exercise pages offer \"Run Code\""
status: done
priority: low
created: 2026-12-22
updated: 2026-12-22
labels: [frontend]
---

# HTML and CSS puzzles on exercise pages offer "Run Code"

## Summary

A solved HTML or CSS fill-in puzzle on an exercise page has a "Run Code" button. The code runner does not run those languages, and the page is already shown beside the puzzle.

## Background

`frontend/src/components/code-editor/FillBlankPuzzle.tsx` always draws the button and sends the exercise's language to the code runner. Lessons are not affected: their player has no such button. No HTML or CSS exercise page has been published yet.

## Acceptance Criteria

- [x] For a puzzle whose language is `html` or `css`, the exercise page shows no "Run Code" button, and pressing Check still shows the result preview
- [x] For Python the button is there and works as before
- [x] Tests cover an HTML, a CSS and a Python puzzle

## Implementation Notes

Files: `frontend/src/components/code-editor/FillBlankPuzzle.tsx` and its tests. Read `.claude/rules/wagtail-pages.md` first. `ResultPreview.tsx` in `frontend/src/components/puzzle/` already decides which languages have a preview; share that test instead of listing the languages twice.

## Scope Contract

- **Files in scope:** `frontend/src/components/code-editor/FillBlankPuzzle.tsx`, `frontend/src/components/puzzle/ResultPreview.tsx`, their tests
- The code runner and its API must not change

## Dependencies

None. `todos/P2-2026-12-16-puzzle-quiz-robustness.md` edits the same component, so do not run the two at once.

## Updates

### 2026-12-22

- Created from what was noticed while building the HTML course and the course opening.
- Done. The solved line's "Run the code to see what it does." is left out for HTML and CSS too. The language test is in a new file, `frontend/src/components/puzzle/hasPreview.ts`, because lint refuses a function exported from a component file.
