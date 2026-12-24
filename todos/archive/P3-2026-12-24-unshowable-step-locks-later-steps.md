---
title: "Step exercises: a step that can't be shown locks every step after it"
status: done
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [frontend]
---

# Step exercises: a step that can't be shown locks every step after it

## Summary

In an exercise with `require_sequential`, a step whose puzzle or quiz can't be shown can never be completed, so the learner is stuck. Its message also says the same thing twice.

## Background

`frontend/src/pages/StepBasedExercisePage.jsx` opens a step only when the one before it is complete. A step that refuses to show has nothing to complete. Lessons already let the learner skip a broken card. The puzzle rules added in December 2026 give more ways to reach this. Separately, `frontend/src/components/code-editor/FillBlankPuzzle.tsx` puts "This exercise can't be shown:" before an error from `parse.ts` that already starts "This puzzle can't be shown:".

## Acceptance Criteria

- [x] With `require_sequential`, a learner can pass a step that can't be shown, through the Next button and the step tabs; a test covers a broken puzzle step and a broken quiz step
- [x] A skipped broken step is not shown as completed and earns no points
- [x] A sound step still has to be completed before the next one opens
- [x] The message says once that the puzzle can't be shown

## Implementation Notes

Files: `frontend/src/pages/StepBasedExercisePage.jsx` (`goToStep`, `canNavigateNext`, `isLocked`, `allStepsCompleted`) and `frontend/src/components/code-editor/FillBlankPuzzle.tsx`. See how lessons skip a broken card in `frontend/src/components/step-player/lessonCards.ts`. Read `.claude/rules/wagtail-pages.md` first. Decide from the lesson player's behaviour whether an exercise with a skipped step can finish, and say so in the pull request.

## Scope Contract

- **Files in scope:** the two files above and their tests
- No change to `parse.ts` or to grading

## Dependencies

- `todos/P2-2026-12-16-puzzle-quiz-robustness.md`
- `todos/P2-2026-12-16-frontend-session-and-fetch-honesty.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
- Done. As in the lesson player, a step that can't be shown can be passed but never counts as completed, so an exercise with one can be worked through to its last step but is not marked complete. The last step then says why and links back to the exercises.
