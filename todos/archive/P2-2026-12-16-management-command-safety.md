---
title: "Management commands: idempotency, transactions, destructive guards"
status: done
priority: medium
created: 2026-12-16
updated: 2026-12-23
labels: [backend]
---

# Management commands: idempotency, transactions, destructive guards

## Summary

Seed commands fail partway on rerun leaving half-published content, one deletes by title prefix, and the chat pruner accepts a future cutoff.

## Background

From the December 2026 code audit. `create_interactive_python_course` returns the existing course on rerun but then unconditionally re-runs its lesson/quiz creators (`add_child` with the same slugs), failing partway with earlier writes already published; no command in `apps/blog/management/commands/` uses `transaction.atomic` (contrast `drop_legacy_forum_tables`, which is the model citizen: list-only without `--confirm`, atomic). `create_sample_exercises --delete` deletes any page whose title starts with "Sample" (~:34) — including a real editor-authored exercise. `prune_tutor_chats --days` (`apps/learning/management/commands/prune_tutor_chats.py` ~:27) accepts zero/negative values, so `--days=-365` deletes essentially all tutor/project chats; it's a daily cron job, so a typo is the realistic threat.

## Acceptance Criteria

- [x] Rerunning `create_interactive_python_course` and `create_sample_exercises` is a no-op or a clean update — no partial writes (each wrapped in `transaction.atomic`)
- [x] `create_sample_exercises --delete` only deletes pages it created (by slug set, not title prefix) and requires an explicit confirmation pattern like `drop_legacy_forum_tables`
- [x] `prune_tutor_chats` rejects `--days` below a sane floor (e.g. < 1, or < 30 — decide and document) and supports `--dry-run`
- [x] Tests or a documented manual check cover rerun behaviour for each touched command

## Implementation Notes

Files: `apps/blog/management/commands/*.py`, `apps/learning/management/commands/prune_tutor_chats.py`, tests nearby. Follow the `drop_legacy_forum_tables` and `seed_default_forum` patterns already in the repo. Don't change the cron contract in `CLAUDE.md` (daily, 90-day default) other than the new guards.

## Scope Contract

- **Files in scope:** `apps/blog/management/commands/**`, `apps/learning/management/commands/prune_tutor_chats.py`, their tests

## Dependencies

None.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium/Low findings, management commands).

### 2026-12-23

- The floor for `prune_tutor_chats --days` is 30: it stops negative numbers and slips such as 9 for 90. It is stated in the command's help text.
- `create_sample_exercises --delete` matches page type, slug and exact title, because an editor's "Sample Calculator" gets the slug `sample-calculator` too. It only lists without `--confirm`.
- Tests: `apps/blog/test_seed_commands.py`, `apps/api/tests/test_tutor.py`, `apps/projects/tests/test_models.py`.
