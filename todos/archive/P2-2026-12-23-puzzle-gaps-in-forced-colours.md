---
title: "Puzzle gaps and several lesson buttons cannot be seen in high contrast mode"
status: done
priority: medium
created: 2026-12-23
updated: 2026-12-23
labels: [frontend, accessibility, lessons]
---

# Puzzle gaps and several lesson buttons cannot be seen in high contrast mode

## Summary

With Windows High Contrast (forced colours) on, an empty gap in a puzzle is invisible, so a learner who relies on that mode cannot see where a piece goes. The pieces, the typed blanks, the Hint and close buttons and a few smaller parts of the lesson player have no edge either.

## Background

Forced colours remove `box-shadow` and replace the theme's fills. These rules draw their edge, and often their state, with those two only.

In `frontend/src/components/puzzle/puzzle.css`, which has no `@media (forced-colors: active)` block:

- `.pz-hole`, the empty gap, and its wrong and just-started-over states
- `.pz-chip`, a placed piece, and its wrong and armed (`.pz-armed`) states
- `.pz-field`, a typed blank, and its right and wrong states
- `.pz-token`, a piece in the bank; a used one (`.pz-token-used`) loses its fill and shadow to look used
- `.pz-key`, the key label on a piece
- `.pz-hint`, the Hint button, also used in the tutor chat

In `frontend/src/components/step-player/step-player.css`, whose block covers the progress dots, the primary button, the quiz answers and Undo:

- `.sp-icon-btn`, the close button
- `.sp-option-key`, the key label on a quiz answer
- `.sp-notice`
- `.sp-chat-pick`, a tutor choice in the chat, and its chosen state
- `.pz-undo-timer`, the bar that shows how long Undo is offered: a 2px background

The gaps, chips, fields, Hint, close button, key label and notice were noticed while doing pull request 220, which gave the quiz answers their borders. The bank's pieces, their key labels, the chat choices and the undo bar were found by reading the CSS and have not been seen in this mode: look at them first, and leave alone any that turn out fine.

In the same pictures, Check kept its disabled text colour on a phone-width screen after it became usable. That may come from how Chrome imitates the mode.

## Acceptance Criteria

- [x] With forced colours on, an empty gap, a placed piece, a typed blank and a piece in the bank each have a visible edge
- [x] A right and a wrong typed blank, and a right and a wrong placed piece, can be told apart from each other and from an unchecked one by more than colour
- [x] An armed piece differs from one that is not, and a used piece in the bank from an unused one, by more than colour
- [x] `.pz-hint`, `.sp-icon-btn`, `.sp-option-key`, `.pz-key`, `.sp-notice` and `.sp-chat-pick` have a visible edge, the chosen `.sp-chat-pick` differs from the others by more than colour, and `.pz-undo-timer` can be seen
- [x] The keyboard focus ring and the ring on a hinted gap can still be told apart from the states above
- [x] Placing, removing or checking a piece moves no text in this mode, and a code line with a field stays as tall as one without
- [x] Nothing changes when forced colours are off, in all three themes
- [x] The pull request says whether Check's text colour at phone width is a real fault, and fixes it if it is
- [x] Pictures of a drag puzzle and a typed puzzle in Chrome with forced colours emulated, light and dark, before and after, are described in the pull request: empty, filled, right and wrong
- [x] `npm test`, `npm run type-check`, `npm run lint` and `npm run build` pass

## Implementation Notes

Add a `@media (forced-colors: active)` block to `frontend/src/components/puzzle/puzzle.css` and extend the one in `frontend/src/components/step-player/step-player.css`, with system colours (`ButtonText`, `CanvasText`, `Highlight`). Follow the pattern of `.sp-option` there: border plus padding always add up to the usual size, so nothing moves when a state changes.

`.pz-field` is `box-sizing: content-box` with a fixed height inside a fixed line height, and its width is worked out in `frontend/src/components/puzzle/blankFields.ts`; a border adds to both unless padding or height gives it back.

A checked chip already swaps its remove icon for a tick when right (`blankFields.ts`, `.pz-okm`), but a wrong one keeps the same cross as an unchecked one. A typed blank has no mark, so right and wrong need something else, for example a solid against a dashed border.

`puzzle.css` also styles the exercise pages through `PuzzleCode.tsx`: check one of those too.

Playwright can emulate the mode with `page.emulateMedia({ forcedColors: 'active' })`. Real Windows High Contrast has not been tried.

## Scope Contract

- **Files in scope:** `frontend/src/components/puzzle/puzzle.css`, `frontend/src/components/step-player/step-player.css`, `frontend/src/components/puzzle/blankFields.ts`, `frontend/src/components/puzzle/PuzzleCode.test.tsx`
- The look with forced colours off must not change
- Typed blanks being told apart only by border colour outside this mode is a separate question

## Dependencies

None.

## Updates

### 2026-12-23

- Created.
- Done. CSS only. A lesson sends a wrong piece back to the bank at once, so what a learner sees marked wrong is the empty gap; the rule for a wrong piece still in its gap was checked by adding its class by hand.
- Check's stale text colour is a repaint fault in Chrome, real on screen under emulation; fixed with system colours. Real Windows High Contrast was not tried.
