---
title: "The create-exercise skill is out of date"
status: backlog
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [tooling, docs]
---

# The create-exercise skill is out of date

## Summary

The skill describes a command that has changed, offers two fields that show nowhere, and its checker passes specs that then fail.

## Background

- `.claude/skills/create-exercise/SKILL.md` line 10 says `create_sample_exercises --delete` deletes every exercise whose title starts with "Sample". It now only lists them; `--confirm` deletes, and only the command's own samples.
- `SKILL.md` line 57 and `exercise_tool.py` (about line 373) offer `time_limit` and `max_attempts`, which no page shows or enforces any more.
- `exercise_tool.py`, `check_fill_blank`: it turns blank numbers into integers, so `{{BLANK_01}}` with the key `"1"` passes the check, and creating the page then fails with an uncaught `ValidationError`. Read from the code, not run.
- The same function has no check for a leftover `{{`.

## Acceptance Criteria

- [ ] `SKILL.md` describes `create_sample_exercises` as it works now
- [ ] `time_limit` and `max_attempts` are gone from `SKILL.md` and `exercise_tool.py`
- [ ] The checker reports `{{BLANK_01}}` with key `"1"` and a leftover `{{` as errors, before anything is created
- [ ] A spec that worked before still passes the check

## Implementation Notes

Files: `.claude/skills/create-exercise/SKILL.md`, `.claude/skills/create-exercise/exercise_tool.py`. Best is for the tool to call `puzzle_problems()` from `apps/blog/models.py` instead of keeping its own copy of the rules.

## Scope Contract

- **Files in scope:** the two files above
- No change to page models

## Dependencies

- `todos/P2-2026-12-24-puzzle-rules-differ-between-copies.md`
- `todos/P2-2026-12-16-management-command-safety.md`
- `todos/P3-2026-12-16-react-shell-caching-and-embed-blocks.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
