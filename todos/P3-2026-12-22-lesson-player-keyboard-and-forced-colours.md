---
title: "Lesson player: held Enter, a missing focus ring and forced colours"
status: backlog
priority: low
created: 2026-12-22
updated: 2026-12-22
labels: [frontend, accessibility]
---

# Lesson player: held Enter, a missing focus ring and forced colours

## Summary

Three small accessibility faults in the lesson player: a held shortcut can run through several cards, the card shows no focus when it takes it, and the progress dots and main button lose their shape in Windows high contrast.

## Background

In `frontend/src/components/step-player/`: (1) the Mod+Enter handler in `StepFooter.tsx` does not look at `event.repeat`, so holding the keys down can check an answer and go on past what it said, or skip reading cards. The hint button, the piece bank and the welcome page already ignore repeats. (2) `.sp-stage` in `step-player.css` has `outline: none` with no `:focus-visible` rule, and `StepPlayer.tsx` moves focus to it on each new card, so a keyboard user cannot see where they are. (3) With `forced-colors: active` the dots of `.sp-progress` are drawn only with backgrounds and shadows, which that mode removes, and `.sp-primary` has no border. The welcome, the tour and the Dashboard handle this mode already.

## Acceptance Criteria

- [ ] Holding Cmd+Enter or Ctrl+Enter acts once until the keys are released; a test in the step player sends a repeated `keydown` and sees no second step
- [ ] When a new card takes focus after a key press, a focus indicator is visible; after a mouse click there is none
- [ ] With `forced-colors: active`, the done, current and coming dots can be told apart, and Start, Check and Continue have a visible edge; checked in Chrome with that mode emulated
- [ ] The normal look of the three themes does not change

## Implementation Notes

Files: `frontend/src/components/step-player/StepFooter.tsx`, `StepPlayer.tsx`, `step-player.css`. `frontend/src/pages/CourseWelcomePage.tsx` and `frontend/src/components/tour/tour.css` show how the newer screens do both. `preventDefault` must still be called on a repeated key, so that it does not press the focused button.

## Scope Contract

- **Files in scope:** `frontend/src/components/step-player/**`
- No change to when a card counts as answered, to points or to wording

## Dependencies

None.

## Updates

### 2026-12-22

- Created from what was noticed while building the HTML course and the course opening.
