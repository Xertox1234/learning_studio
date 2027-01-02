# Lesson shapes: shorter lessons that differ for a reason

Date: 2027-01-01. Course: "HTML: build your first website" (`content/courses/html/`). Status: waiting for the owner's approval. The owner's three answers of 2027-01-01 are in "Decided by the owner".

## Why

The owner played the lessons and said: they are too long, they are predictable because every one progresses in the same rigid way, and the final steps are the most painful. The owner does not want lessons merged or split; steps should come out and the order should follow what each lesson teaches.

The files confirm the sameness. Lessons 1 and 14 to 29 have 11 to 14 graded cards and all run the same way: a question, tap-to-build puzzles with questions between, then two to four typed cards that grow each time (lesson 20 ends on typed cards with 2, 2, 3 and 6 gaps), then a closing question. Lessons 2 to 13 are shorter but ten of the twelve have exactly the same sequence.

Asked which final steps hurt, the owner answered: "The steps are repetitive and predictable", the typed cards that grow, and too many steps. The recap film and the last question were not named.

The cause of the sameness is one teaching idea applied to every lesson: help fades from picking, to tapping, to typing. That suits a lesson about spelling a file name. It is the wrong shape for a lesson about choosing good link words, where typing tag names adds nothing.

## Goals

- A teaching lesson has 6 to 8 graded cards, down from 11 to 13. A chapter quiz has about one card a skill, down from 11 to 14.
- Lessons come in four shapes, chosen by what the lesson teaches, so that two lessons in a row rarely unfold the same way.
- No lesson has a run of typed cards that grow, in any shape: at most two typed cards in a teaching lesson, never one straight after the other, and none with more than three gaps.
- Cards may change places wherever the teaching allows. The owner chose this on 2027-01-01, knowing that tutor lines which no longer fit must be recorded again.
- No card is reworded and no film is remade.

## Not goals

- No new cards, no reworded cards, no new lessons, no merged or split lessons. Re-recording covers the tutors' spoken lines only. Where a shape wants a card that does not exist, the gap is listed for later, not filled.
- No change to the player. (The audit's fixes are separate work.)
- No rewrite of the reading cards in lessons 2 to 13.

## What would make this a failure

- A card that asks for something the lesson no longer teaches, because the card that taught it was removed or now comes later.
- A tutor who says something that no longer fits, left as it was: "one more, like the last one" after the last one has gone.
- The learner typing less of the new thing than before in lessons where typing is the point.
- Losing the few cards that bring an earlier chapter's skill back.

## Constraints found in the project

- **Recorded lines follow a card by its content**, not its place (`apps/blog/lesson_voices.py:230-249`). Removing or moving a card keeps every line attached to its card. Rewording a card silences it, so no card is reworded. What a move can break is the sense of a line: in lesson 16 Joe opens card 5 with "Here's that slip again", which is wrong if card 5 comes before the slip is first seen. Such lines are written again and recorded again.
- **The recap film takes the place of the lesson's last card**, which must be a quiz with the same words (`content/courses/README.md`, "Lesson videos"). Every lesson keeps its last card, as the last card.
- **In lessons 1 and 14 to 29 the teaching is inside the cards.** The first card introduces the new idea in its question, and later cards bring in further facts the same way. In lesson 16, card 8 is where the learner is told that a home page's file is `index.html`, and card 10 asks them to type it. A card that states a new fact cannot be removed while a card that uses it stays, and must stay ahead of it.
- **The project's rule on fading help still holds** (LW-03 in `docs/learning-research/lesson-writing.md`): on a lesson's new idea, a puzzle that gives more help never follows one that gave less, so a tap puzzle does not follow a typed one. The shapes below keep to it. What changes is that a lesson no longer has to climb to its largest typed card. Rules LW-01 (code is shown complete before it is asked for) and LW-04 (at least one card asks the learner to work something out from code) hold as before.
- **The count check** wants 8 to 15 cards a lesson (`apps/blog/course_import/counts.py`, `MIN_CARDS`), counting reading blocks too. The floor becomes 5.
- **A chapter quiz must ask every skill of its chapter** (`course_counts`). It still will.
- **The voice files in git name cards by number** (`voice/*.json`, `voice/joe/*.json`). They are renumbered to match, and lines for removed cards are taken out of the files. A line finds its recording by the words said, not by the card's number (`apps/blog/course_import/voices.py`, `recordings()`), so the recordings need no change and a later `load_voice` still works.
- **Tested on 2027-01-01, in memory only**: lesson 16 with four cards removed and two swapped; all of Joe's lines for the eight kept cards attached to the right cards (`lines_by_card`). Alto's lines go through the same code.
- **Alto's words for lessons 14 to 29 are on open PR #306**, not on `main`. Reshaping chapters 3 and 4 changes those same files. See "For the owner to decide".
- **Live lessons are refused by the importer.** To bring the change into the local site, the owner unpublishes the changed lessons in Wagtail and sets the course back to private, as the course README says, and publishes again after the import. An agent does neither: the import into the local database is its only database write.
- **The approved outline** says "Each lesson teaches one idea and takes about 5 to 8 minutes" and gives the course as "About 7 hours". Shorter lessons change the first; see "For the owner to decide".

## Approaches considered

1. **Trim and shuffle.** Cut each lesson to 7 or 8 cards by taking out repeats and vary the order a little. Quick; but every lesson would still go easy, tap, type.
2. **Shape by topic.** Sort the lessons into kinds and give each kind its own order, using the cards each lesson already has. Slower, because each lesson is decided one by one. **Chosen by the owner on 2027-01-01.**
3. **Shape by topic with new kinds of card** ("write it", "mend this page"). The best result, but new card types need design and new cards are silent until recorded. Left for after this.

## The four shapes

Each shape is an order for the graded cards between the first card and the last, which stay where they are. "Build" is a tap-to-build or pick-into-gap puzzle; "type" is a typed-gap puzzle; "choose" is a quiz.

| Shape | For a lesson that teaches | Order | Typed cards |
| --- | --- | --- | --- |
| **New tag** | a tag the learner has not met | meet it, build it, type it, use it on someone's page | 1 |
| **Judgement** | when or how to use something | choose, choose, apply it once in a build, spot what is wrong | 0 or 1 |
| **Together** | combining things already known | build the whole thing early, mend a broken one, close or finish one alone | 1 |
| **Exact** | spelling that the browser will not forgive | see it break, mend it, type it, and after something else type it in a new place | 2 |

A chapter quiz is a fifth case: one card a skill, the hardest skill of the chapter twice, in an order that mixes choosing, building and typing instead of the chapter's order of teaching. A skill brought back from an earlier chapter counts as a skill, so lesson 21 comes to about ten cards.

Three things still fix part of the order and are not given up: the first card stays first, a fact comes before the card that uses it, and on a lesson's new idea a tap puzzle does not follow a typed one (LW-03). Inside those limits cards move, and where a lesson's cards allow only one order, the lesson differs from its neighbours by what is kept, not by order.

### Which lesson gets which

| Shape | Lessons |
| --- | --- |
| New tag | 1 paragraphs, 2 main heading, 5 important words, 9 bulleted list, 14 a link, 22 line break, 23 a picture |
| Judgement | 4 heading levels, 7 stressed words, 10 numbered or bulleted, 17 link words, 24 picture words, 25 decoration |
| Together | 6 nesting, 11 only items in a list, 12 a list in a list, 20 a menu, 27 picture with caption, 28 picture as a link |
| Exact | 3 closing tags, 15 quote marks, 16 file names, 18 naming a part, 19 linking to a part, 26 picture size |
| Chapter quiz | 8, 13, 21, 29 |

Each chapter gets a mix, and no shape comes three times running.

### Lessons 2 to 13

The owner earlier set these lessons aside from a rebuild "until the owner asks". This design takes the request of 2027-01-01, which named no exceptions, as that ask for order and length only; their reading cards are not rewritten.

They are already short: 5 or 6 graded cards after three reading screens. For them the work is mostly order. Where the cards allow it, a task moves up between the reading screens, so a lesson no longer opens with two screens of reading; at most one graded card is removed. Whether a task can move up depends on what it needs to have been read first, so this is decided card by card, and a lesson where nothing can safely move stays as it is.

## Rules for choosing cards

Kept, always:

1. The first card and the last card, in their places.
2. Every card that states a fact a kept card needs, ahead of that card. A card that gives its own answer to introduce a piece of code stays together with at least one later card that asks for the piece without giving it.
3. The card where the story's problem is put right.
4. At least one card where the learner produces the lesson's new thing, by building or typing.
5. A card whose skill belongs to an earlier lesson, unless that skill comes back within the next two lessons anyway. These cards are the only places an old skill returns, and the audit found too few of them.

Checked for each chapter after choosing: each skill is still used on at least two of the five pages and all four characters still appear (rule 8 of the story bible), and the chapter quiz still asks every skill.

Removed first:

1. A second card that asks the same thing in the same form.
2. "Type the tag name" when a later card has the learner type more of the same tag.
3. "What is this attribute for?" straight after the learner has used it.
4. The missing quote mark. It returns as a puzzle in lessons 16, 18, 19, 20, 23, 24, 26, 28 and 29. It stays in lesson 15, where it is taught, and in about every third lesson after.
5. The largest typed card of a growing run, in every shape.

After choosing, each lesson is read through in its new order with both tutors' lines beside it. A line that no longer fits is one that points back at a card no longer before it ("again", "this time", "like the last one"), counts ("a few times today", "the biggest one today", "last question" on a card that is not last), or greets or says goodbye in the wrong place. Each such line is written again in that tutor's voice and recorded again. A line for a removed card is taken out.

## What it looks like: lesson 16, worked through

Lesson 16, "Next door on the same site", teaches linking to a page of your own site by its file name. Its shape is Exact. Today it has 12 cards:

| # | Card | Fate | Why |
| --- | --- | --- | --- |
| 1 | Choose: which is the garden page's file name | kept | first card; teaches that a page is a file ending in `.html` |
| 2 | Build the whole link to `garden.html` | kept | the new thing, built once |
| 3 | Choose: where does `workshop.html` lead | removed | asks again what card 2 just showed |
| 4 | Build: mend Alto's link | kept, moved after 5 | the story's problem is put right here |
| 5 | Choose: where does the browser look for `https://kitchen.html` | kept, moved before 4 | see it break; names the slip |
| 6 | Build: put back the missing quote mark | removed | the quote mark, which returns two lessons later |
| 7 | Type the file name that fits the link | kept | first typed card |
| 8 | Choose: which link leads to the home page | kept | tells the learner that the home page is `index.html` |
| 9 | Type `href` and a file name | removed | a second typed card of the same kind, between 7 and 10 |
| 10 | Type the whole link home | kept | typed again in a new place; needs card 8 |
| 11 | Choose: a link to another site | removed | an earlier skill that comes back in lessons 17 and 19 |
| 12 | Choose: the link to the gallery page | kept | last card; the recap film ends on it |

After: 8 cards in the order 1, 2, 5, 4, 7, 8, 10, 12. Build, see it break, mend, type, a new fact, type it in a new place, the closing question. Two typed cards, with a question between them; card 10 has three gaps, the most allowed. No card is reworded.

Lines to record again, from Joe's side: card 5 opens with "Here's that slip again, this time for Alto's kitchen", which must now introduce the slip; card 4's opening line ("This is Alto's link, the one that went wrong") is read again against the new order and probably stands. Alto's lines for this lesson are on PR #306 and are read the same way once it is merged.

For the other lessons the doc gives only targets, because a first attempt to sketch them from card titles alone got lesson 16 wrong (it dropped card 8). Each lesson is chosen with its cards and both tutors' lines open.

| Chapter | Graded cards now | Target |
| --- | --- | --- |
| 1 Text on a page (lessons 1 to 8) | 54 | about 44 |
| 2 Lists (9 to 13) | 33 | about 29 |
| 3 Links (14 to 21) | 94 | about 58 |
| 4 Pictures and line breaks (22 to 29) | 95 | about 58 |

## How the work is done

Chapter by chapter, through the course pipeline's rules for the owner's edits (`.claude/skills/build-course/owner-edits.md`):

1. Record the owner's note in each chapter's `owner-notes.md`.
2. For each lesson: choose the cards, reorder, update `estimated_duration`, update the chapter's `plan.md`, renumber both voice files, drop the lines of removed cards, and write the new words for each line that no longer fits.
3. Machine checks: `import_course --dry-run`, `course_counts`, `check_voices` after import.
4. One look by the reviewers the pipeline names for this kind of change: `lesson-reviewer`, `question-reviewer`, and a fresh `beginner-tester` playing the course from lesson 1 to the end of the chapter, because teaching that a later card rests on may have gone. They are told what changed and nothing about what is expected. Findings are fixed by moving or restoring cards, never by rewording. A finding that only asks for the old length back is refused with this design as the reason.
5. The browser check (`scripts/check-course.sh`).
6. **The words and the cost, before any recording.** The owner is shown each line to be recorded again, old words beside new, for both tutors, with the number of characters and the ElevenLabs credits it costs (one credit a character). Nothing is recorded before the owner's yes to both. The lines are then recorded with each tutor's saved voice and settings, exactly as the existing lines were, and loaded with `load_voice`.
7. The owner unpublishes the chapter's lessons and sets the course private; then the import into the local database, and a report for the owner: each lesson before and after, every tutor line that no longer fits, every place where a film's words no longer match the lesson, and the gaps where a shape wanted a card that does not exist.
8. The owner publishes, plays the chapter and says yes or what to change.

When all four chapters are done, one more fresh beginner plays the whole course from lesson 1 to 29, because chapter 3 is reshaped and tested before the chapters under it.

**Chapter 3 is the trial.** It has the longest lessons, all four shapes and a quiz. The other three chapters wait for the owner's verdict on it.

Also changed once, with the first chapter:

- `MIN_CARDS` from 8 to 5 in `apps/blog/course_import/counts.py`, its test, the sentence in `content/courses/README.md`, and the three reviewer descriptions that quote "8 to 15 cards" (`.claude/agents/lesson-reviewer.md`, `question-reviewer.md`, `scenario-reviewer.md`).
- Rule CU-08 in `docs/learning-research/curriculum.md`, which serves every course and says of itself that "the numbers are a product decision, not a finding". Its title goes from "A lesson fits in about 5 to 8 minutes and about 8 to 15 cards" to "A lesson fits in about 3 to 6 minutes and about 5 to 10 cards", and its "Fail it when" from "clearly fewer than 8 or clearly more than 15 cards" to "clearly fewer than 5 or clearly more than 10 cards". `MAX_CARDS` stays 15 in the check, so that lessons not yet reshaped still pass.
- A rule 13 in the story bible's "Rules for every lesson", for chapters still to be written: choose a lesson's shape from what it teaches; 6 to 8 graded cards; no growing run of typed cards at the end unless typing is the lesson. This is the owner's note turned into a rule, which the pipeline allows without a further yes.

The `lesson-writer` and `chapter-plan` skills are not changed here. They say to write the cards the plan lists, and the plan will follow the story bible's new rule.

## Decided by the owner on 2027-01-01

1. **What hurts**: the steps are repetitive and predictable; the typed cards that grow; too many steps.
2. **How far to go**: reorder, and record again the tutor lines that no longer fit. The other choices were to remove cards and move only what breaks nothing, or to reorder and drop misfit lines so the tutor is silent on those cards.
3. **PR #306** (Alto's words for lessons 14 to 29): its conflict with `main`, which is only in `CLAUDE.md`, is resolved on its own branch; the owner merges it; the trial then starts from `main` with both tutors' words.

## Still for the owner to approve, with this design

1. **One sentence of the approved outline.** Before: "Each lesson teaches one idea and takes about 5 to 8 minutes." After: "Each lesson teaches one idea and takes about 3 to 6 minutes."
2. **Rule CU-08**, as given under "Also changed once".
3. **Chapter 3 as the trial.**

The course's stated length ("About 7 hours" in the outline and `course.json`) is for all nine chapters and is not changed here. The audit suggests stating what exists; that is separate.

## Left to the builder

- The exact cards for each lesson, within the rules above.
- Whether a task can move up in each of lessons 2 to 13.
- The script that renumbers the voice files.
- The new words of each line to be recorded again, which the owner then approves.

## Risks

- **A shape fits badly.** Some lessons sit between two kinds (26, picture size, is part new attribute, part exact). The sorting above is a first pass; a lesson may change kind when its cards are read.
- **Less practice.** Fewer cards mean fewer tries at each skill inside the lesson. The practice page is what makes up for it, and the audit found it hard to reach; that fix matters more once lessons are shorter.
- **Less typing.** The audit's finding 4 was that learners complete HTML and never write it. Three of the four shapes remove the largest typed cards, which moves further from that. The owner chose shorter lessons knowing the audit; the answer to finding 4 is the later "write it" card, not longer typed runs.
- **Cost.** Every moved card risks two lines for each of two tutors. The trial will show how many lines a chapter really needs; the owner sees the count and the credits before anything is recorded.
- **A new recording that sounds different** from the lines round it. The same saved voice and settings are used; the owner hears the chapter before approving it.
- **Points.** A lesson pays 10 points a card, so shorter lessons pay less. Scores already earned are kept.
