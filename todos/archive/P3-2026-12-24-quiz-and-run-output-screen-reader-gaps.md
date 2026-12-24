---
title: "Quizzes and run output: screen-reader gaps"
status: done
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [frontend, accessibility]
---

# Quizzes and run output: screen-reader gaps

## Summary

The exercise quiz and the puzzle's Run output leave out things that a sighted learner sees.

## Background

In `frontend/src/components/code-editor/MultipleChoiceQuiz.jsx` the radio buttons are not grouped under their question, the score is not announced after submitting, and right or wrong is shown only by icon and colour. In `frontend/src/components/code-editor/FillBlankPuzzle.tsx` the output of Run appears without being announced. Older than the December run; found by a code review, not with a screen reader.

## Acceptance Criteria

- [x] Each question's options are one named group (`fieldset` with `legend`, or `radiogroup` with a label); a test finds the group by the question's text
- [x] After submitting, the score is announced through a live region that was already on the page
- [x] Each option marked right or wrong says so in text that a screen reader reads, and does not depend on colour
- [x] Run's result, including an error, is announced once per run; a test covers success and failure

## Implementation Notes

Run the `wcag-accessibility-auditor` agent on both files before finishing. `FillBlankPuzzle.tsx` already has a `role="status"` region for grading: do not let the two talk over each other, and do not read out very long output in full.

## Scope Contract

- **Files in scope:** `frontend/src/components/code-editor/MultipleChoiceQuiz.jsx`, `frontend/src/components/code-editor/FillBlankPuzzle.tsx` and their tests
- No change to grading or scores

## Dependencies

- `todos/P2-2026-12-16-puzzle-quiz-robustness.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
- Done. Each option's verdict is part of its label, and Run has a live region of its own beside the one for grading. At most 200 characters of output are read out; for a failed run, only the last line, which names the error.
- Checked with tests and a read-only accessibility audit, not with a real screen reader.
