---
title: "Validate puzzle/exercise data at publish time in Wagtail"
status: done
priority: medium
created: 2026-12-16
updated: 2026-12-24
labels: [backend, wagtail]
---

# Validate puzzle/exercise data at publish time in Wagtail

## Summary

Editors can publish puzzles the frontend refuses to show, because nothing validates templates against solutions when content is saved.

## Background

From the December 2026 code audit. `ExercisePage.clean()` (`apps/blog/models.py` ~:1681) validates only `coding` exercises; nothing checks that every `{{BLANK_N}}` in `template_code` (~:1444) has a non-empty entry in `solutions`/`alternative_solutions` (~:1449), which are unconstrained `JSONField`s (a list or scalar saves fine). `StepBasedExercisePage` has no `clean()` and free-TextBlock per-step solutions (~:1762); the lesson `fill_blank_code`/`multiple_choice_code`/`tap_build_code` blocks (~:1117, ~:1185, ~:1240) are checked only for quiz answers by `LessonPageForm.clean()` (~:910). The frontend is stricter than the CMS: `frontend/src/components/puzzle/parse.ts` (~:138, ~:192) refuses puzzles with missing/blank or not-among-choices answers, so malformed content publishes cleanly and learners see "This puzzle can't be shown" — including the `{{BLANK_01}}` vs key `"1"` trap (parse.ts captures digits verbatim).

## Acceptance Criteria

- [x] Saving/publishing an `ExercisePage` fails validation when a `{{BLANK_N}}`/`{{CHOICE_N}}`/`{{SLOT_N}}` lacks a non-empty solution, when solutions is not a JSON object, or when a choice answer isn't among its choices — mirroring the frontend parser's rules
- [x] The same checks cover step-based exercises and the lesson puzzle blocks (in their forms' `clean()`)
- [x] Validation error messages name the offending placeholder; tests cover the `01` vs `1` case explicitly
- [x] All currently-valid seeded/sample exercises still save

## Implementation Notes

Files: `apps/blog/models.py` (clean methods/forms), tests in `apps/blog/tests/`. Read `.claude/rules/wagtail-pages.md` and `frontend/src/components/puzzle/parse.ts` first — the point is one contract enforced at both ends. Share one Python helper for the three call sites rather than copying the check. The `create-exercise` skill's checks should agree with the final rules.

## Scope Contract

- **Files in scope:** `apps/blog/models.py`, `apps/blog/tests/**`
- No data migration; existing invalid pages (if any) just can't re-save until fixed — surface that in the PR description.

## Dependencies

None.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium finding, Wagtail models).

### 2026-12-24

- Done. One helper, `puzzle_problems` in `apps/blog/models.py`, serves the three call sites. Tests are in `apps/blog/test_puzzle_rules.py`, because `apps/blog/tests/` does not exist and `tests.py` holds that name.
- An `ExercisePage` of type `fill_blank` with an empty template is refused on publish in the editor, but still saves from code: the "Practice Variables" page of `create_sample_wagtail_content` has no template, and that command is outside the scope contract.
