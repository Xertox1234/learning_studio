---
title: "The outline of a link covers whole lines when the link wraps"
status: backlog
priority: low
created: 2027-01-02
updated: 2027-01-02
labels: [frontend, lessons, puzzle]
---

# The outline of a link covers whole lines when the link wraps

## Summary

In a lesson's linked page, an element that wraps over two lines is outlined by one box round both lines, so the outline of a two-word link covers the whole sentence.

## Background

Seen in the browser check of the HTML course on 2027-01-02. In lesson 16, card 3, only "the garden" is the link, but the tinted box with a line above and below covers all of "The beans in our soup come from the garden." Picture: `/Volumes/U34Bolt/learning_studio/keep/course-check-2027-01-02/16-next-door-on-the-same-site-card-3.png`. The card was there before that day's changes. It was left because it is a fault of the player, not of the lesson file.

## Acceptance Criteria

- [ ] In lesson 16, card 3 of `content/courses/html/lessons/16-next-door-on-the-same-site.json`, at a Result panel narrow enough to wrap the link, the outline covers the link's own words on each line and nothing else
- [ ] A test in `frontend/src/components/puzzle/` covers an inline element that wraps
- [ ] The frame's `sandbox` is still exactly `allow-same-origin`, and the change has had the review pass

## Implementation Notes

The outline is measured and drawn in `frontend/src/components/puzzle/LinkedPage.tsx`, fed by `frontend/src/components/puzzle/usePageLink.ts` and `pageLink.ts`. A wrapped inline element has one rectangle a line (`getClientRects()`), where `getBoundingClientRect()` gives the box round them all. `LinkedPage.tsx` is security code: read `.claude/rules/wagtail-pages.md`, "Linked code and page", first.

## Scope Contract

- **Files in scope:** `frontend/src/components/puzzle/LinkedPage.tsx`, `frontend/src/components/puzzle/usePageLink.ts`, `frontend/src/components/puzzle/puzzle.css`, their tests
- The frame's `sandbox` list and `cleanPage` do not change

## Dependencies

None.

## Updates

### 2027-01-02

- Created.
