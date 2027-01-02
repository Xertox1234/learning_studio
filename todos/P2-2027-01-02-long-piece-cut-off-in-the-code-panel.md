---
title: "A long placed piece is cut off at the edge of the code panel"
status: backlog
priority: medium
created: 2027-01-02
updated: 2027-01-02
labels: [frontend, lessons, puzzle]
---

# A long placed piece is cut off at the edge of the code panel

## Summary

In a lesson's tap puzzle, a long piece placed in the code runs out of the HTML panel: its last character and its tick are hidden, and the row above it is empty. A learner cannot see that the tag is closed. Nearby, long code lines wrap in the middle of a word or a tag.

## Background

Seen in the browser check of the HTML course on 2027-01-02, at a window 1280 wide, in lessons that were there before that day's changes:

- Lesson 14, cards 2 and 5: the placed piece `<a href="https://seedswap.example">` shows as `<a href="https://seedswap.example"`. Picture: `/Volumes/U34Bolt/learning_studio/keep/course-check-2027-01-02/14-an-address-nobody-can-press-card-2.png`.
- Lesson 14, card 6: the code breaks "Bus times" into "Bu" and "s times". Picture: `/Volumes/U34Bolt/learning_studio/keep/course-check-2027-01-02/14-an-address-nobody-can-press-card-6.png`.
- A closing tag split over two rows (`</` then `a>`): lesson 17 card 8, lesson 18 card 7, lesson 20 card 3.

It was left because it is a fault of the player, not of the lesson files, and the chapter in hand changed no application code.

## Acceptance Criteria

- [ ] In lesson 14, card 2 of `content/courses/html/lessons/14-an-address-nobody-can-press.json`, the placed opening tag shows whole, with its `>` and its tick, at a window 1280 wide and at 390 wide
- [ ] A placed piece that is wider than the panel wraps or scrolls, and never hides part of itself
- [ ] A code line that has to wrap breaks at a space or between tags where one exists, not inside a word or inside `</a>`
- [ ] A Vitest test in `frontend/src/components/puzzle/` covers a piece longer than its row
- [ ] `scripts/check-course.sh content/courses/html` passes, and the three screenshots named above are looked at again

## Implementation Notes

The code is drawn by `frontend/src/components/puzzle/PuzzleCode.tsx` in CodeMirror, with the gaps as widgets; the styles are in `frontend/src/components/puzzle/puzzle.css`, and `frontend/src/components/puzzle/hangingIndent.ts` sets how a wrapped line hangs. Read `.claude/rules/wagtail-pages.md` first: a selection must never change a CodeMirror decoration, because that rebuilds the gap being typed in and drops focus (`linkMarks.ts`).

## Scope Contract

- **Files in scope:** `frontend/src/components/puzzle/PuzzleCode.tsx`, `frontend/src/components/puzzle/puzzle.css`, `frontend/src/components/puzzle/hangingIndent.ts`, their tests
- No lesson file changes: a reworded card loses its recorded tutor lines

## Dependencies

None.

## Updates

### 2027-01-02

- Created.
