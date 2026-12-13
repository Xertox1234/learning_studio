---
title: "List the lines in three seed commands that break the content rules"
status: done
priority: low
created: 2026-12-09
updated: 2026-12-13
labels: [content, seed, legacy, docs]
legacy_id: "039"
---

# List the lines in three seed commands that break the content rules

## Summary

Read the sample text that three seed commands write and list every line that breaks the owner's content rules. Read and list only; change no command.

## Background

Todos 036 and 037 reworded the home page the seed commands write. The sample courses, lessons, exercises and blog posts date from "Python Learning Studio" and nobody has read them against the rules. The text reaches only a database a developer seeds by hand, so this is low priority. Split from the old todo 039 on 2026-12-13; what to do with the list is the owner's call and lives in `P3-2026-12-09-seed-text-reword-or-delete.md`.

## Acceptance Criteria

- [x] `todos/P3-2026-12-09-seed-text-reword-or-delete.md` has a `## Findings` section with one entry per rule-breaking line: file, line number, the quoted text and which rule it breaks.
- [x] All three commands are covered, and the section says so, with a count per file (a count of 0 is a valid answer).
- [x] No file other than that todo is changed.

## Implementation Notes

- The three commands: `apps/blog/management/commands/create_sample_wagtail_content.py` (only `create_home_page` has been reworded; skip that function), `apps/learning/management/commands/create_structured_content_examples.py`, `apps/blog/management/commands/create_interactive_python_course.py`.
- The rules to check against: no invented numbers or claims (learner counts, ratings, success rates, testimonials); the word "free" only in the one trial line; no Python-only wording for the product as a whole, which now teaches five languages and is moving to full-stack. A Python lesson may of course say it teaches Python.
- Never promise a price or "no card needed".
- Do not run the seed commands. Some delete exercises.
- This todo edits another todo's file. That is the deliverable here and the one exception to "never touch another todo".

## Scope Contract

- **Files in scope:** `todos/P3-2026-12-09-seed-text-reword-or-delete.md` only.
- Read only for everything under `apps/`.

## Dependencies

None.

## Updates

### 2026-12-13

- Split from todo 039 during the backlog triage.

### 2026-12-13 (done)

- Findings written into `todos/P3-2026-12-09-seed-text-reword-or-delete.md`: 20, 0 and 4 lines across the three commands. Criterion 3 counts only the files under `apps/` and elsewhere: this todo's own status change and its move to `todos/archive/` ride in the same pull request, as the todo process requires.
