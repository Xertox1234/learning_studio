# Chapter 4, Pictures and line breaks: report

## Drafts to open

In Wagtail at `/admin/pages/31/`, with the development server running:

- Lesson 22: An address on one line
- Lesson 23: The empty gallery wall
- Lesson 24: Tell me what is in it
- Lesson 25: Just a line of leaves
- Lesson 26: The page that jumps
- Lesson 27: Whose picture is this?
- Lesson 28: Press the picture
- Lesson 29: Chapter quiz: Pictures and line breaks

## How to play them

**First get the new pictures onto the site.** Six of them (soup, lamp, bike, door, leaves and dots) are files on this branch, in `frontend/public/lesson-pictures/`. Until the branch is in the main folder and `npm run build` has run in `frontend/`, those pictures show as broken there.

Wagtail has no preview for a lesson. To play the drafts, tick them in the page list and choose Publish. The course page is already public, so they then show in the app. Do not press Publish on the course page itself: it holds an unfinished draft edit. A finished lesson may stay live. Before a change to a lesson's words is imported, unpublish that lesson, or the importer refuses it. Do not use Publish or Save inside a lesson: that counts as an edit in Wagtail.

These lessons have no video of their own and no recorded voice yet, so Alto stands small in the bottom bar. Lesson 23 has the explainer "The Picture Tag".

## Your notes

None. You said yes to the chapter on 2026-12-26.

## Browser checks

Both checks passed on the final files. They ran while the last review round was still out, and no lesson or pool file changed after them. Every screenshot of this chapter was looked at. Those of chapters 1 to 3, which this branch does not change, were compared with an earlier run by program and only skimmed.

- Lessons: `/Volumes/U34Bolt/learning_studio/tmp/course-check/html-first-website/20261226-175951`
- Question pool: `/Volumes/U34Bolt/learning_studio/tmp/course-check/html-first-website-pool/20261226-180626`

They ran in Chrome only. In lesson 26, card 3, Chrome shows an empty space for a picture that has not arrived. Another browser may not show it, so the card says "many browsers". The videos were not tested: the check has no video files and shows their transcripts.

On one tall pool card, about a theatre's page, the picture shows the title partly under the header. The page is a little taller than the window and had scrolled; a learner can scroll back.

Faults in the app, not fixed here:

- **A line of help fits badly.** Under a paragraph with line breaks, or one that holds only a picture, the app says "This is a paragraph of its own, so it has its ordinary size". It is true, but it is not the point of the card.
- The faults named in chapter 3's report were not looked at again.

## Parked findings

None. The last beginner got everything right, but named four cards it had to think about: lesson 23 card 5, lesson 26 card 6, and pool cards 7 and 17. They were left as they are; `reviews/answers-3.md` says why.

## Videos

None are made. The plan lists 15: an intro and a recap for each of lessons 22 to 28, and a film for the chapter. They come after your yes to the lessons.

## Refused lessons

Lessons 1 to 21, because they are live, and the course page, because it is public. Their files have not changed on this branch, so nothing is missing from them.

## Dropped pool items

None. The pool has 24 items.

## Changed after the review

Nothing.

## What I need from you

1. Open the drafts and tell me what to change, in any words, or say yes if the chapter is done.
2. The trial course with "The empty gallery wall" is still live on your local site, untouched. Lesson 23 now does its job. Should the trial be unpublished once lesson 23 is live?
3. Lesson 23 already opens with a two-minute explainer. Does it need an intro film as well?

The branch is `content/html-chapter-4-pictures`, and the pull request is https://github.com/Xertox1234/learning_studio/pull/302. It is not merged.
