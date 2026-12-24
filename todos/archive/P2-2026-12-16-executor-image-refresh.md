---
title: "Executor image: Python 3.13, current pins, no compilers, built out-of-band"
status: done
priority: medium
created: 2026-12-16
updated: 2026-12-23
labels: [backend, code-execution]
---

# Executor image: Python 3.13, current pins, no compilers, built out-of-band

## Summary

The image that runs untrusted learner code is Python 3.11 with 2023-pinned vulnerable packages and a C toolchain, is built lazily inside a learner's request, and is never refreshed once any image with its name exists.

## Background

From the December 2026 code audit. `docker/python-executor/Dockerfile` (~:3) is unpinned `python:3.11-slim` (the app and teaching target are 3.13), pins `requests==2.31.0`, `pillow==10.0.0`, `numpy==1.24.3` etc (~:24), and installs `gcc`/`g++` (~:15) — all importable/usable by learner code, none needed by the stdlib-only teaching allowlist. `apps/learning/docker_executor.py` calls `build_executor_image()` on every run (~:122), which succeeds immediately if any image with the mutable name exists (~:62) — so `execute_code.py`/Dockerfile fixes silently never take effect — and otherwise builds (pull + apt + pip, no timeout, no lock) inside a request. Containers also get `cap_add=["SETUID","SETGID"]` (~:180) the runner never uses.

## Acceptance Criteria

- [x] Executor `Dockerfile` is on Python 3.13 (matching lessons), with current pins, no compiler toolchain, and only packages the curriculum actually needs (justify each kept package)
- [x] The image is built/tagged out-of-band (deploy/CI step or an explicit management command), versioned (tag includes a hash/version so changes take effect), and a run with a missing image answers 503 quickly instead of building for minutes
- [x] `cap_add` SETUID/SETGID removed (with the suite still passing)
- [x] `docs/DOCKER_INTEGRATION.md` and `.claude/rules/code-execution.md` updated to match

## Implementation Notes

Files: `docker/python-executor/Dockerfile`, `apps/learning/docker_executor.py`, `.github/workflows/docker-image.yml`, `docs/DOCKER_INTEGRATION.md`, `.claude/rules/code-execution.md`. Read `.claude/rules/code-execution.md` first. Verify first what the in-container allowlist actually imports before cutting packages (numpy/pandas may be load-bearing for lessons — grep lesson seeds/content). Existing CI (`docker-image.yml`) already smoke-runs real code; keep that.

## Scope Contract

- **Files in scope:** `docker/python-executor/**`, `apps/learning/docker_executor.py`, `.github/workflows/docker-image.yml`, the two docs named above
- Resource limits and the 503 contract unchanged.

## Dependencies

None.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium findings, tests/infra + code execution).

### 2026-12-23

- Done. The image is `python:3.13.18-slim-trixie` pinned by digest, with no added packages: `safe_import` allows ten standard-library modules only, so none of the old ones could be imported by a lesson.
- `docker/python-executor/build.sh` builds and tags it with a hash of its sources; the app asks for that tag and never builds or pulls.
- `docker-compose.prod.yml` lost its build-only `code-executor` service, which built a tag the app no longer uses.
