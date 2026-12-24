---
title: "Exercise list: search and filters never reach the server"
status: done
priority: medium
created: 2026-12-24
updated: 2026-12-24
labels: [frontend]
---

# Exercise list: search and filters never reach the server

## Summary

Searching or filtering on `/exercises` changes the address but not the list, because the request leaves the choices out.

## Background

`fetchExercises` in `frontend/src/pages/WagtailExerciseListPage.jsx` takes the page number from `searchParams`, but `search`, `difficulty`, `type` and `language` only from its own `params` argument, and the effect calls `fetchExercises()` with no argument. The server's `exercises_list` (`apps/api/views/wagtail.py`) already reads all four. The inputs are also filled from the address only once, so Back leaves them showing the old choice. Found while reading the code; older than the December run.

## Acceptance Criteria

- [x] A Vitest test opens the page with `?search=loop&difficulty=beginner&type=coding&language=python` and sees all four in the request
- [x] Choosing a filter, searching and clearing the filters each send a request that matches the address; a test covers each
- [x] After Back or Forward, the search box and the three selects show what the address says
- [x] Paging keeps the search and the filters

## Implementation Notes

File: `frontend/src/pages/WagtailExerciseListPage.jsx`, with its test beside it. Let `searchParams` be the single source for the request. Keep the `latestRequest` guard, which drops late answers. Note that choosing a filter also sets `page` to 1.

## Scope Contract

- **Files in scope:** `frontend/src/pages/WagtailExerciseListPage.jsx` and its test
- No change to the server or the page's look

## Dependencies

- `todos/P2-2026-12-16-frontend-session-and-fetch-honesty.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
- Done. Choosing a filter also submits text typed in the search box but not yet entered, so the box, the address and the list agree. Search together with a filter needs the server fix in pull request #247.
