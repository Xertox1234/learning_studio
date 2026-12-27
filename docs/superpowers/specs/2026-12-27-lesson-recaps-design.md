# Recap films in the lessons: plan

Approved by the owner 2026-12-27: the films start by themselves.

Scope: the 18 approved recaps of HTML lessons 1-7, 9-12 and 14-20. Nothing here is built yet.

Checked 2026-12-27 on the local site: in all 18 lessons the last card is a quiz, and its question, answers
and right answer are the same as in the recap. None of these lessons has unpublished edits.

## What learners see

1. The recap takes the place of the lesson's last question card. The same question is not asked twice.
2. The film starts by itself, like the intros. The bottom button says "Skip to the question".
3. The film stops and the lesson's own question appears, with the usual Check button. The test pages
   answered on one press; Check keeps it like every other question.
4. A wrong answer can be tried again, as today. The test pages each had their own small hint after "Not
   quite" ("Look closely at the quote marks"). These are kept, in the bottom bar.
5. A right answer plays the ending (11 to 24 seconds). Continue works at once, so nobody has to watch it.
6. Where the question sits. Beside a talking tutor the film is about 780 px wide, too small for the question
   to lie over it, and that is how most learners will see it. There, and on a phone, the film's empty lower
   part folds away at the stop and the question sits right under the picture. This is new: the test pages left
   the empty part showing. Without a talking tutor, on a wide screen, the question lies over the film as on
   the test pages. The owner sees a still of both before the player is built.

Points, the saved first try, hints and the saved place stay as they are, because it is still the same card.

Always a way through:
- Less motion or saving data: a poster and a play button; the film does not start by itself.
- The film can't be played: the question shows at once.
- The slider can't pass the stop until the question is answered right. Full screen and the small floating
  window close at the stop, because the question can't be shown inside them.
- The transcript stops at the question too. The rest, which holds the answer, comes after a right answer.

## Alto and Joe

Alto (lessons 1 to 20) and Joe (1 to 8 so far) say "Last question" when this card opens, and so does the film. So the tutor is silent during the film.
His opening line is said only when the learner skips the film. His "right" line waits until the ending is
over, and is dropped if the learner has moved on.

## Storage

- `LessonPage.recap_video` points to a `LessonVideo`, next to `intro_video`.
- `LessonVideo` gets four optional fields: the second to stop at, the transcript after the stop, the
  question with its answers as the film asks it, and the hint after a wrong answer.
- If someone later edits the question or its answers, they no longer match the film. The lesson then shows
  the plain question, so a film can never ask one thing and the card another.
- Course files: optional `recap_video` in a lesson. The importer refuses one with no stop, or in a lesson
  whose last card is not that question.
- The files are under /media/, open to anyone with the address, like the intros. Fine for a free course.

## Steps

1. Web copies for all 18: 720p, poster (from before the stop, so it can't show the answer), captions,
   transcript in two parts. `web_copy.py` learns the stop.
   Lesson 5's word times are missing from `keep/` but are still in `tmp/`; copy them over.
   Check each film for flashing.
2. A still of the stop, beside Alto and on a wide screen, for the owner to see.
3. Pull request 1, server: the fields and migration, lesson API, importer, README, tests. The lesson API must
   still make 7 database queries (`test_lesson_detail.py`, `test_lesson_videos.py`), and a copied course must
   keep its recaps (`VideoCopyTests`).
4. Pull request 2, player: the recap card, the tutor's silence, the first-visit tour (it must wait until the
   question shows), tests, an accessibility check.
5. Upload on the local site, connect all 18 and publish them, looking again first for unpublished edits. Name
   `recap_video` in the 18 lesson files (a small third pull request). Play three in the browser, on a wide screen and a phone
   size: lesson 1 (short), 12 (longest) and 20 (the picture reaches lowest).
6. The owner watches. The `lesson-video` skill then says how recaps go into the app.

Each pull request gets one review pass. Merging stays with the owner.

## Watch out for

- Open pull request 308 (practice sets) changes the same player file. Pull request 2 is built on main and
  brought up to date if 308 is merged first. Practice sets show the plain question, without a film.
- Lesson 4's recap is one of the longer waits before its question (42 seconds). It can be trimmed first or later;
  a new file simply replaces the old one.

## Not in this plan

Recaps for chapter 4 (they come after its intros), new questions, and any live server.

## Owner decides

Start by itself (recommended, the same as the intros) or wait for a press on play.
