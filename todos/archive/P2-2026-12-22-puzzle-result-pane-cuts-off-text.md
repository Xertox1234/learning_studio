---
title: "A puzzle's Result pane cuts off the text under a large heading"
status: done
priority: medium
created: 2026-12-22
updated: 2026-12-22
labels: [frontend]
---

# A puzzle's Result pane cuts off the text under a large heading

## Summary

The pane that shows a learner's page beside an HTML puzzle is too short for a heading that wraps, so the paragraph under it is cut in half with nothing to say that there is more.

## Background

`.pz-preview iframe` in `frontend/src/components/puzzle/puzzle.css` has `min-height: 140px`. In a wide lesson the pane stretches to the height of the code beside it, which is no help when the code is two or three lines. The course check's screenshots show it in lessons 2, 4 and 6 of the HTML course and in several pool puzzles, and it is worse on a phone. The frame can be scrolled, but macOS and phones hide the scrollbar until it moves. A learner is asked to see what their tags did, and cannot.

## Acceptance Criteria

- [x] At 1280, 768 and 375 px wide, the whole result of "Make the gallery's name the main heading of Shard's page" (lesson 2 of `content/courses/html`) can be read without scrolling inside the pane
- [x] A result too tall for the pane shows that there is more below, in the frost, graphite and midnight themes
- [x] The iframe keeps `sandbox=""` exactly, and `ResultPreview` tests still pass
- [x] `scripts/check-course.sh content/courses/html` passes and its puzzle screenshots were looked at

## Implementation Notes

Files: `frontend/src/components/puzzle/ResultPreview.tsx`, `frontend/src/components/puzzle/puzzle.css`. Read `.claude/rules/wagtail-pages.md` first. The empty sandbox means that the page inside cannot run a script or be measured from outside, so the frame cannot fit itself to its content that way; do not add `allow-same-origin` or `allow-scripts` to get around it. Look at a taller minimum, smaller heading sizes in the `BASE` style, or both.

## Scope Contract

- **Files in scope:** `frontend/src/components/puzzle/ResultPreview.tsx`, `frontend/src/components/puzzle/puzzle.css` and their tests
- The iframe's sandbox and the course files must not change

## Dependencies

None.

## Updates

### 2026-12-22

- Created from what was noticed while building the HTML course and the course opening.
- Done: the frame fills its panel and is at least 180px tall, headings in it are smaller, and a page with more below shows a shaded edge and an arrow at the bottom.
