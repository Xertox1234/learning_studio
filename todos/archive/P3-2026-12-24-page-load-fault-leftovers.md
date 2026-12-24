---
title: "Page loading: late lesson answers, wrong Not Found headings, lost focus"
status: done
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [frontend, accessibility]
---

# Page loading: late lesson answers, wrong Not Found headings, lost focus

## Summary

Three small faults in how pages load were outside the todo that fixed the rest.

## Background

- `frontend/src/pages/WagtailLessonPage.jsx`: `fetchLesson` has no guard against late answers, so moving quickly between lessons can show the previous one.
- `BlogPostPage.jsx`, `StepBasedExercisePage.jsx`, `WagtailExercisePage.jsx` and `WagtailCourseDetailPage.jsx` in `frontend/src/pages/` head every failure "... Not Found", also when the server or the network failed. The text under it is correct.
- `frontend/src/components/auth/ProtectedRoute.jsx`: after a successful "Try again" the button disappears and keyboard focus is not moved into the page that opens.

All read from the code, not reproduced in a browser.

## Acceptance Criteria

- [x] A test answers two lesson requests in the wrong order and sees the lesson that was asked for last, with no error or loading state from the other
- [x] The four pages say "Not Found" only for a 404; any other failure gets a heading that says the page could not be loaded. Tests cover a 404 and a 500
- [x] After a successful "Try again", focus is on the main content or heading of the page that opens, not on `body`; a test covers it

## Implementation Notes

Use the late-answer pattern already in `frontend/src/pages/WagtailExerciseListPage.jsx` (`latestRequest`). The lesson page also records progress, so check that a dropped answer does not record anything for the wrong lesson.

## Scope Contract

- **Files in scope:** the six files named in Background and their tests
- No change to the API or to when a visitor is sent to log in

## Dependencies

- `todos/P2-2026-12-16-frontend-session-and-fetch-honesty.md`
- `todos/P2-2026-12-16-frontend-sanitize-and-redirect-hardening.md`
- `todos/P2-2026-12-16-puzzle-quiz-robustness.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
- Done. All three faults are fixed and covered by tests; the headings and the focus were also checked in Chrome against a build with made-up API answers.
