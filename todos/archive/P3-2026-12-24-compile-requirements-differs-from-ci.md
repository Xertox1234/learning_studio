---
title: "compile-requirements.sh can write locks that CI refuses"
status: done
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [tooling, ci]
---

# compile-requirements.sh can write locks that CI refuses

## Summary

The script constrains the locks with whatever `plant_id_community` checkout sits next to the repository; CI uses the commit pinned in `requirements.in`. Following `CLAUDE.md` can therefore give a red check.

## Background

`scripts/compile-requirements.sh` defaults `SHARED_LOCK` to `../plant_id_community/backend/requirements.txt`. `scripts/check-requirements-lock.sh` downloads that file at the pinned commit. The two agree only when the sibling checkout is at that commit. With no sibling checkout, the script compiles without constraints and does not say so.

## Acceptance Criteria

- [x] Run without `SHARED_LOCK`, `scripts/compile-requirements.sh` uses the lock at the commit pinned in `requirements.in`, whatever is next to the repository
- [x] Setting `SHARED_LOCK` still works
- [x] If the pinned lock can't be fetched, the script stops with a clear message and changes no lock
- [x] `scripts/check-requirements-lock.sh` passes right after a compile, and the commit lookup exists in one place only

## Implementation Notes

Files: `scripts/compile-requirements.sh`, `scripts/check-requirements-lock.sh`. The sibling checkout may hold the pinned commit already (`git show <commit>:backend/requirements.txt`), which avoids the network. The check calls the compile script, so avoid a loop.

## Scope Contract

- **Files in scope:** the two scripts
- The locks themselves do not change

## Dependencies

- `todos/P3-2026-12-16-ci-and-test-hardening.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
- Done. `compile-requirements.sh` now looks up the pin and downloads the lock itself; the check runs that script on a copy. The sibling checkout is not read at all: a compile needs GitHub for `wagtail-forum` anyway.
