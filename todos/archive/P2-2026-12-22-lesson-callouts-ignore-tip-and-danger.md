---
title: "Lesson callouts of type Tip and Danger look like Info"
status: done
priority: medium
created: 2026-12-22
updated: 2026-12-22
labels: [frontend]
---

# Lesson callouts of type Tip and Danger look like Info

## Summary

An author who picks Tip or Danger for a callout in a lesson gets the plain Info look, because the lesson page styles names that the editor does not offer.

## Background

The callout block in `apps/blog/models.py` offers `info`, `warning`, `tip` and `danger`. `CalloutBlock` in `frontend/src/pages/WagtailLessonPage.jsx` has cases for `warning`, `error` and `success`, so `tip` and `danger` fall to the default. `frontend/src/pages/BlogPostPage.jsx` uses the right four names. No HTML lesson uses a callout yet, so no learner has met this.

## Acceptance Criteria

- [x] In a lesson, a `tip` callout has the success colours and a `danger` callout has the danger colours; `info` and `warning` look as they do now
- [x] A test in `frontend/src/pages/WagtailLessonPage.test.tsx` renders all four types and tells them apart
- [x] The `error` and `success` cases are gone, since the block never stores them

## Implementation Notes

Files: `frontend/src/pages/WagtailLessonPage.jsx` (`CalloutBlock`, about line 109). Read `.claude/rules/wagtail-pages.md` first. Colour alone must not carry the meaning: each type keeps an icon of its own, hidden from screen readers.

## Scope Contract

- **Files in scope:** `frontend/src/pages/WagtailLessonPage.jsx`, `frontend/src/pages/WagtailLessonPage.test.tsx`
- The block's choices in `apps/blog/models.py` must not change

## Dependencies

None.

## Updates

### 2026-12-22

- Created from what was noticed while building the HTML course and the course opening.

### 2026-12-22, after the owner's review

- The owner chose the design guide over the colours first asked for: info and tip have an accent ring and icon, warning and danger a red ring and icon, none a red or green fill.
- Each callout now says its type to screen readers: "Info", "Tip", "Warning" or "Danger".
