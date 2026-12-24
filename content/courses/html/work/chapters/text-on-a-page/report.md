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
