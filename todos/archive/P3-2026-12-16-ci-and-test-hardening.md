---
title: "CI and test hardening: pins, lock drift, vacuous tests, integration gaps"
status: done
priority: low
created: 2026-12-16
updated: 2026-12-24
labels: [backend, frontend]
---

# CI and test hardening: pins, lock drift, vacuous tests, integration gaps

## Summary

CI is honest and broad, but several gates exist only as comments, two test files assert source text instead of behaviour, and the Stripe/AI call layers have no test against their real shapes.

## Background

From the December 2026 code audit. Known-dangerous scripts (`scripts/update_security_patches.sh`, `scripts/update_vite_major.sh` — they now *downgrade* dependencies) are flagged here too because their docs were archived in the docs cleanup; deleting them is part of this todo. CI: no check that `requirements.txt` matches the `.in` files (`.github/workflows/backend-ci.yml` ~:118 admits it; the compile script needs a sibling `plant_id_community` checkout); ESLint warnings don't fail (`frontend-ci.yml` ~:45, "138 when it was added") and nothing passes `--max-warnings`; every GitHub Action is pinned by mutable major tag (incl. third-party `anthropics/claude-code-action@v1`), runners float; prod runs Postgres 15 while CI tests on 18; `requirements.in` is fully unpinned so a recompile can jump majors unreviewed; no coverage gate. Tests: `test_rce_vulnerability_fix.py` (~:46) greps source for strings (including asserting a comment exists) and accepts a 500 where it claims to require 503; `test_code_execution_security.py` (~:173) similar. The Stripe gateway layer itself (`apps/billing/gateway.py`) is mocked by every test — SDK call shapes unproven until production; the OpenRouter request shape rests on one hand-built fake (`test_project_chat_service.py` ~:296). Threaded `TransactionTestCase`s with `time.sleep(0.3)` and a wall-clock-midnight computation are the likely first flakes. CI comments claim "286 tests, 1 skipped" against ~898 methods and zero skips.

## Acceptance Criteria

- [x] `scripts/update_security_patches.sh` and `scripts/update_vite_major.sh` deleted (with `scripts/README.md` fixed to match: no `validate_indexes.py`, `.venv` not `venv/`)
- [x] GitHub Actions pinned to commit SHAs (at minimum third-party ones), runner versions pinned consistently
- [x] A lock-drift check exists (compile in CI with the sibling checkout provided, or diff a frozen hash) and ESLint runs with `--max-warnings` at today's count, ratcheting down
- [x] Source-grep security tests replaced by behavioural assertions (delete the comment-existence ones); the 503 assertion is exact
- [x] At least one test exercises `apps/billing/gateway.py` call shapes against a fake at the `StripeClient` boundary (not `gateway.*`), so SDK bumps break loudly
- [x] CI Postgres and prod Postgres majors aligned (one direction or the other, decided in the PR)

## Implementation Notes

Files: `.github/workflows/*.yml`, `scripts/**`, `apps/api/tests/test_rce_vulnerability_fix.py`, `apps/api/tests/test_code_execution_security.py`, `apps/billing/tests/**`, `requirements.in` (bounds only if trivially safe). Verify workflow edits by reading them against the local equivalents (`pre-commit run --all-files`, `manage.py test`, `npm` scripts) since Actions can't run here. The flaky-test smells are notes, not required fixes, unless one is cheap.

## Scope Contract

- **Files in scope:** `.github/workflows/**`, `scripts/**`, the named test files
- No application behaviour changes.

## Dependencies

None.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium/Low findings, tests/infra/CI).

### 2026-12-24

- Done. PostgreSQL: CI moved to 15, the major version production's compose file runs; the whole suite passes on it.
- The lock check compiles again against `plant_id_community`'s lock at the commit `requirements.in` pins (`scripts/check-requirements-lock.sh`).
- ESLint's limit starts at 76 warnings, the count today.
- Left as notes: the flaky-test smells, a coverage gate and version bounds in `requirements.in`. None is an acceptance criterion.
