---
title: "Reword or delete the three seed commands' sample text"
status: blocked
priority: low
created: 2026-12-09
updated: 2026-12-13
labels: [content, seed, legacy]
legacy_id: "039"
blocked_reason: "Owner decides whether the three seed commands are still wanted, and the wording is the owner's"
human_led: true
---

# Reword or delete the three seed commands' sample text

## Summary

Three seed commands write sample courses, lessons, exercises and blog posts that date from "Python Learning Studio". Once the rule-breaking lines are listed, the owner decides: reword them, or delete the commands.

## Background

Found on 2026-12-09 while doing todo 037. The product is moving from Python-only to full-stack (owner, 2026-12-08), and `create_interactive_python_course` is a Python course, so the first question is whether the commands are still wanted at all.

- `apps/blog/management/commands/create_sample_wagtail_content.py`: only `create_home_page` has been reworded.
- `apps/learning/management/commands/create_structured_content_examples.py`
- `apps/blog/management/commands/create_interactive_python_course.py`

## Acceptance Criteria

- [ ] The owner has said, for each of the three commands, keep or delete.
- [ ] Every line listed under `## Findings` in a kept command is reworded with the owner's wording, or the owner has said to leave it.
- [ ] A deleted command leaves no reference behind in `CLAUDE.md`, the docs or another command.

## Implementation Notes

- Do not run the seed commands against a database with content; some delete exercises.
- Wording is the owner's call. Never delete without asking.

## Dependencies

- `P3-2026-12-09-seed-text-list-rule-breaks.md` fills in `## Findings` below.

## Findings

Not listed yet. `P3-2026-12-09-seed-text-list-rule-breaks.md` writes this section.

## Updates

### 2026-12-13

- Split from todo 039 during the backlog triage.
