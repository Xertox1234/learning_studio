---
title: "Harden executor test grading before it gets a production caller"
status: blocked
priority: medium
created: 2026-12-17
updated: 2026-12-17
labels: [backend, code-execution, security]
blocked_reason: "Settle with the owner-led server-side grading design before test_cases are wired to a production route"
human_led: true
---

# Harden executor test grading before it gets a production caller

## Summary

`expected_output` now stays in the supervisor, but a learner can still control the stdout a test child returns for comparison. Harden that grading path before any production route passes test cases to it.

## Background

The post-merge review of PR #189 probe-verified the remaining routes in `docker/python-executor/execute_code.py`. A test child executes learner code and then the author's test code in one process, with one globals dict and the live child payload:

- In the learner phase, frame-walking reaches `run_child`'s `payload`, so learner code can read and mutate `test_code` before line 518 executes it. With an assert-style test whose expected value is embedded in its text, a wrong solution was graded as passing.
- The test phase resolves `print` in learner-poisonable shared globals around lines 511–518, and `saved_fd` is readable in frame locals around line 509. Either route suppresses the test code's real captured output and replaces it.
- `os._exit(0)` in either phase plus an empty `expected_output` passes at `run_test_cases` (`actual_output == expected_output` around line 405), including for assert-style tests that never ran.
- Each child gets a fresh `time_limit` alarm and `time_limit + 5` supervisor timeout around line 337, and each test child reruns module-level learner setup. A two-second setup with three tests took 8.2 seconds end-to-end, while the container wait remains one run's budget. Slow legitimate submissions can therefore be container-killed mid-grading.
- A dead or flooded run child can still yield `success: True` with empty stdout through the fallback in `_run_learner_child`, while grading proceeds.
- The Linux memfd re-exec path has no test coverage: it is skipped off Linux and when `__name__ != "__main__"`, including under the current script runner. `setup_security` is stubbed in end-to-end script tests, so resource-limit inheritance into children is likewise unproved.
- `ContainerSandboxKwargsTests` asserts named sandbox kwargs but not the complete key set, so adding a dangerous kwarg such as `privileged=True` or `volumes=` would not fail it.

This is latent today. The only production caller passes `test_cases=[]` (`apps/api/views/code_execution.py`), and Docker remains the containment boundary. It becomes a correctness and academic-integrity problem when server-side grading uses this path. The grading feature itself is blocked on an owner decision in `todos/P2-2026-12-06-coding-exercises-are-never-graded.md`; do not wire those routes until this hardening design is settled with that work.

## Acceptance Criteria

- [ ] A human-led design is recorded in this todo before implementation, covering how learner code, author test code, expected output and grading are separated; no production route passes test cases until the design and the implementation land
- [ ] Test code needed after the learner phase cannot be read or mutated by learner code during that phase; a regression probe based on frame-walking to the payload cannot extract it or replace it
- [ ] Learner shadowing of `print`, writes through a saved or discovered stdout fd, background-thread writes after the learner phase, and `os._exit(0)` cannot turn a failing or unrun assert-style test into a pass
- [ ] Empty expected output passes only when the test phase demonstrably completed; `os._exit(0)` in either phase is a failure, pinned by tests
- [ ] One overall supervisor deadline bounds the learner phase plus every test child and matches the container wait budget in `apps/learning/docker_executor.py`; a slow setup across multiple tests reports timeout/failure predictably rather than being killed mid-grading
- [ ] A dead, flooded or unparseable run child does not report `success: True`
- [ ] Tests exercise the Linux re-exec path and child resource-limit inheritance, or the pull request records the exact remaining unverified path and why it could not be exercised
- [ ] `ContainerSandboxKwargsTests` pins the complete `containers.run` keyword set, so adding a dangerous kwarg fails the test
- [ ] Existing no-test-case execution results keep their current response shape, and the updated tests pass: `apps/learning/tests/test_execute_code_script.py`, the touched Django executor/code-execution suites, `mypy apps/`, and `pre-commit run --all-files`
- [ ] The stale module comments/docstrings in `docker/python-executor/execute_code.py` describe the final supervisor-compares design rather than a child-authored verdict

## Implementation Notes

Read `.claude/rules/code-execution.md` and `todos/P2-2026-12-06-coding-exercises-are-never-graded.md` first. Files: `docker/python-executor/execute_code.py`, `apps/learning/docker_executor.py` only if the overall deadline or container contract needs it, `apps/learning/tests/test_execute_code_script.py`, `apps/learning/tests/test_docker_executor.py`, and affected tests under `apps/api/tests/`.

Design directions the review identified, to settle with the owner rather than assume: deliver `test_code` only after the learner phase has completed (for example a second stdin phase), do not leave payload/saved-fd state reachable from frames while learner code runs, restore test-phase builtins such as `print` from trusted builtins, require proof the test phase completed, and use a supervisor-wide deadline. In-process CPython restrictions are not a security boundary; do not try to blacklist the way to safety and do not remove teaching builtins merely to make probes harder.

Code execution changes get the review pass however small (`CLAUDE.md`). Docker remains mandatory, outage stays 503, and there is no non-Docker fallback.

## Scope Contract

- **Files in scope:** `docker/python-executor/execute_code.py`, `apps/learning/docker_executor.py`, `apps/learning/tests/test_execute_code_script.py`, `apps/learning/tests/test_docker_executor.py`, directly affected tests in `apps/api/tests/`
- Do not add or change a production route that passes test cases in this todo
- Keep the current no-test-case response shape and resource limits unless an acceptance criterion requires a named deadline adjustment

## Dependencies

`todos/P2-2026-12-06-coding-exercises-are-never-graded.md` — the owner decision and server-side grading design there come first. This todo must land before, or as part of the human-led design for, any production use of `execute_with_test_cases`; it is not for an unattended sweep.

## Updates

### 2026-12-17

- Created from the post-merge review of PR #189. Probe output is recorded in the review: payload mutation through frames, forged/shadowed test stdout, `os._exit(0)` with empty expectations, and 8.2 seconds for one run plus three tests with a two-second setup.
