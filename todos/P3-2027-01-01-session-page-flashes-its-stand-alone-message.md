---
title: "A practice session shows its stand-alone message while it loads in the app"
status: backlog
priority: low
created: 2027-01-01
updated: 2027-01-01
labels: [frontend, mobile, practice]
---

# A practice session shows its stand-alone message while it loads in the app

## Summary

When the phone app opens a practice session, the page can show "This page is part of the Learning Studio app." for a moment before the session appears. That line is meant for someone who opens the page outside the app. Inside the app, show nothing but the page's dark ground until the session is handed over.

## Background

`frontend/practice.html` has the line in a paragraph, `#alone`, that is visible from the start. `frontend/src/practice/main.ts` hides it in `open()`, which runs only when the app hands the session over. Until then the learner reads a message that tells them they are in the wrong place.

Seen on 2027-01-01 on an iPad (A16) simulator, in a debug build of the app against the local site: on the first session opened after the app started, the line was on screen about two seconds after the tap. A second session opened at once, without it. So it has been seen once, on a cold start of a debug build. How long it lasts on a real phone in a release build is not known, and the owner played sessions on an iPhone without mentioning it.

It was found while checking the wide-screen change to the app, which touches nothing under `frontend/`, and was left because this page is security code with a review rule of its own.

## Acceptance Criteria

- [ ] With `window.PracticeApp` there and no session handed over yet, the line is not shown: a test in `frontend/src/practice/main.test.ts` fails before the change and passes after it
- [ ] Without `window.PracticeApp` the line is still shown, with its words unchanged: the test "outside the app shows what it is and nothing else" in `frontend/src/practice/main.test.ts` checks that too (today it only checks that `#app` is hidden), and passes
- [ ] The page stays free of inline script and inline style, and `PRACTICE_SESSION_CSP` is unchanged
- [ ] `npm test`, `npm run type-check` and `npm run build` pass in `frontend/`, and with that build `npx playwright test -c playwright.practice.config.js` passes
- [ ] `manage.py check_sessions` passes, and the tests of the page's view in `apps/frontend/tests.py` pass

## Implementation Notes

- The page is `frontend/practice.html`, its script is `frontend/src/practice/main.ts` and its styles are `frontend/src/practice/practice.css`.
- `main.ts` already knows at its first line of work whether it is in the app: `const app = window.PracticeApp`. The app adds that channel in `mobile/lib/features/practice/services/session_page.dart` before it loads the page ("The page looks for this once, as it loads"), so the page can tell the two cases apart as soon as its script runs.
- One way: leave the paragraph `hidden` in the HTML and show it from the branch where there is no `PracticeApp`. Weigh that a page whose script fails to load then shows nothing at all.
- The script is a module, so anything the HTML shows is on screen until the script has been fetched and run. A fix in `main.ts` alone shortens the flash and does not end it.
- This page is security code: see "Practice session player" in `CLAUDE.md`. The change gets the review pass however small it is.

## Scope Contract

- **Files in scope:** `frontend/practice.html`, `frontend/src/practice/main.ts`, `frontend/src/practice/main.test.ts`, `frontend/src/practice/practice.css`
- The words of the line do not change.
- `PRACTICE_SESSION_CSP` and `apps/frontend/views.py` do not change.
- Nothing under `mobile/` changes.

## Dependencies

None.

## Updates

### 2027-01-01

- Created.
