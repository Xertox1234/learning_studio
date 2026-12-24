---
title: "The course page's tabs do not say which one is selected"
status: done
priority: low
created: 2026-12-22
updated: 2026-12-22
labels: [frontend, accessibility]
---

# The course page's tabs do not say which one is selected

## Summary

Overview, Curriculum and Instructor on the course page are plain buttons. The chosen one differs only by colour and an underline, so a screen reader cannot tell which is open.

## Background

The tab row in `frontend/src/pages/WagtailCourseDetailPage.jsx` (about line 347) has no `role`, `aria-selected` or `aria-current`, and the content below is not tied to its button.

## Acceptance Criteria

- [x] The row follows the tabs pattern: `tablist`, `tab` with `aria-selected`, and a `tabpanel` named by its tab
- [x] The left and right arrow keys move between the tabs, and only the selected tab is in the Tab order
- [x] Tests in `frontend/src/pages/WagtailCourseDetailPage.test.tsx` find the tabs by role and cover the arrow keys
- [x] The page looks as it does now

## Implementation Notes

Files: `frontend/src/pages/WagtailCourseDetailPage.jsx`. Look for a tabs component already in `frontend/src/` before writing one.

## Scope Contract

- **Files in scope:** `frontend/src/pages/WagtailCourseDetailPage.jsx`, `frontend/src/pages/WagtailCourseDetailPage.test.tsx`

## Dependencies

None.

## Updates

### 2026-12-22

- Created from what was noticed while building the HTML course and the course opening.
- Done. The tab row is named by the course title, so it adds no wording. The tabs keep the browser's own focus ring, as the page had before; `DESIGN.md` asks for the 2px `focus` outline, which the new panel has.
