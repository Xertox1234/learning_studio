---
title: "Drop the unused time_limit and max_attempts columns"
status: backlog
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [backend, migration]
---

# Drop the unused time_limit and max_attempts columns

## Summary

Two exercise fields are no longer shown, sent or enforced anywhere, but are still stored.

## Background

`time_limit` and `max_attempts` on `ExercisePage` (`apps/blog/models.py`) left the editor, the API and React in December 2026, because exercises are checked in the browser and neither could be enforced. The columns stayed because `apps/blog/management/commands/create_sample_exercises.py` and the create-exercise skill still set them.

## Acceptance Criteria

- [ ] Both fields are gone from `ExercisePage`, with a migration
- [ ] No project code outside old migrations sets or reads them on an exercise page
- [ ] `create_sample_exercises` still runs, and old revisions that hold the two values still open and publish; a test covers one

## Implementation Notes

Files: `apps/blog/models.py`, `apps/blog/migrations/`, `apps/blog/management/commands/create_sample_exercises.py`. `time_limit` is also the name of the code runner's own argument in `apps/learning/docker_executor.py` and `apps/api/`: leave that one alone.

## Scope Contract

- **Files in scope:** the files above and `apps/blog` tests
- No other field is removed

## Dependencies

- `todos/P3-2026-12-24-create-exercise-skill-out-of-date.md`
- `todos/P3-2026-12-16-react-shell-caching-and-embed-blocks.md`
- `todos/P2-2026-12-16-management-command-safety.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
