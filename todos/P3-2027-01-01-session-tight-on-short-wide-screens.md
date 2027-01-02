---
title: "A practice session is a tight fit on a short, wide screen"
status: backlog
priority: low
created: 2027-01-01
updated: 2027-01-01
labels: [frontend, mobile, practice]
---

# A practice session is a tight fit on a short, wide screen

## Summary

On a tablet or an unfolded phone lying on its side, a practice session's page card reaches a little onto the words below it. Give the session player rules for a screen that is wide and short, and add such screens to its browser test.

## Background

The phone app asks for an upright screen while a session plays (`mobile/lib/features/practice/screens/session_round_screen.dart`). An iPad, and an Android screen 600 wide or more at target version 36, do not obey that, so on those a session can be played sideways.

The player (`frontend/src/practice/practice.css`) keeps itself to a column 520 wide and has rules for three bands of height. Those bands were tuned for phones, where a short screen is also narrow and its letters are small. On a wide screen the letters are at their largest, so the same height holds less.

Found on 2027-01-01 by playing every session through `frontend/tests/practice/sessions.spec.ts` with these sizes in place of its own: 1180 by 820, 820 by 1180, 1133 by 744, 960 by 600, 841 by 701 and 701 by 841. Of 48 plays, 43 passed. The five that did not:

- `lost-cat` at 841 by 701 and `set-list` at 1133 by 744 and 841 by 701: "the page is on the words by 2".
- the test-only script `shelf` at 841 by 701 (by 10) and at 960 by 600 (by 50, 17 and 33).

Nothing is hidden and every session can be finished, so it was left out of the wide-screen change to the app.

## Acceptance Criteria

- [ ] `SIZES` in `frontend/tests/practice/sessions.spec.ts` has at least 1133 by 744, 960 by 600 and 841 by 701 beside the phones
- [ ] `npx playwright test -c playwright.practice.config.js` passes in `frontend/` on a fresh build, every session and `shelf` included
- [ ] The four phone sizes look as they did: the pictures kept with `PRACTICE_STILLS` before and after are the same for them
- [ ] `manage.py check_sessions` passes

## Implementation Notes

- The rules are at the end of `frontend/src/practice/practice.css`, under "Phones of every height". The bands are `max-height: 840px`, `690px` and `600px`. A rule on both width and height, such as `(min-width: 521px) and (max-height: 760px)`, can give a wide screen the next tighter band.
- `frontend/src/practice/` is security code (root `CLAUDE.md`, "Practice session player"): the change gets the review pass, and the page's policy `PRACTICE_SESSION_CSP` is not touched.
- A layout that uses the width, with the code beside the page, is a different and larger piece of work that waits on the owner. It is not this todo.
- The Playwright run starts Chrome, which the Claude Code sandbox stops. Run it outside the sandbox.

## Scope Contract

- **Files in scope:** `frontend/src/practice/practice.css`, `frontend/tests/practice/sessions.spec.ts`
- The scripts in `content/practice/` do not change.
- The phone app does not change.

## Dependencies

None.

## Updates

### 2027-01-01

- Created.
