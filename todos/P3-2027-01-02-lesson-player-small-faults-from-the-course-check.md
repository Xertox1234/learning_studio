---
title: "Small faults of the lesson player seen in the course check"
status: backlog
priority: low
created: 2027-01-02
updated: 2027-01-02
labels: [frontend, lessons]
human_led: true
blocked_reason: "Each point needs the owner's word on whether it is a fault at all"
---

# Small faults of the lesson player seen in the course check

## Summary

Six small things a learner may find odd in a lesson, seen in the screenshots of the browser check of the HTML course on 2027-01-02. None stops a lesson. The owner decides which are faults; each that is gets its own todo or fix.

## Background

All six are in lessons that were there before that day's changes, and all are the player's, not the lesson files'.

1. **The end screen counts differently from the counter.** The counter runs to "Card 11 of 11" and the next screen says "You worked through all 8 cards." The counter includes the opening card, a chapter card and the intro film; the sentence counts graded cards (`frontend/src/components/step-player/StepPlayer.tsx`, "You worked through all"). Picture: `/Volumes/U34Bolt/learning_studio/keep/course-check-2027-01-02/14-an-address-nobody-can-press-finished.png`.
2. **A tall footer covers the tutor's feet.** With a three-line explanation the "Correct" footer overlaps the tutor (lesson 18 cards 5 and 6, lesson 19 card 3, lesson 20 card 8). Picture: `/Volumes/U34Bolt/learning_studio/keep/course-check-2027-01-02/18-which-part-do-you-mean-card-5.png`.
3. **A card can be taller than the window.** Lesson 20, card 6 has a three-line title and five lines of code; at 1280 by 900 the page is 947 high and a strip shows under the footer. Picture: `/Volumes/U34Bolt/learning_studio/keep/course-check-2027-01-02/20-one-menu-for-the-whole-site-card-6.png`.
4. **`https://` looks like `https: //` in the code font.** In code panels, pieces and code in explanations there is a visible gap after the colon, which a learner could take for a space in the address.
5. **A puzzle's explanation shows tag names as plain words.** A quiz explanation is HTML and shows `href` in the code font; a puzzle's explanation is plain text, so a sentence starts "a makes the words a link" (lesson 14 card 7, lesson 17 card 8).
6. **After "Correct" the tutor's bubble sometimes still shows his question.** On a quiz card his praise should replace it. The same card shows the praise in one run of the check and the question in the next, so it is timing: `/Volumes/U34Bolt/learning_studio/keep/course-check-2027-01-02/15-card-6-bubble-praises-earlier-run.png` and `/Volumes/U34Bolt/learning_studio/keep/course-check-2027-01-02/15-card-6-bubble-still-asks.png`. On a lesson's recap question the bubble keeps the question after "Correct" every time (lessons 18, 19, 20 and 24), and once it was empty (`/Volumes/U34Bolt/learning_studio/keep/course-check-2027-01-02/15-card-8-no-bubble.png`). Where to look: the effect in `frontend/src/components/step-player/useTutorVoice.ts` that says a card's first line runs again when `ready` changes, after the verdict has been answered.

## Acceptance Criteria

- [ ] The owner has said, for each of the six, whether it is a fault
- [ ] Each one that is a fault has a todo of its own in `todos/` or is fixed, and this file says which

## Implementation Notes

The player is `frontend/src/components/step-player/` (`StepPlayer.tsx`, `StepFooter.tsx`, `TutorColumn.tsx`, `step-player.css`, `tutor-column.css`); the puzzle's code font is set in `frontend/src/components/puzzle/puzzle.css` and `frontend/src/styles/tokens.css`. Point 5 touches how a puzzle's `explanation` is stored (text, keyed by gap for typed puzzles) and rendered through `frontend/src/utils/sanitize.js`.

## Dependencies

None.

## Updates

### 2027-01-02

- Created.
