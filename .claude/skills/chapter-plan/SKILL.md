---
name: chapter-plan
description: Plans one chapter of a course whose outline the owner has approved, giving each lesson its idea, scenario, goal, skills and cards, and the chapter quiz its coverage. Use as the /build-course stage after approval, when a chapter in work/status.md is "not started". Not for the course outline (course-outline) or for writing lesson files (lesson-writer).
argument-hint: "<course folder> <chapter key>"
---

# Plan a chapter

Read `.claude/skills/build-course/shared.md` first, then `<course>/work/status.md`. The outline must be `approved` and this chapter `not started`; if not, say what the status is and stop.

**Reads:** `work/outline.md` and `work/story-bible.md`; the plans of earlier chapters; `docs/learning-research/README.md`, `curriculum.md` and `scenarios.md`; rules LW-01, LW-03, LW-04, LW-07 and LW-15 in `lesson-writing.md`, because they decide which cards a lesson needs; the two model lessons that the README there names; `content/concepts/README.md` and the folder names beside it, for the explainers that exist.
**Writes:** `work/chapters/<key>/plan.md`, and its reviews.

If `plan.md` is already there, go on from it: see "Going on after a stop" in `shared.md`.

## 1. Write the plan

Keep to the lessons, ideas, skills and order that the outline gives this chapter. If one of them cannot work, stop and ask the owner. Do not plan around it quietly.

`plan.md` starts with:

- **The chapter ends when**, from the outline;
- **Earlier skills it brings back**, and in which lessons, or that this is the first chapter;
- which of its skills later work rests on, and the lessons that practise each.

Then one section for each lesson, headed `## Lesson <number>: <title>`:

- **New idea:** one sentence. A lesson that joins ideas, and the chapter quiz, say "none" and what they join.
- **Goal:** what the learner can do afterwards, as a skill and not as a story event.
- **Skills:** the slugs its questions and puzzles will carry.
- **Needs:** the earlier skills it depends on, with their lessons. Include what the scenario and cards need, not only what the outline lists.
- **Scenario:** who the character is, which page this is, what is wrong and why it matters to them, and what the learner does about it.
- **The change that saves the day:** the few characters or lines of code that solve it. If the problem could be solved without the new idea, choose another problem.
- **Rule without the story:** the idea in words that fit any site.
- **Cards:** how many, about how many minutes, and the cards in order, each with the one thing it adds. Every card is a quiz or a puzzle (CU-15): name its type, and what the learner has to choose, tap or type. Say which card first shows each effect that a later question asks about. If an explainer about this idea exists, plan it as card 1, a `concept_card`, and say so to the owner: it has to be uploaded in Wagtail before the dry run passes. Never plan one that does not exist yet. If you plan a reading screen, say why a task cannot do its job.
- **Used on:** the pages or problems the skill is used on.

The last lesson is the chapter quiz. After its section, add the table of what it covers, with a row for every skill of the chapter:

```markdown
| Skill | Checked by |
|---|---|
```

End the plan with the chapter's videos. They are made last, from the finished lessons, so list them and plan nothing about their content:

```markdown
## Videos: the last step

| Video | For | State |
|---|---|---|
| Intro | Lesson <number>, a row for each lesson but the quiz | not made |
| Chapter film, after the quiz | The chapter | not made |
| Recap with the last question | Lesson <number>, a row for each lesson but the quiz | not made |
```

**State** is `not made`, `shown`, `approved` or `in the app`. A recap needs its lesson to end on one quiz question that stands alone, so plan the last card that way. The reviewers do not judge this section.

Read each character's bio again before you write a scenario for them, and "Rules for every lesson" before you start.

## 2. Have it reviewed

Run the review in `shared.md` with `curriculum-reviewer` and `scenario-reviewer` on the plan. Its files go in `work/chapters/<key>/reviews/plan/`, and its rounds are the `plan` number under "Review rounds used".

If a finding is really about the approved outline or story bible, ask the owner as `shared.md` says. If they say no, answer the finding as refused, with their reason.

## 3. Hand on

When the review is settled, set the chapter's stage to `planned`. Under `/build-course`, go back to its table.
