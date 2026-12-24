---
title: "Bulk Publish skips the puzzle checks"
status: done
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [backend, wagtail]
---

# Bulk Publish skips the puzzle checks

## Summary

Choosing several pages in Wagtail and publishing them together skips the check that refuses broken puzzles.

## Background

The checks for lessons and step exercises live in their page forms (`LessonPageForm` and the step form in `apps/blog/models.py`). Wagtail's bulk action publishes each page's latest revision without a form, and does the same for draft descendants when "include descendants" is ticked. Read from Wagtail's `admin/views/pages/bulk_actions/publish.py`; not reproduced.

## Acceptance Criteria

- [x] A test publishes a lesson draft with a broken puzzle through the bulk action and finds it still a draft, with a message that names the page and the problem
- [x] The same holds for a step exercise and for a broken draft descendant
- [x] Sound pages still publish through the bulk action

## Implementation Notes

Wagtail has a `before_bulk_action` hook, which gets the request, the action type, the objects and the action. `apps/blog/wagtail_hooks.py` does not exist yet. Reuse the functions the forms call, on the latest revision's content rather than the live page. Decide whether one broken page stops the whole batch and say so in the message; stopping it all is the simplest. Read `.claude/rules/wagtail-pages.md` first.

## Scope Contract

- **Files in scope:** `apps/blog/models.py`, a new `apps/blog/wagtail_hooks.py`, `apps/blog` tests
- No change to what counts as a broken puzzle

## Dependencies

- `todos/P2-2026-12-16-exercise-publish-validation.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
- Done. The fault was reproduced first: broken lessons, step exercises and template-less `fill_blank` exercises all went live through the bulk action. A `before_bulk_action` hook in `apps/blog/wagtail_hooks.py` now checks each page's latest revision. One broken page stops the whole batch, and the message names each broken page and its problems.
- The lesson form's other rules (final quiz, lesson order, chapter skills) are still skipped by the bulk action; they are not puzzle checks.
