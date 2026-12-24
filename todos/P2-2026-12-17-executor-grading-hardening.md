---
title: "Harden executor test grading before it gets a production caller"
status: blocked
priority: medium
created: 2026-12-17
updated: 2026-12-24
labels: [backend, code-execution, security]
blocked_reason: "Settle with the owner-led server-side grading design before test_cases are wired to a production route"
human_led: true
---

# Harden executor test grading before it gets a production caller

## Summary

`expected_output` now stays in the supervisor, but a learner can still control the stdout a test child returns for comparison. Harden that grading path before any production route passes test cases to it.

## Background

The post-merge review of PR #189 found ways round the grading in `docker/python-executor/execute_code.py`. Each was run again on 2026-12-24 against the image built from `main` (`66864a79bdee`), and each still works. A test child runs the learner's code and then the author's test code in one process (`run_child`), with one globals dict and the live payload:

- During the learner phase, walking the frames reaches `run_child`'s `payload`, so learner code can read and replace `test_code` before it runs. A wrong `add` passed an assert-style test this way.
- The test phase looks up `print` in globals the learner can change, and `saved_fd` can be read from the frame's locals. A function that writes the expected text to fd 1 and calls `os._exit(0)` passed an assert-style test. A learner's own `print` also makes a correct answer fail.
- `os._exit(0)` in either phase passes a test whose `expected_output` is empty (`run_test_cases` compares only the text), although the assert never ran.
- Each child gets its own `time_limit` alarm and a `time_limit + 5` timeout (`_spawn_child`), and each repeats the learner's module-level setup, while the container is given one `time_limit + 5` in all. Two seconds of setup and three tests took 8.9 seconds with a limit of 5. With a limit of 3 the container was killed during grading and a correct answer came back as "Time limit exceeded".
- Nothing tests the Linux re-exec (`_reexec_with_clean_env`): it is skipped off Linux and when `__name__ != "__main__"`, as in the script tests. `setup_security` is stubbed in the end-to-end script tests, so nothing shows that children inherit the resource limits either.
- `ContainerSandboxKwargsTests` checks named arguments, not the whole set, so adding a dangerous one such as `privileged=True` or `volumes=` would not fail it.

This is latent today. The only production caller passes `test_cases=[]` (`apps/api/views/code_execution.py`), and Docker remains the containment boundary. It becomes a correctness and academic-integrity problem when server-side grading uses this path. The grading feature itself is blocked on an owner decision in `todos/P2-2026-12-06-coding-exercises-are-never-graded.md`; do not wire those routes until this hardening design is settled with that work.

## Acceptance Criteria

- [ ] A human-led design is recorded in this todo before implementation, covering how learner code, author test code, expected output and grading are separated; no production route passes test cases until the design and the implementation land
- [ ] Test code needed after the learner phase cannot be read or mutated by learner code during that phase; a regression probe based on frame-walking to the payload cannot extract it or replace it
- [ ] Learner shadowing of `print`, writes through a saved or discovered stdout fd, background-thread writes after the learner phase, and `os._exit(0)` cannot turn a failing or unrun assert-style test into a pass
- [ ] Empty expected output passes only when the test phase demonstrably completed; `os._exit(0)` in either phase is a failure, pinned by tests
- [ ] One overall supervisor deadline bounds the learner phase plus every test child and matches the container wait budget in `apps/learning/docker_executor.py`; a slow setup across multiple tests reports timeout/failure predictably rather than being killed mid-grading
- [ ] Tests exercise the Linux re-exec path and child resource-limit inheritance, or the pull request records the exact remaining unverified path and why it could not be exercised
- [ ] `ContainerSandboxKwargsTests` pins the complete `containers.run` keyword set, so adding a dangerous kwarg fails the test
- [ ] Existing no-test-case execution results keep their current response shape, and the updated tests pass: `apps/learning/tests/test_execute_code_script.py`, the touched Django executor/code-execution suites, `mypy apps/`, and `pre-commit run --all-files`
- [ ] The comments in `docker/python-executor/execute_code.py` describe the final design, and the docstring of `apps/learning/tests/test_execute_code_script.py` no longer says a child returns "a JSON verdict"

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

### 2026-12-24

- Trimmed after the December `/todo` run. A run child that dies or prints unparseable output is now reported as a failure (PR #233), so that finding and its criterion are gone. Line numbers were replaced with function names, and the other findings were run again (see Background).
