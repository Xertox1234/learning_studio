---
title: "The Instructor tab is empty when a course has no instructor"
status: done
priority: low
created: 2026-12-22
updated: 2026-12-22
labels: [frontend, courses]
---

# The Instructor tab is empty when a course has no instructor

## Summary

A course page always shows the tabs Overview, Curriculum and Instructor. When the course has no instructor, the Instructor tab opens an empty panel. Show the tab only when there is something in it.

## Background

`TABS` in `frontend/src/pages/WagtailCourseDetailPage.jsx` is a fixed list, while the panel is drawn only when `course.instructor` is set. The API sends no instructor when none is chosen, and also when that account was deleted (`_public_instructor` in `apps/api/views/wagtail.py`). Found while making the tabs work from the keyboard (pull request 211).

## Acceptance Criteria

- [x] A test in `frontend/src/pages/WagtailCourseDetailPage.test.tsx` shows that a course without an instructor has the tabs Overview and Curriculum only
- [x] A test shows that a course with an instructor still has all three, and that the Instructor tab shows the name
- [x] The arrow keys, Home and End move through the tabs that are shown and wrap round, with two tabs as with three
- [x] `npm test`, `npm run type-check`, `npm run lint` and `npm run build` pass

## Implementation Notes

In `frontend/src/pages/WagtailCourseDetailPage.jsx`, work out the visible tabs from the course and use that list everywhere `TABS` is used now: the tab row and the key handler, which reads its length and its positions. Every tab points at the same panel id, so the ARIA links need no change.

The page can go from one course to another without being rebuilt. If the open tab is not among the visible ones, fall back to Overview.

## Scope Contract

- **Files in scope:** `frontend/src/pages/WagtailCourseDetailPage.jsx`, `frontend/src/pages/WagtailCourseDetailPage.test.tsx`
- The API must not change

## Dependencies

None.

## Updates

### 2026-12-22

- Created.
- Done. The tabs come from the course, and the open tab is worked out from them, so a course without an instructor falls back to Overview. The chosen tab is still remembered: going on to a course that has an instructor opens Instructor again.
