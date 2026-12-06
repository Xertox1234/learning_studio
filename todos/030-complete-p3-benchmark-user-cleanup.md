---
status: complete
priority: p3
issue_id: "030"
tags: [management-command, cleanup, testing]
dependencies: []
---

# Benchmark command leaves its user behind when a run fails

## Problem Statement

`manage.py benchmark` (`apps/api/management/commands/benchmark.py`) creates `benchmark_user` when it does not exist and deletes it at the end of `handle()`. The delete is plain code after the benchmarks, not in a `finally` block, so any exception on the way stops it from running: a request that raises, a URL that no longer resolves, a database error, or an error while printing the results. The account then stays in the database.

**Category**: Code quality
**Severity**: Low (P3). Since PR #84 the user has no usable password, so a leftover account cannot be signed in to. It is still clutter, and the next run reuses it and then keeps it, because only a user the run created is deleted.

Found by the `/code-review` pass on PR #84 and left out of that PR because it is older than the change.

## Proposed Solution

Wrap everything after the user is fetched in `try:` / `finally:` and delete the user in the `finally` block when `created` is true.

## Acceptance Criteria

- [x] With `_benchmark_endpoint` patched to raise, the command still deletes a `benchmark_user` it created. Add this test to `apps/api/tests/test_commands.py`.
- [x] A user that existed before the run is still kept (`test_benchmark_uses_existing_user` passes, and so does a new test for a failed run).
- [x] The backend tests, `mypy` and `pre-commit run --all-files` pass.
