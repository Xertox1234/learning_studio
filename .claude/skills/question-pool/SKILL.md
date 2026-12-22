---
name: question-pool
description: Writes a chapter's question pool, the extra tagged quizzes and puzzles kept for catch-up practice, to its target size and through the dry run. Use as the /build-course stage when a chapter in work/status.md is "lessons written". Not for the questions inside lessons or the chapter quiz (lesson-writer), and not for exercises made as Wagtail pages (create-exercise).
argument-hint: "<course folder> <chapter key>"
---

# Write a chapter's question pool

Read `.claude/skills/build-course/shared.md` first, then `<course>/work/status.md`. The chapter must be at `lessons written`; if not, say what the status is and stop.

The pool is for a learner who needs more practice on one skill, perhaps weeks after the lesson. The owner does not sign it off, so an item that you are unsure of should not be in it.

**Reads:**

- the chapter's lessons, and those of earlier chapters;
- `course.json`, for the chapter's skills;
- `work/story-bible.md`, and in `work/outline.md` what the learner already knows;
- `docs/learning-research/README.md`, all of `questions.md`, and rules LW-09 and LW-11 in `lesson-writing.md` and SC-10 in `scenarios.md`;
- "Question pool" and "Cards" in `content/courses/README.md`.

**Writes:** `pool/<key>.json`. If it is already there, a run stopped: go on from it.

## 1. Write the items

- **How many:** at least three for each of the chapter's skills, not counting any question in a lesson. Write four where you can, so that dropping one leaves enough.
- **Which types:** only `quiz`, `fill_blank_code`, `multiple_choice_code` and `tap_build_code`. The file needs at least one `quiz`. Give each skill more than one type.
- **Which skill:** each item's `skill` is the one it tests. An item on an earlier chapter's skill is allowed, but does not count towards the three.
- **No repeats:** before writing for a skill, list the lesson questions and puzzles that carry it. A pool item uses a different page and different code from those, and asks for something that remembering the lesson's answer would not give. The page may lie outside the story world. Two pool items must not be the same question with other words in it.
- **Each item stands alone.** It says everything the learner needs, and needs only what was taught by the end of this chapter.
- **On the page** a pool item looks like a lesson card, so the four points about the app in `.claude/skills/lesson-writer/SKILL.md`, section 1, hold here too.

## 2. Check your own text

No reviewer applies the lesson or scenario rules to a pool, so these three are yours alone. Go through every item, its explanations included:

- **LW-09:** list each technical word, and find the lesson that explains it.
- **LW-11:** cut each sentence that does no work.
- **SC-10:** put a character's words beside their bio. If an item does not need a character, leave them out.

Then take the `QP` rules one at a time over the whole file. Work every item as a learner would, and look for a second right answer.

## 3. Run the checks and hand on

Run the machine checks in `shared.md`. Both must be clean, with no missing pool file and every count met. Then set the chapter's stage to `pool written`. Under `/build-course`, go back to its table, where the chapter review comes next.
