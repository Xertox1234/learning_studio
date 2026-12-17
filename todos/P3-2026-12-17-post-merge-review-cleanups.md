---
title: "Clean up post-merge review doc, todo and test blemishes"
status: backlog
priority: low
created: 2026-12-17
updated: 2026-12-17
labels: [docs, tests, frontend, backend]
---

# Clean up post-merge review doc, todo and test blemishes

## Summary

Fix the small factual, metadata and coverage leftovers the post-merge review found in the December 2026 audit work, without changing product behaviour outside test helpers.

## Background

The independent post-merge review of PRs #188–#190 found no blockers in the docs, todos or CI, but left a set of small items:

- `docs/rate-limiting.md` contradicts itself about lockout `Retry-After`: line 78 correctly says project chat is the only 429 that sets it, while line 147 calls the account-lockout 429 an exception. `apps/api/views/auth.py`'s plain `AccountLocked` exception sets no header; `apps/api/views/project_chat.py` does.
- `docs/DOCKER_INTEGRATION.md:51` and `:53` call 256 MB and 30 seconds "maximum", contradicting its own line 47 and `apps/api/services/code_execution_service.py`, which clamp callers to 64–512 MB and 1–60 seconds. The listed values are executor defaults.
- `docs/README.md:19` names the wrong successors for the archived keyboard-navigation guide. `.claude/rules/wagtail-pages.md`, the create-exercise skill and `frontend/src/components/code-editor/README.md` do not document keyboard behaviour; `docs/ACCESSIBILITY_TESTING.md` does.
- `todos/P2-2026-12-16-exercise-publish-validation.md` points tests at nonexistent `apps/blog/tests/`; blog tests live in `apps/blog/tests.py`, `apps/blog/test_embed_sanitization.py` and `apps/blog/test_seed_site.py`.
- Three gate-clear todos embed owner decisions that `todos/README.md` reserves for `human_led: true`: billing revocation policy, per-route demo deletion, and whether `/playground-legacy` is still wanted.
- `todos/P3-2026-12-16-react-shell-caching-and-embed-blocks.md` mixes backend and frontend work despite the rule that one todo is one pull request, and contains a self-contradictory "split into two PRs" instruction.
- `todos/P2-2026-12-16-frontend-session-and-fetch-honesty.md` says the audit-Highs api.js work should land first, but PR #189 already landed it; its line references and `docker/python-executor/execute_code.py` references in `todos/P2-2026-12-16-code-exec-output-and-result-honesty.md` have drifted.
- The authenticated side of `e2e-tests/auth-protected-routes.spec.js` still calls public `/courses` and nonexistent `/profile` "protected", so parts pass without proving a guard; its authenticated deep link kept the stale pre-`/lessons/` path. The logout helper in `e2e-tests/helpers/auth.js` only works at xl viewports because the user-menu button is inside `hidden xl:flex` in `frontend/src/components/common/Navbar.jsx`; CI is desktop-only, but local all-project runs fail mobile logout. Two edited multi-tab tests also leave their explicitly created browser contexts unclosed.
- Missing or hollow regression coverage: no failure-injection test pins the register transaction rollback in `apps/api/auth_views.py`; nothing makes `send_confirmation` raise to pin the swallowed-mail guard; no confirmation-link click-through proves verification flips `can_use_ai`; no `ReadableStream`-body test pins the retry guard in `frontend/src/utils/api.js`; the LoginPage demo-credentials DEV gate has no test; and broken-quiz (`kind: "broken"`) coverage should remain alongside broken-puzzle coverage after any refactors.

## Acceptance Criteria

- [ ] `docs/rate-limiting.md`, `docs/DOCKER_INTEGRATION.md` and `docs/README.md` agree with the code they cite; a link check over the changed docs passes
- [ ] `todos/P2-2026-12-16-exercise-publish-validation.md` names the real blog test files in both Implementation Notes and Scope Contract
- [ ] The billing-revocation, frontend-dead-surface and legacy-playground todos no longer expose unattended owner decisions to a sweep: each is gated with `human_led: true` plus a one-line `blocked_reason`, or split into a gate-clear part and a gated decision part; `scripts/todo-gate-check.sh <file>` output matches the chosen treatment
- [ ] `todos/P3-2026-12-16-react-shell-caching-and-embed-blocks.md` is split into backend and frontend todos that cross-reference each other and preserve every acceptance criterion, or narrowed to one side with the other side filed separately
- [ ] Stale dependency wording and drifted line references in `todos/P2-2026-12-16-frontend-session-and-fetch-honesty.md` and `todos/P2-2026-12-16-code-exec-output-and-result-honesty.md` are corrected without changing their scope
- [ ] The authenticated protected-route spec names routes that are actually guarded in `frontend/src/App.jsx`, the authenticated deep-link path matches a real protected lesson route, local mobile-project logout uses the mobile navigation, and both edited multi-tab tests close their contexts; `node_modules/.bin/playwright test --project=chromium --list` loads all four auth specs
- [ ] New tests fail if the named fix is removed: register rollback on `EmailAddress` failure; registration success when `send_confirmation` raises; confirmation-link click-through flipping `can_use_ai`; no retry for a `ReadableStream` body after a 401; and the LoginPage demo affordances absent outside `import.meta.env.DEV`
- [ ] Touched suites pass: the relevant Django registration/access tests, targeted Vitest files, `npm run type-check`, ESLint on touched frontend files, and pre-commit on all changed files

## Implementation Notes

This is deliberately docs, todo metadata, e2e helpers/specs and test coverage only. Do not change runtime behaviour to make a new test pass; if a new test exposes a product bug, stop and file or name that separately rather than expanding scope silently.

Files: `docs/rate-limiting.md`, `docs/DOCKER_INTEGRATION.md`, `docs/README.md`; the existing todos named in Background; `e2e-tests/auth-protected-routes.spec.js`, `e2e-tests/auth-logout.spec.js`, `e2e-tests/helpers/auth.js`; targeted tests in `apps/api/tests/test_signup_identifiers.py`, `apps/users/tests/test_ai_access.py` or the nearest existing auth test modules, `frontend/src/utils/api.test.js`, and a new `frontend/src/pages/LoginPage.test.jsx` if no closer LoginPage test exists by then. Read `todos/README.md` before editing gates: `human_led` means a person must name a todo to `/todo-fast`, and an executor never edits gates to get work moving. Adding a gate here is the point of the criterion; removing one is not authorized by this todo.

For the confirmation click-through, use the real allauth confirmation URL/key from `mail.outbox` rather than flipping `verified` in the database. For rollback, force the address write to fail inside `register`'s atomic block and assert neither the user nor its profile remains.

## Scope Contract

- **Files in scope:** `docs/rate-limiting.md`, `docs/DOCKER_INTEGRATION.md`, `docs/README.md`; `todos/P2-2026-12-16-billing-transactions-and-revocation.md`, `todos/P2-2026-12-16-code-exec-output-and-result-honesty.md`, `todos/P2-2026-12-16-exercise-publish-validation.md`, `todos/P2-2026-12-16-frontend-session-and-fetch-honesty.md`, `todos/P3-2026-12-16-frontend-dead-surface-and-bundle.md`, `todos/P3-2026-12-16-legacy-playground-honesty.md`, `todos/P3-2026-12-16-react-shell-caching-and-embed-blocks.md` plus any split files replacing it; `e2e-tests/auth-protected-routes.spec.js`, `e2e-tests/auth-logout.spec.js`, `e2e-tests/helpers/auth.js`; targeted test files named in Implementation Notes, including a new `frontend/src/pages/LoginPage.test.jsx` if needed
- No runtime/product code changes
- Do not weaken an existing acceptance criterion while correcting a todo; preserve the work when splitting or gating it

## Dependencies

None. Do this before a `/todo` sweep reaches the billing, dead-surface or legacy-playground todos, because their gate treatment is one of its criteria.

## Updates

### 2026-12-17

- Created from the independent post-merge review of PRs #188–#190. The executor grading findings from that review are filed separately in `todos/P2-2026-12-17-executor-grading-hardening.md` because they are larger and human-led.
