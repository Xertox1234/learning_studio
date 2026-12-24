---
title: "Code execution: cap output size and report failures honestly"
status: done
priority: medium
created: 2026-12-16
updated: 2026-12-23
labels: [backend, code-execution]
---

# Code execution: cap output size and report failures honestly

## Summary

Learner output is unbounded end-to-end, learner exceptions report `success: True`, and CPU timeouts are mislabelled as memory errors.

## Background

From the December 2026 code audit. In-container output accumulates in an unbounded `StringIO` (`docker/python-executor/execute_code.py` ~:241) and the host decodes `container.logs()` whole (`apps/learning/docker_executor.py` ~:205) — a print loop can push up to the 256MB container limit into a Django worker per request, at 10 runs/min/user. Also: `execute_code.py` (~:258) catches learner exceptions and returns `"success": True`; exit 137 is always labelled "Memory limit exceeded" (`docker_executor.py` ~:199) though `RLIMIT_CPU` exhaustion also SIGKILLs. And `CodeExecutionService.execute_code` defaults `use_cache=True` (`apps/api/services/code_execution_service.py` ~:93) although every current caller passes `False` — the next caller gets stale/cross-user cached results for nondeterministic code (`random`/`datetime` are allowlisted).

## Acceptance Criteria

- [x] Output is truncated at a named cap (in-container and/or host logs read) with a visible "output truncated" marker; a test proves a print-loop result stays under the cap
- [x] A learner exception yields `success: False` at the run endpoint, pinned by a test
- [x] Exit-137 messaging no longer claims memory when the cause was CPU, or says limits generically
- [x] `use_cache` defaults to `False` in the service (callers opt in explicitly)

## Implementation Notes

Files: `docker/python-executor/execute_code.py`, `apps/learning/docker_executor.py`, `apps/api/services/code_execution_service.py`, tests in `apps/learning/tests/` and `apps/api/tests/`. Read `.claude/rules/code-execution.md` first — Docker-only, no fallback, 503 contract unchanged. Check what the frontend does with `success` before flipping it (search `frontend/src` for the execute response handling).

## Scope Contract

- **Files in scope:** `docker/python-executor/**`, `apps/learning/**`, `apps/api/services/code_execution_service.py`, related tests
- The 503/no-fallback behaviour and rate limits must not change.

## Dependencies

None. (Test-case isolation was fixed separately in the audit-Highs work.)

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium/Low findings, code execution).

### 2026-12-23

- Done. The in-container changes (the output marker, `success: False` for an exception) take effect on a machine only once its executor image is rebuilt; `P2-2026-12-16-executor-image-refresh.md` covers why that is not automatic.
