---
title: "Quiz answers have no edges and no visible choice in high contrast mode"
status: done
priority: medium
created: 2026-12-22
updated: 2026-12-22
labels: [frontend, accessibility, lessons]
---

# Quiz answers have no edges and no visible choice in high contrast mode

## Summary

With Windows High Contrast (forced colours) on, the answers of a lesson quiz have no outline, and the one you picked looks the same as the others. A learner who relies on that mode cannot see what they chose or whether it was marked right or wrong on the answer itself.

## Background

In `frontend/src/components/step-player/step-player.css`, `.sp-option` has `border: 0` and draws its edge, its chosen state (`.sp-option-on`) and its marks (`.pz-correct`, `.pz-incorrect`) with `box-shadow` and `background`. Forced colours remove both. The file's `@media (forced-colors: active)` block covers the progress dots and the primary button only.

`.sp-undo` and `.sp-leave` in the same file, the Undo button and the button that leaves the lesson, lose their edges for the same reason.

Screen readers are not affected: the answers are radios with `aria-checked`, and the verdict is announced. Found while working on the lesson player (pull request 210).

## Acceptance Criteria

- [x] With forced colours on, every quiz answer has a visible border
- [x] The chosen answer differs from the others by more than colour, for example by a thicker border in `Highlight`
- [x] After Check, a right and a wrong answer can be told apart from each other and from a merely chosen one, by more than colour
- [x] `.sp-undo` and `.sp-leave` have a visible border with forced colours on
- [x] The keyboard focus ring can still be told apart from the chosen state
- [x] Nothing changes when forced colours are off, in all three themes
- [x] Pictures of a quiz card in Chrome with forced colours emulated, light and dark, before and after, are described in the pull request: unchosen, chosen, right and wrong
- [x] `npm test`, `npm run type-check`, `npm run lint` and `npm run build` pass

## Implementation Notes

Extend the existing `@media (forced-colors: active)` block in `frontend/src/components/step-player/step-player.css`, using system colours (`ButtonText`, `CanvasText`, `Highlight`) as it already does. A border that appears only in this mode must not move the text when an answer is chosen, so keep its width constant or make up for it with padding or an inner outline.

If CSS alone cannot tell right from wrong, a mark such as a tick or a cross may be added in `frontend/src/components/step-player/QuizStep.tsx`, hidden from screen readers and shown in this mode only. Colour themes: `frontend/src/styles/`.

Playwright can emulate the mode with `page.emulateMedia({ forcedColors: 'active' })`.

## Scope Contract

- **Files in scope:** `frontend/src/components/step-player/step-player.css`, `frontend/src/components/step-player/QuizStep.tsx`, `frontend/src/components/step-player/StepPlayer.test.tsx`
- The look with forced colours off must not change

## Dependencies

None.

## Updates

### 2026-12-22

- Created.
- `.sp-leave` already had its border: it is also a `.sp-primary`, which pull request 210 covered. Confirmed in the pictures; no rule added.
- Done: borders on the answers and on Undo, a thick `Highlight` border on the chosen answer, and a tick or cross after Check.
