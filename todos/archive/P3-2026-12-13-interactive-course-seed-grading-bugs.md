---
title: "Interactive Python course seed: four exercises grade or show Python wrongly"
status: done
priority: low
created: 2026-12-13
updated: 2026-12-13
labels: [content, seed, exercises, legacy]
---

# Interactive Python course seed: four exercises grade or show Python wrongly

## Summary

The sample course written by `create_interactive_python_course` accepts two answers that are not valid Python, grades a valid one wrong, and shows two expected outputs with a literal `\n` instead of line breaks. Fix the exercise data in the command.

## Background

Listed under "Noticed while reading, not content rules" in the `## Findings` of `todos/P3-2026-12-09-seed-text-reword-or-delete.md` by the seed-text run (PR #165). Line numbers below were confirmed against `main` at d123234 on 2026-12-13, all in `apps/blog/management/commands/create_interactive_python_course.py`:

1. **Line 263**, "Complete the Age Checker": `alternative_solutions` for blank 2 is `["elif", "elseif"]`. `elseif` is not Python.
2. **Line 489**, the shopping helper: `alternative_solutions` for blank 2 is `["*", "×"]`. `×` is not a Python operator.
3. **Lines 413 to 424**, "Personal Info Function": choice 2 offers `'"Alice"'`, `"Alice"` and `"'Alice'"`. Only `"Alice"` in double quotes is the solution, but the explanation says "Either single or double quotes work!", and `'Alice'` in single quotes is valid Python that grades wrong.
4. **Lines 472 and 566**: the `mock_output` strings are written with `\\n` in a Python string, so the expected output shows a literal `\n`. Lesson 1's examples use real line breaks.

The text only reaches a database that a developer seeds by hand, so this is low priority. The gated todo `P3-2026-12-09-seed-text-reword-or-delete.md` may decide to delete this command. If it is deleted first, archive this todo as not needed.

## Acceptance Criteria

- [x] `elseif` and `×` are no longer accepted answers (lines 263 and 489).
- [x] (changed by the owner, 2026-12-15) In "Personal Info Function", `'Alice'` in single quotes grades as correct, which makes the explanation true. Do this by making it an accepted answer, not by rewording the explanation.
- [x] The two `mock_output` strings at lines 472 and 566 contain real line breaks, and each matches what its `code` prints when run by hand in Python 3.13.
- [x] A test in `apps/blog/tests.py` runs the command against a test database with a superuser and a home page. It asserts the four fixes on the saved exercise data.
- [x] `manage.py test apps.blog`, `mypy apps/` and `pre-commit run --all-files` (twice) pass.

## Implementation Notes

- File: `apps/blog/management/commands/create_interactive_python_course.py`; test in `apps/blog/tests.py`. Read `.claude/rules/wagtail-pages.md` first for the exercise format (`solutions`, `alternative_solutions`, `choices`).
- Check how a multiple-choice blank is graded before choosing how to accept `'Alice'`. If `multiple_choice_code` has no list of accepted answers, add one in the format the grader already reads. If none exists, say so under `## Updates` and leave criterion 2 unmet rather than changing the grader.
- Do not run the seed commands against a developer's database: some delete exercises. Tests use the test database only.
- `apps/blog/tests.py` already calls this command (`InteractiveCourseNeedsAHomePageTests`); follow its set-up.
- Leave every piece of wording alone apart from these four fixes. The wording is the owner's call in `P3-2026-12-09-seed-text-reword-or-delete.md`.

## Scope Contract

- **Files in scope:** `apps/blog/management/commands/create_interactive_python_course.py`, `apps/blog/tests.py`.
- No change to the grader, the frontend, or the other seed commands.

## Dependencies

None. See Background for what happens if the command is deleted first.

## Updates

### 2026-12-13

- Created from the Findings of `P3-2026-12-09-seed-text-list-rule-breaks.md` (PR #165).
- Criterion 2 not met: `multiple_choice_code` has no list of accepted answers. The block has only `choices` and `solutions`, and `fromMultipleChoiceBlock` in `frontend/src/components/puzzle/parse.ts` takes one answer per gap, so `'Alice'` cannot be accepted without changing the grader, which this todo rules out. The explanation still says either quote style works.
- Criterion 4 not met: the test asserts the three fixes that were made (`elseif`, `×`, both `mock_output` strings); there is no fourth fix to assert, see criterion 2.
- Both `mock_output` strings were checked by running their `code` in Python 3.13.15; they match exactly.

### 2026-12-15

- **Owner's decision on criterion 2 (in session): swap the option instead of teaching the grader.** The `'Alice'` choice is replaced by `[Alice]`, another wrong answer, so exactly one valid quoted name is offered and the explanation ("either single or double quotes work") stays true. No grader change, no wording change. The test asserts it, which completes criterion 4.
- Also fixed, at the owner's request to finish the PR: "String Magic" `mock_output` said the length of "Python Programmer" is 16; Python prints 17.
