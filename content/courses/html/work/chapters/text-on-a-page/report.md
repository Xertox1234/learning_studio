# Chapter 1, Text on a page: report

## Drafts to open

In Wagtail at `/admin/pages/31/`, with the development server running:

1. Two notices in one lump
2. What is this page called?
3. The heading that would not stop
4. Which part belongs where?
5. The line nobody noticed
6. Tags that cross over
7. Say it out loud
8. Chapter quiz: Text on a page

Wagtail has no preview for a lesson, so a draft cannot be played there. To play the chapter, tick the eight lessons in the page list, choose Publish, and open the course in the app. Only editors can see it. Then tick them again and choose Unpublish, because the importer leaves a published lesson alone. Do not use Publish or Save inside a lesson: that counts as an edit in Wagtail, and the importer then refuses the lesson.

## Your notes

All three, on how the course opens, are done:

- **A welcome, and how everything works:** five welcome screens come before lesson 1, and a short tour points at the controls in the first lesson.
- **The course explained before it begins:** the welcome says what you will make, what the nine chapters cover and where to see your progress. Then lesson 1 and its story begin.
- **Later chapters:** each opens with one card that says what it covers.

The welcome lists nine chapters and only this one is written, so the course should not be published until the others are.

## Browser checks

Both checks pass on the final files, and every changed screen was looked at.

- Lessons: `/Volumes/U34Bolt/learning_studio/tmp/course-check/html-first-website/20261222-164710`
- Question pool: `/Volumes/U34Bolt/learning_studio/tmp/course-check/html-first-website-pool/20261222-164904`

Faults in the app, not fixed here:

- The result pane of a puzzle is short, and cuts off the text under a large heading.
- A small highlight box appears on the first tag of some code examples.
- After the chapter quiz the app says "Course Complete!" and offers a certificate, because the course has no later chapter yet.

## Parked findings

None.

## Refused lessons

None.

## Dropped pool items

- What the stress tells you in "The concert is `<em>in</em>` the park": the second beginner was right but only half sure, because another option also reads well. Three items on stressed words remain, and the pool has 27.

## Changed after the review

- The welcome is new, and the first sentences of lesson 1 changed, in the words you approved. A curriculum reviewer and a scenario reviewer looked at both and found no fault.
- The code in 17 lesson puzzles and 6 pool puzzles was broken over more lines or given shorter words, and some titles changed to match. Two puzzles mark fewer words: "side door" in lesson 5 and "Mondays" in the chapter quiz. A question reviewer looked at these cards and a new beginner worked through the whole chapter; neither found a fault.
- Lesson 1 was rebuilt on 2026-12-23 with less reading and more doing (note 4 in `owner-notes.md`), so its first sentences are no longer the ones above.

## What I need from you

Nothing more for this chapter: you said it is done on 2026-12-22. The files are on the branch `content/html-course`, in [pull request 202](https://github.com/Xertox1234/learning_studio/pull/202).

## After the owner's notes of 2027-01-01 and 2027-01-02: shorter lessons

The chapter's eight lessons are reshaped as chapter 3's were. They go from 54 graded cards to 44. No card is reworded and none is new. `reshape.md` has every card's fate.

**Not imported yet.** Lessons 1 to 8 are live on the local site in their old form. The importer refuses a live lesson and a public course, so nothing on the site has changed.

**What changed**

- Lesson 1: 11 cards to 8. The four-gap typed card is gone, and a question now stands between the two typed cards.
- Lessons 2, 4, 5, 6 and 7: one card gone from each. In each it is one of the two typed cards that ended the lesson.
- Lessons 3, 5 and 7: a new order, so that a task comes sooner and lessons next to each other do not run the same way. In lesson 3 the learner mends Orb's heading straight after seeing it broken.
- Lesson 8, the quiz: 11 cards to 9, one a skill and two for closing in order.

**For you to know**

- Lessons 4, 5 and 6 now have four tasks each, after three cards of reading. They had five. The design allowed one to go from each of these short lessons.
- One line of Joe's has one word changed and must be recorded again: at the end of lesson 1, "just like my notices" becomes "just like Alto's notices", because Joe's own notices were on a card that is gone. 88 characters, so 88 ElevenLabs credits, about 97 with a second take. Nothing is recorded yet (`rerecord.md`).
- The films of six lessons (1, 2, 4, 5, 6, 7) name somebody the learner "helped" whose card is gone, and the chapter's end film says a heading "ran on and on" on a card that is gone. No film is made again. `reshape.md`, "Films", has each one.

**The single look (2027-01-02):** `lesson-reviewer` and `question-reviewer` both passed it with no finding. A fresh beginner played lessons 1 to 8 and got all 44 cards right, none "not taught" (`reviews/owner-1/`).

**GitHub's checks:** none ran on the pull request. They run only on pull requests to `main`, and this one is stacked on chapter 3's. Run here instead: the importer's 243 tests, and the lint hooks over every file.

**Browser checks:** not run yet. They need Docker, which is not running, and they are heavy on the computer.

**What I need from you**

1. Your yes to Joe's new words and their cost.
2. Docker started, and a time when the browser checks may run.
3. Then, as for chapter 3, your word for each step from the command line: unpublish lessons 1 to 8 and set the course private, mark their import records unedited if the importer refuses them, import, and publish again.
