# Chapter 3, Links: report

## Drafts to open

In Wagtail at `/admin/pages/31/`, with the development server running:

- Lesson 14: An address nobody can press
- Lesson 15: The link that vanished
- Lesson 16: Next door on the same site
- Lesson 17: Click here for what?
- Lesson 18: Which part do you mean?
- Lesson 19: Straight to the soup
- Lesson 20: One menu for the whole site
- Lesson 21: Chapter quiz: Links

## How to play them

Wagtail has no preview for a lesson. To play the drafts, tick them in the page list and choose Publish. The course page is already public, so they then show in the app. A finished lesson may stay live. Before a change to a lesson's words is imported, unpublish that lesson, or the importer refuses it. Do not use Publish or Save inside a lesson: that counts as an edit in Wagtail.

These lessons have no video and no recorded voice yet. The videos come last, once the lessons are approved: see "Videos: the last step" in `plan.md`. Until there is a voice, Alto stands small in the bottom bar, as in every lesson without recorded lines.

## Your notes

None yet.

## Browser checks

Both checks passed, and every screenshot was looked at. They ran before the files were laid out again (see "Changed after the review"), and were not run again.

- Lessons: `/Volumes/U34Bolt/learning_studio/tmp/course-check/html-first-website/20261226-072006`
- Question pool: `/Volumes/U34Bolt/learning_studio/tmp/course-check/html-first-website-pool/20261226-071041`

The video screens of chapters 1 and 2 said "This video can't be played right now" and showed the transcript. The check runs on a throwaway database, probably without the video files, so it did not test the videos.

Faults in the app, not fixed here:

- **The space beside a highlighted word looks missing.** "Order seeds from the seed swap" looks like "from theseed swap". The highlight box adds 4 pixels on each side, about the width of a space (`PAD.inline` in `frontend/src/components/puzzle/LinkedPage.tsx`). Bold and stressed words in chapter 1 have it too.
- **The file tab always says `index.html`**, also when the puzzle is on the kitchen or garden page. The name is fixed for each language (`FILE_NAME` in `frontend/src/components/puzzle/PuzzleCard.tsx`). It matters more from lesson 16 on, which teaches that `index.html` is the home page.
- **Code after a mended quote mark stays green**, as if it were still part of the address. The page beside it is right. The cause was not looked into.
- The small boxes round the brackets of the first tag in a code example are still there. The reports of chapters 1 and 2 named them.

## Parked findings

All three come from the beginner testers, who got every answer right in all three rounds.

- Lesson 16 card 10 and lesson 20 card 9 make people remember that the home page's file is `index.html`. That is what the cards ask for.
- Lesson 15 cards 2 and 4 have one piece for one gap, so nobody can get them wrong. They show what a missing quote mark does; cards 5 and 8 test it.
- The first card of lessons 14 to 19 states the rule it asks about. It is meant as an easy start, as in lesson 1.

## Refused lessons

Lessons 1 to 13 and the course page, because they are live. Their files have not changed on this branch, so nothing is missing from them.

## Dropped pool items

None. The pool has 24 items, four for each skill.

## Changed after the review

Only the layout of the nine JSON files, line breaks and the like, which the repository's JSON hook asks for. The content was compared before and after, and it is the same, in the same order. Nobody reviewed this change.

## What I need from you

Open the drafts and tell me what to change, in any words, or say yes if the chapter is done. The files are on the branch `content/html-chapter-3-links`, in [pull request 296](https://github.com/Xertox1234/learning_studio/pull/296).

## After the owner's notes of 2027-01-01: shorter lessons

The chapter went from 94 cards to 67. No card is reworded and none is new. `reshape.md` has every card's fate; `reviews/owner-1/` has the look and the answers.

- **Drafts to open:** lessons 14 to 21, imported on 2027-01-02 as drafts: An address nobody can press, The link that vanished, Next door on the same site, Click here for what?, Which part do you mean?, Straight to the soup, One menu for the whole site, Chapter quiz: Links. They are in the course in Wagtail at `/admin/pages/`, with the development server running.
- **How to play them:** they are live. At your word of 2027-01-02 ("yes, if it is new content publish it") I published the latest revision of lessons 14 to 21 and took the privacy restriction off the course, from the command line. All 29 lessons are live and the course is public on the local site. Publishing made no new revision, so the importer still sees the eight as unedited. Before a later import of any of them, unpublish it and set the course private again.
- **Your notes:** 1 to 3 in `owner-notes.md`. Cards removed from every lesson; a card moved in lessons 15, 17, 18, 20 and the quiz; at most two typed cards a lesson, none with more than three gaps.
- **Browser checks:** both passed on 2027-01-02, on the files as they are.
  - Lessons: `/Volumes/U34Bolt/learning_studio/tmp/course-check/html-first-website/20270101-235320`. All 29 lessons played to the end and every page saved in the Wagtail editor.
  - Pool: `/Volumes/U34Bolt/learning_studio/tmp/course-check/html-first-website-pool/20270102-000050`.
  - The check itself had to be mended first: it read a delay from a file it had moved out of, and did not know that a recap film stands in the last card's place. That is pull request 357, merged into this branch.
  - Every screenshot of lessons 14 to 21 and of the links pool was opened (126 files). Every answer is marked correct, no gap is empty, every page matches its code, and the counters do not skip. No fault in what is printed on a card comes from the cards that were removed or moved, so no lesson file changed after the check.
  - What a learner would see as wrong, all of it there before this work and none of it in the cards' order. The pictures are kept in `/Volumes/U34Bolt/learning_studio/keep/course-check-2027-01-02`, and each point has a todo in pull request 357:
    - the app: in lesson 14, cards 2 and 5, a long placed piece is cut off at the edge of the code panel, so its `>` does not show; code wraps inside a word or a closing tag (14 card 6, 17 card 8, 18 card 7, 20 card 3);
    - the app: in lesson 16, card 3, the outline of the link covers the whole sentence, because the link wraps;
    - the app, smaller: the end screen says "all 8 cards" after a counter of "of 11"; a tall footer covers the tutor's feet; lesson 20, card 6 is taller than the window; `https://` looks like `https: //` in the code font; a puzzle's explanation shows tag names as plain words;
    - the lesson files: lesson 18, card 5 has its three lines of code inside the question's sentence; lesson 19, card 7's explanation "# and the name, because the part is on this page."; the pool item on `late-opening` says "The page still shows only the heading." beside a page with a paragraph too. Changing a lesson card's words silences its recorded lines, so these wait for your word.
  - The tutor's bubble, seen and not explained. After "Correct" the bubble sometimes still shows the tutor's question and not his praise: lesson 15 card 6, 17 card 4, 19 card 4, 20 card 4, 21 card 4. It is a matter of timing and not of the files: the same card of lesson 15 shows the praise in the run before (`.../20270101-234154`). The recap question shows the question after "Correct" in lessons 18, 19 and 20, and the same in lesson 24, which this work did not touch. Lesson 15's recap question has no bubble at all, and I have not found why.
  - The tutors' lines are not browser-checked. The check plays the lines that are in the development database, made for the old order, and matches each to its card by the card's words. The renumbered voice files on this branch were first used by `load_voice` after the import; "Tutor lines" below has the result. Lesson 15 has not been played to its last card in a browser since: drafts in a private course cannot be played. That is still owed: watch the tutor's bubble on lesson 15's last question when you play it.
  - The welcome screen of the check shows the new sentence, "Each lesson teaches one idea and takes about 3 to 6 minutes." On the local site it will not change with this import: the course page was edited in Wagtail on 2026-12-24, so the importer leaves the course alone and imports the lessons against the chapters it has. The new sentence is in `course.json` only, which suits the time while chapters 1, 2 and 4 are still long.
- **Parked findings:** the three in `status.md`, with their card numbers brought up to date. Lesson 20's part of the first one went with its card.
- **Videos:** none made or changed. `reshape.md`, "Films", lists what the intro and recap films of lessons 14, 15, 16, 18 and 19 say that the lessons no longer do: each names a character whose card is gone, and lesson 19's intro also mentions the opening times.
- **Tutor lines:** nothing has to be recorded again. `rerecord.md` says why. After the import, `load_voice` saved both tutors' lines for the eight lessons from the kept recordings (16 lines each, 18 for lesson 17, 20 for the quiz), and `check_voices` says "Every line matches its card." The lesson's own voice answer has both lines, the opening one and the praise, for every card of every lesson and for both tutors, lesson 15's last card included. They have not been heard in a browser.
- **The import, 2027-01-02:** done for the eight lessons, into the development database.
  - At your word ("Yes, do it") I unpublished lessons 14 to 21 and set the course private from the command line, because the browser could not be opened. The importer then refused all eight as "edited in Wagtail since the last import".
  - Why: after the import of 2026-12-26 each lesson got newer revisions, made by scripts of earlier sessions that attached its intro film, its voice and its recap film and published it. The importer only sees that a newer revision exists. All 29 lessons are in this state; the todo for it is in pull request 357.
  - Nothing on the pages was lost: for all eight, the page and its latest revision were the same as the file on `main` in every card's words and skill, the title, the intro, the minutes, the number, the chapter, the quiz mark, both films and the voice, and their history had no row made by a person.
  - At your word ("Mark them unedited") I set each of the eight import records to its page's latest revision. The dry run then showed eight updates and nothing created or orphaned, and the import said "updated, still a draft" eight times.
- **Refused lessons:** none of the eight. The other 21 are live and unchanged, so they were left alone. The course page was refused as "edited in Wagtail since the last import": you edited it on 2026-12-24. Its welcome sentence therefore still says what it said.
- **Dropped pool items:** none.
- **Changed after the review:** lesson 14's order, lesson 15's card 6 and lesson 17's card 4, all for the reviewers' findings; with them rule 13 of the story bible (6 to 9 cards), the two skill tables of the plan and the outline's table of where skills come back, and `rerecord.md`, which now says "None." No second look, as the pipeline has it. Nothing changed in the browser stage.
- **Decided:** lesson 17 keeps its nine cards, and rule 13 of the story bible stays at 6 to 9 (your word of 2027-01-02, "Keep nine").
- **For you to decide:** `html-paragraphs` has no card in this chapter now: its one card had four typed gaps.
- **The owner's verdict:** "Yes, approved", on 2027-01-02. The chapter is `owner reviewed` again, in its shorter form. Still for you: the merge of pull request 356, and two decisions. (1) The welcome screen on the local site still says "about 5 to 8 minutes": the importer refused the course page, because you edited it in Wagtail on 2026-12-24, so the new sentence ("about 3 to 6 minutes") is in the files only. (2) `html-paragraphs` has no card in this chapter, as above. Not seen in a browser by me: the tutor's bubble on lesson 15's last question. In the check it was there on the last question of lesson 14 (reshaped) and lesson 25 (untouched) and missing on lesson 15 only; both tutors' lines for that card are stored now, each with its recording on disk. The outline's "Needs" column for lessons 14 to 21 is unchanged on purpose: it names the earlier skills a lesson's code depends on, and those are the same.
