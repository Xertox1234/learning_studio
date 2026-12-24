---
title: "Frontend session/fetch honesty: logout, error shapes, races, stray fetches"
status: done
priority: medium
created: 2026-12-16
updated: 2026-12-24
labels: [frontend]
---

# Frontend session/fetch honesty: logout, error shapes, races, stray fetches

## Summary

Logout can claim success while the session cookies survive, write failures lose the server's reason, page fetches race without cancellation, and three pages bypass the API client (and its credentials) entirely.

## Background

From the December 2026 code audit. (1) `AuthContext.jsx` (~:188) swallows a failed logout POST and still sets `user=null` — httpOnly cookies survive, so the session resurrects for the next device user; its `checkAuth` (~:134) treats network/500 errors as a real 401 and bounces signed-in users to /login; logout also doesn't clear the React Query cache (`App.jsx` ~:41). (2) Only `api.get` attaches `error.response` (`frontend/src/utils/api.js` ~:199); `post/put/delete` throw bare Errors (~:223), so callers reading `err.response.data.error` (e.g. enroll in `WagtailCourseDetailPage.jsx` ~:138) always show a generic alert. (3) No `AbortController` anywhere in `pages/`/`utils/`/`projects/` — filter/slug changes can render the previous course/exercise under the new URL. (4) `WagtailExercisePage.jsx`, `StepBasedExercisePage.jsx`, `WagtailExerciseListPage.jsx` (~:55 each) use raw `fetch` without `credentials:'include'` or 401 handling, and dev-origin detection disagrees across files (ports 3000–3002 vs 3000-only vs `import.meta.env.DEV`).

## Acceptance Criteria

- [x] Failed logout surfaces visibly (and the UI doesn't claim signed-out); `checkAuth` distinguishes 401 from transient errors; React Query cache is cleared on logout — each with tests
- [x] `api.post/put/delete` errors carry the parsed server body in the same shape as `api.get`; enroll failures show the server's reason
- [x] Page-level data loads for courses/blog/exercise pages cancel or ignore stale responses (AbortController or sequence guard), with a test or a documented manual check
- [x] The three raw-`fetch` pages go through the shared client (getting credentials, renewal and error shape for free)

## Implementation Notes

Files: `frontend/src/contexts/AuthContext.jsx`, `frontend/src/utils/api.js`, `frontend/src/pages/**` named above, `frontend/src/App.jsx` (query client), tests. Builds on the audit-Highs api.js work (params + renewal inside `apiRequest`) — sequence after that lands. Note `useLessonPosition`/`projects/api.ts` already model honest failed-save state; imitate them.

## Scope Contract

- **Files in scope:** `frontend/src/contexts/AuthContext.jsx`, `frontend/src/utils/api.js`, `frontend/src/App.jsx`, the named pages, tests
- No visual redesign; copy changes limited to error/success messaging honesty.

## Dependencies

The audit-Highs frontend fix (api.js params/renewal) should land first to avoid conflicts in `api.js`.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium/Low findings, frontend core).

### 2026-12-24

- Done. Two things outside the four criteria were seen and left: `WagtailLessonPage.jsx` has the same late-answer race in `fetchLesson`, and `WagtailExerciseListPage.jsx` never sends its search and filters to the server.
