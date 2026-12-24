---
title: "create_sample_exercises fails when no course is live"
status: done
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [backend, seed]
---

# create_sample_exercises fails when no course is live

## Summary

On a site with no live course the command stops with a `ValidationError`, because the course it tries to make up lacks required text.

## Background

Reproduced on 2026-12-24: after `create_wagtail_site` alone, `create_sample_exercises` fails with "detailed_description: This field cannot be blank". It leaves nothing behind. By reading, the lesson it would make next lacks `intro` too. Filling those in means writing course text, which is the owner's; asking for a course first does not.

## Acceptance Criteria

- [x] With no live course, or a live course without a live lesson, the command raises a `CommandError` that names `create_interactive_python_course` as the command to run first, and writes nothing; tests cover both
- [x] The code that made up a course, a lesson, an index page and a skill level is gone
- [x] With a live course and lesson the command works as before

## Implementation Notes

File: `apps/blog/management/commands/create_sample_exercises.py`, tests in `apps/blog/test_seed_commands.py`. The check goes before anything is deleted. `todos/P3-2026-12-09-seed-text-reword-or-delete.md` may later remove the other command; that does not block this.

## Scope Contract

- **Files in scope:** the two files above
- No new sample text

## Dependencies

- `todos/P2-2026-12-16-management-command-safety.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
- Done. The error comes before everything else, so a rerun with all samples in place, and `--delete` without `--confirm`, also stop when no lesson is live.
- The command looks past a live course that has no live lesson. Otherwise running `create_interactive_python_course` beside such a course would not clear the error.
