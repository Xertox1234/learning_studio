---
title: "CI does not type-check the browser course check"
status: done
priority: low
created: 2026-12-22
updated: 2026-12-22
labels: [frontend, ci]
---

# CI does not type-check the browser course check

## Summary

`frontend/tests/course-check/course.spec.ts` is TypeScript that no `tsc` run covers, so a change in the app or in Playwright's types can break it unnoticed until someone checks a course.

## Background

`frontend/tsconfig.json` includes only `src/**` and the two Vite config files. The spec is run by `scripts/check-course.sh` on a developer's machine and never in CI. On 2026-12-22 it passed a one-off `tsc` run with the strict settings, so adding it should need no fixes.

## Acceptance Criteria

- [x] `npm run type-check` covers `frontend/tests/course-check/*.ts` with the strict settings, and fails when a type error is put into the spec
- [x] The Frontend CI workflow runs it through that same command
- [x] The spec is still left out of the production build and of Vitest

## Implementation Notes

Files: `frontend/tsconfig.json`, or a small `frontend/tsconfig.course-check.json` that extends it, and the `type-check` script in `frontend/package.json`. The spec imports the app's own wording files, so the app's settings must apply to it.

## Scope Contract

- **Files in scope:** `frontend/tsconfig*.json`, `frontend/package.json`
- Running the course check itself in CI is not part of this

## Dependencies

None.

## Updates

### 2026-12-22

- Created from what was noticed while building the HTML course and the course opening.
- Added `tests/course-check/*.ts` to `include` in `frontend/tsconfig.json`. A type error put into the spec passed `npm run type-check` before the change and failed it after.
