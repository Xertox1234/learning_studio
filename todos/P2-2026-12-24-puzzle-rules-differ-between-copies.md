---
title: "Puzzle rules: the editor and the importer accept puzzles the app refuses"
status: backlog
priority: medium
created: 2026-12-24
updated: 2026-12-24
labels: [backend, content]
---

# Puzzle rules: the editor and the importer accept puzzles the app refuses

## Summary

React refuses two kinds of puzzle that Wagtail's publish check and the course importer still accept, so an author can publish a puzzle that learners never see.

## Background

`frontend/src/components/puzzle/parse.ts` refuses a template with a `{{` left over that is not one of its blanks, and tokens that differ only in spaces at their ends. `puzzle_problems()` in `apps/blog/models.py` and `_check_blanks()` in `apps/blog/course_import/files.py` have neither rule. Checked on 2026-12-24 with the December pull requests merged together: `puzzle_problems` returns no problem for `{{BLANK_1}} {{x}}`. `beginner_view` and the question pool use the importer's check, so they gain the rules with it. The two Python functions are also separate copies of the older rules.

## Acceptance Criteria

- [ ] `puzzle_problems()` and `_check_blanks()` both refuse a leftover `{{` and look-alike tokens, with messages that name the blank or the tokens
- [ ] One set of example puzzles, good and bad, is checked by the Python tests and by the Vitest tests of `parse.ts`, so a rule added on one side alone fails a test
- [ ] Every puzzle under `content/courses/` still passes the importer's dry run
- [ ] `.claude/rules/wagtail-pages.md` and `content/courses/README.md` name both rules

## Implementation Notes

Files: `apps/blog/models.py`, `apps/blog/course_import/files.py`, `apps/blog/test_puzzle_rules.py`, `apps/blog/course_import/tests/test_files.py`, `frontend/src/components/puzzle/`. Read `.claude/rules/wagtail-pages.md` first. Copy what `strayPlaceholder` and `lookalikes` in `parse.ts` do exactly. The leftover `{{` rule also refuses real code such as JSX's `style={{...}}`; that is on purpose for now, and changing it is the owner's decision, not part of this todo.

## Scope Contract

- **Files in scope:** the files above, `.claude/rules/wagtail-pages.md`, `content/courses/README.md` and one shared examples file
- No change to what `parse.ts` accepts

## Dependencies

- `todos/P2-2026-12-16-puzzle-quiz-robustness.md`
- `todos/P2-2026-12-16-exercise-publish-validation.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
