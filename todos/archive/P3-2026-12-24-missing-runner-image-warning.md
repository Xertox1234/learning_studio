---
title: "Warn when the code runner image is missing"
status: done
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [backend, code-execution, tests]
---

# Warn when the code runner image is missing

## Summary

`manage.py check` only pings Docker, so a machine without the runner image looks healthy until a learner's Run answers 503. One Docker test also runs against another test's mock.

## Background

The runner image's tag is a hash of its files, so a new checkout, and any change to those files, needs `docker/python-executor/build.sh`. `check_docker_availability` in `apps/api/services/code_execution_service.py` does not look for the image. Separately, `PerformanceTests` in `apps/learning/tests/test_docker_executor.py` gets its executor from `get_code_executor()`, which returns one shared instance, so `test_memory_limits` can use a client mocked by an earlier test.

## Acceptance Criteria

- [x] With Docker running and the image missing, `manage.py check` gives a warning that names the image and `docker/python-executor/build.sh`; with the image there it gives none. Tests cover both with Docker mocked
- [x] It is a warning, not an error, so tests and migrations still run without the image
- [x] `PerformanceTests` uses its own executor, and each of its tests passes alone and in any order

## Implementation Notes

Files: `apps/api/services/code_execution_service.py`, `apps/learning/docker_executor.py` (`image_reference`), `apps/learning/tests/test_docker_executor.py`. Read `.claude/rules/code-execution.md` first. CI's Django job may not have the image: check that a warning does not fail it.

## Scope Contract

- **Files in scope:** the files above and tests in `apps/api/tests/`
- No non-Docker path, and `security.E002` stays as it is

## Dependencies

- `todos/P2-2026-12-16-executor-image-refresh.md`
- `todos/P2-2026-12-16-code-exec-output-and-result-honesty.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
- Built as its own check in `apps/api/checks.py`, registered in `ApiConfig.ready()`. The Docker check in `code_execution_service.py` is registered only when the URLs load, too late for `manage.py check`: that command does not report `security.E002` even with Docker down, before and after this change.
