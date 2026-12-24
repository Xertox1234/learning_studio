---
title: "CLAUDE.md and the rate-limit table are behind the December changes"
status: done
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [docs]
---

# CLAUDE.md and the rate-limit table are behind the December changes

## Summary

Setup and CI notes miss a step a new checkout now needs, and one table misses a limit.

## Background

- `CLAUDE.md`, first-time setup: no mention of `docker/python-executor/build.sh`, without which Run answers 503.
- `CLAUDE.md`, the paragraph on CI: no mention of the requirements lock check (`scripts/check-requirements-lock.sh`) or ESLint's warning limit.
- `docs/rate-limiting.md`, DRF throttle table: the `file_upload` row names only `upload_avatar`; `PATCH /api/v1/users/me/` now counts against the same 10 a minute.

## Acceptance Criteria

- [x] `CLAUDE.md`'s first-time setup runs `docker/python-executor/build.sh` and says when to run it again
- [x] `CLAUDE.md`'s CI paragraph names the lock check and the ESLint warning limit
- [x] The `file_upload` row in `docs/rate-limiting.md` names both routes

## Implementation Notes

Files: `CLAUDE.md`, `docs/rate-limiting.md`. The executor image pull request (#234) suggests wording for the first line. Keep each addition to a line or two.

## Scope Contract

- **Files in scope:** the two files above
- Docs only

## Dependencies

- `todos/P2-2026-12-16-executor-image-refresh.md`
- `todos/P2-2026-12-16-user-profile-api-hardening.md`
- `todos/P3-2026-12-16-ci-and-test-hardening.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
- Done. The ESLint limit's number is left to `frontend-ci.yml`, because it goes down as warnings are fixed.
