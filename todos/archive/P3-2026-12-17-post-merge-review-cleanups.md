---
title: "Doc contradictions, stale sign-in browser tests and missing regression tests"
status: done
priority: low
created: 2026-12-17
updated: 2026-12-24
labels: [docs, tests, frontend, backend]
---

# Doc contradictions, stale sign-in browser tests and missing regression tests

## Summary

Fix the small doc errors and test gaps left from the post-merge review of PRs #188 to #190. No product behaviour changes.

## Background

Each point was checked against `main` on 2026-12-24.

**Docs**

- `docs/rate-limiting.md` contradicts itself about `Retry-After`. "DRF throttle endpoints" says the project chat's 429 is the only one that sets it, which is right. Further down, "There is deliberately no `Retry-After` header" names the account-lockout 429 as an exception too, but `AccountLocked` in `apps/api/views/auth.py` sets none.
- `docs/DOCKER_INTEGRATION.md`, "Docker Container Limits", calls 256 MB and 30 seconds the maximum. They are defaults: the paragraph just above says callers are clamped to 64–512 MB and 1–60 seconds.
- `docs/README.md`, "Where retired topics live now", sends readers of the archived keyboard-navigation guide to three files that say nothing about the keyboard. `docs/ACCESSIBILITY_TESTING.md` does.

**Browser tests**

- `e2e-tests/auth-protected-routes.spec.js`, signed-in side: its "protected" list holds `/courses`, which is public, and `/profile`, which is not a route. The signed-in deep link uses `/courses/python-basics/lesson-1`; the real path has `/lessons/` in it. Those parts pass without proving that a guard lets a member in.
- `logout` in `e2e-tests/helpers/auth.js` clicks the user-menu button, which is inside `hidden xl:flex` in `frontend/src/components/common/Navbar.jsx`. CI runs desktop only, but the two mobile projects in the Playwright config cannot log out.
- The multi-tab tests in `auth-protected-routes.spec.js` and `auth-logout.spec.js` close their pages but not the browser context they made.

**Tests that do not exist**

- `register` in `apps/api/auth_views.py`: that the user is rolled back when the `EmailAddress` write fails, and that sign-up still succeeds when `send_confirmation` raises.
- That opening the emailed confirmation link makes `can_use_ai` true.
- That `frontend/src/utils/api.js` does not retry a request with a `ReadableStream` body after a 401.
- That `frontend/src/pages/LoginPage.jsx` shows the demo sign-in only in development.

## Acceptance Criteria

- [x] `docs/rate-limiting.md`, `docs/DOCKER_INTEGRATION.md` and `docs/README.md` agree with the code and files they name, and the links in them work
- [x] The signed-in part of the protected-routes spec names only routes inside `ProtectedRoute` in `frontend/src/App.jsx`, and its deep link has the form of a real lesson path
- [x] `logout` works in the mobile projects through the mobile menu, and both multi-tab tests close their contexts
- [x] The Playwright sign-in specs pass for `chromium`, and the logout spec for one mobile project, or the pull request says what could not be run
- [x] New tests cover each point under "Tests that do not exist", and each fails when the behaviour it pins is removed
- [x] The touched Django tests and Vitest files, `npm run type-check`, ESLint on touched files and pre-commit on changed files pass

## Implementation Notes

Docs, browser tests and test coverage only. If a new test shows a product bug, stop and name it in the pull request instead of fixing it here.

Backend tests go in `apps/api/tests/test_signup_identifiers.py` or `apps/users/tests/test_ai_access.py`; frontend ones in `frontend/src/utils/api.test.js` and a new `frontend/src/pages/LoginPage.test.jsx`.

For the confirmation link, take the real URL from `mail.outbox`; do not set `verified` in the database. For the rollback, make the address write fail inside `register`'s atomic block and check that neither the user nor its profile remains.

`todos/P3-2026-12-24-docs-behind-the-december-changes.md` edits another part of `docs/rate-limiting.md`. Neither needs the other first.

## Scope Contract

- **Files in scope:** the three docs above; `e2e-tests/auth-protected-routes.spec.js`, `e2e-tests/auth-logout.spec.js`, `e2e-tests/helpers/auth.js`; the four test files in Implementation Notes
- No product code changes

## Dependencies

None.

## Updates

### 2026-12-17

- Created from the independent post-merge review of PRs #188 to #190. The grading findings are in `todos/P2-2026-12-17-executor-grading-hardening.md`.

### 2026-12-24

- Trimmed after the December `/todo` run. Gone: corrections to todos that are now archived (exercise publishing, billing, React shell, session and fetch, code output). Also gone: gating the two playground todos, which edits todos rather than docs or tests; those two name each other as dependencies, so no sweep starts either.
- Done. Opening the emailed link does not confirm by itself: it shows a page whose "Confirm Email" button does. The new test opens the link and submits that button's form.
