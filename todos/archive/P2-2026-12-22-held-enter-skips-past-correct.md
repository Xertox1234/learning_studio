---
title: "Holding Enter in a puzzle gap can skip past the Correct message"
status: done
priority: medium
created: 2026-12-22
updated: 2026-12-22
labels: [frontend, lessons]
---

# Holding Enter in a puzzle gap can skip past the Correct message

## Summary

A learner who types an answer and keeps Enter pressed a little too long can be moved to the next card before reading "Correct" and the explanation. A held key should never run on past what a check said.

## Background

The gap's own key handler, `frontend/src/components/puzzle/blankFields.ts` (the `keydown` listener on the input), calls `onEnter()` for every Enter without looking at `e.repeat`. In a lesson, `onEnter` in `frontend/src/components/step-player/PuzzleStep.tsx` runs the primary action. That is Check first and, once the answer is right, Continue. The input is only made read-only after a right answer, so it keeps the focus and the repeats keep arriving.

Ctrl/Cmd+Enter already has this guard: `StepFooter.tsx` returns early on `e.repeat`, with the reason in a comment.

Found by reading the code while fixing the lesson player (pull request 210). It has not been tried in a browser. The first criterion's test, run on the unchanged code, settles it.

## Acceptance Criteria

- [x] A test in `frontend/src/components/step-player/PuzzleStep.test.tsx` sends one Enter and then repeated Enters (`repeat: true`) in a typed gap with a right answer: the card shows "Correct" and does not move on. The test fails on the code as it is today
- [x] A test shows that a second, separate press of Enter still continues
- [x] A held Enter in a gap still does not start a new line or submit anything else on the page
- [x] The exercise page, which passes its own `onEnter` through `frontend/src/components/code-editor/FillBlankPuzzle.tsx`, checks once for a held Enter
- [x] `npm test`, `npm run type-check` and `npm run lint` pass

## Implementation Notes

The likely fix is one line in `frontend/src/components/puzzle/blankFields.ts`: keep `e.preventDefault()` and skip `onEnter()` when `e.repeat` is true. This covers every caller.

If the test does not fail on today's code, say why in `## Updates` before changing anything.

Holding Enter while the Check button itself has the focus is the browser pressing the button repeatedly. Look at whether it skips the message too. Fix it here only if the fix is as small; otherwise report it.

## Scope Contract

- **Files in scope:** `frontend/src/components/puzzle/blankFields.ts`, `frontend/src/components/step-player/StepFooter.tsx`, `frontend/src/components/step-player/PuzzleStep.test.tsx`, `frontend/src/components/puzzle/PuzzleCode.test.tsx`
- What Ctrl/Cmd+Enter does must not change

## Dependencies

None.

## Updates

### 2026-12-22

- Created.
- The first test failed on the unchanged code (`onNext` called twice), so the fault was real. It was also reproduced in Chrome 159: Enter held for 1.5 seconds in the gap ended on card 2.
- Holding Enter on the focused Check button skipped the message in Chrome too. The fix was as small, so it is in `StepFooter.tsx`. A held Space only presses on release and never skipped.
- The exercise page already checked once for a held Enter, because it stops accepting a check after the first. A test in `FillBlankPuzzle.test.tsx` now keeps it so.
