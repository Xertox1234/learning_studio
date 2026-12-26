---
name: lesson-writer
description: Writes one planned chapter's lesson files and chapter quiz in the course importer's format, and gets them through the dry run. Use as the /build-course stage when a chapter in work/status.md is "planned". Not for the extra question pool (question-pool), not for single exercises made as Wagtail pages (create-exercise), and not for changing lessons the owner has commented on (build-course).
argument-hint: "<course folder> <chapter key>"
---

# Write a chapter's lessons

Read `.claude/skills/build-course/shared.md` first, then `<course>/work/status.md`. The chapter must be `planned`; if not, say what the status is and stop.

**Reads:**

- `work/chapters/<key>/plan.md`, `work/story-bible.md`, and in `work/outline.md` what the learner already knows;
- `docs/learning-research/README.md`, and all of `lesson-writing.md`, `questions.md` and `scenarios.md`, including the text before the first rule, which says what the learner sees and when;
- `content/courses/README.md`, for every card and field;
- the two model lessons that the README in `docs/learning-research/` names, for the shape of a lesson made of tasks;
- the lessons of earlier chapters, for the words they have already explained and how the characters have spoken. Do not copy the shape of those with reading screens: they are from before the change that the README describes.

**Writes:** `lessons/NN-<slug>.json`, one for each lesson in the plan.

Lesson files that are already there are from a run that stopped. Read them against the plan, keep what is good and write the rest.

## 1. Write the lessons, in order

One lesson at a time, because each builds on the words and examples before it.

- `NN` is the lesson's number from the plan, in two digits.
- Give `slug`, `title`, `intro`, `chapter` and `estimated_duration`. The chapter's last lesson is its quiz: `"is_chapter_quiz": true`.
- The `intro` tells the scenario. Read the character's bio again before writing their words.
- Write the cards the plan lists, in its order. You may join or split cards if the text reads better, but the new idea, the skills and the change that saves the day stay as planned.
- The last card is a `quiz`.
- Use `quiz`, `fill_blank_code`, `multiple_choice_code` and `tap_build_code`. Teach inside them, in the title or question and in the explanation (LW-15). Use `text`, `heading`, `code_example` or `callout` only for a reading screen that the plan gives a reason for, and a `concept_card` or another type only when the plan names it.
- Leave out `intro_video` and `voice`. The film (`lesson-video` skill) and the recordings are made after the owner has said yes to the lesson, and the dry run fails on one that is not in Wagtail.

Four things about the app are easy to get wrong, and the dry run does not catch them. `questions.md` has the details:

- `ai_hints` and `ai_explanations` show only **after** the right answer. They are explanations, not hints.
- A quiz question and its options lose their line breaks and show code as ordinary text. Keep code in them short enough for one line.
- An HTML or CSS puzzle has no `expected_output`.
- Quiz options show in the order you write them, so vary the place of the right one across the chapter.

## 2. Read them as the reviewers will

Before running anything, take the `LW`, `QP` and `SC` rules one at a time over each lesson, and fix what fails. Work every puzzle and quiz yourself from the learner's side. This does not replace the review: it saves a round.

If the plan itself turns out to be wrong, change `plan.md` too, so that the two agree. If the approved outline would have to change, stop and ask the owner.

## 3. Check them

Run the machine checks in `shared.md`:

- **The dry run** must be clean.
- **`course_counts`** may list only one shortfall, that the chapter has no pool file yet. Fix any other. If a lesson is too long, split or cut it as the plan allows. Do not pad a short one: give it the practice it lacks.

## 4. Hand on

Set the chapter's stage to `lessons written`. The reviewers come later, when the pool is there too. Under `/build-course`, go back to its table.
