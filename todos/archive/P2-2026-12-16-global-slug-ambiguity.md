---
title: "Exercise slug lookups assume global uniqueness Wagtail doesn't give"
status: done
priority: medium
created: 2026-12-16
updated: 2026-12-24
labels: [backend, api, wagtail]
---

# Exercise slug lookups assume global uniqueness Wagtail doesn't give

## Summary

Wagtail slugs are unique among siblings only, but the flat `/exercises/<slug>` routes treat them as globally unique — serving the wrong exercise or 500ing.

## Background

From the December 2026 code audit. `exercise_detail` copes by silently taking the first match in tree order (`apps/api/views/wagtail.py` ~:1266), so the wrong course's exercise can be served. `step_exercise_detail` instead uses `get_object_or_404(…, slug=…)` (~:1517), so a duplicate raises `MultipleObjectsReturned` → 500. `ServedByReact.react_path` builds the same flat addresses (`apps/blog/models.py` ~:1379), so "View live" can point at a different page. Related lows in the same file: exercise context unconditionally treats parent as "lesson"/grandparent as "course" (~:1360, ~:1575) though exercises can be direct course children; three public routes skip `.public()` (`HomePage` ~:313, `LearningIndexPage` ~:455, and `blog_categories` counting restricted posts ~:277); soft-deleted blog authors are still named publicly (~:117) while instructors are deliberately hidden.

## Acceptance Criteria

- [x] Duplicate exercise slugs under different parents can no longer produce a 500 or silently serve the wrong page — either routes carry enough context (course/lesson slugs) or a publish-time/model check enforces globally unique exercise slugs, with tests for the duplicate case
- [x] Exercise context labels are correct for direct course children
- [x] The three `.public()` gaps and the soft-deleted-author inconsistency are aligned with the file's dominant policy, with tests

## Implementation Notes

Files: `apps/api/views/wagtail.py`, `apps/blog/models.py` (react_path/validation if chosen), `apps/api/urls.py` + `frontend/src` routes only if URLs change. Read `.claude/rules/wagtail-pages.md` and `.claude/rules/api.md` first. Prefer the model-level uniqueness check (no URL break) unless existing content already violates it — check the DB/content fixtures first and say which you found.

## Scope Contract

- **Files in scope:** `apps/api/views/wagtail.py`, `apps/blog/models.py`, tests; frontend only if routes change
- Existing working `/exercises/<slug>` links must keep working.

## Dependencies

None.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium/Low findings, Wagtail/API).

### 2026-12-24

- Done with the model check; no address changed. The development database holds no exercise pages and `content/courses/` creates none, so no existing content breaks the rule.
- Slugs are unique within each type (`ExercisePage`, `StepBasedExercisePage`), drafts included: the two types have separate addresses. The editor refuses a taken slug; a copied exercise gets the next free one (`practice-2`).
- Two rows that share a slug anyway (written by SQL or `QuerySet.update`) answer 404 at the flat address, with an error in the log, not a guess.
