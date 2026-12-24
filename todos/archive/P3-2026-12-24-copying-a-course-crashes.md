---
title: "Copying a course in Wagtail crashes"
status: done
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [backend, wagtail]
---

# Copying a course in Wagtail crashes

## Summary

The Copy action on a course answers 500, because the copy keeps the original's `course_code`, which must be unique.

## Background

Reproduced on 2026-12-24 with a throwaway test: posting Wagtail's copy form for a course with its subpages gives a 500, "duplicate key value violates unique constraint blog_coursepage_course_code_key". Older than the December run. Once it works, a second fault becomes reachable: a copied exercise whose slug is taken moves to the next free one, and that could be the slug of a sibling lesson.

## Acceptance Criteria

- [x] A test posts the copy form for a course with chapters, lessons and exercises and gets the copied tree, with no error
- [x] The copy has its own free `course_code` within 20 characters, and the original's is unchanged
- [x] Copying the same course twice works
- [x] Every copied page has a slug that is free among its siblings, including an exercise next to a lesson with the slug it would have taken
- [x] Publishing the copy afterwards keeps the new code, not the one in the copied revision

## Implementation Notes

File: `apps/blog/models.py`. `ExerciseSlugPage` there solves the same problem for exercise slugs, revisions included (`save`, `save_revision`, `with_content_json`): follow it. Read `.claude/rules/wagtail-pages.md` first.

## Scope Contract

- **Files in scope:** `apps/blog/models.py` and `apps/blog` tests
- `course_code` stays unique and required

## Dependencies

- `todos/P2-2026-12-16-global-slug-ambiguity.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
- Done with the approach of `ExerciseSlugPage`: a new course whose code is taken gets the next free one (`PY101-2`), and a copied revision can't bring the original's code back. No migration.
- The sibling clash was real (a copied exercise took `practice-2`, then the lesson `practice-2` was copied beside it). A copied exercise now takes a slug that no page has.
- Left as it was: a copied lesson still points at the original course's chapter, so the copy's lessons sit in no chapter until an editor picks one.
