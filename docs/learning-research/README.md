# Learning research sheets

These sheets hold the rules that the course writers follow and the course reviewers check against. Each rule names the source it came from, so anyone can see why a reviewer sent work back.

## The sheets

| Sheet | Prefix | Used on |
|---|---|---|
| [`curriculum.md`](./curriculum.md) | `CU` | course outlines and chapter plans |
| [`scenarios.md`](./scenarios.md) | `SC` | the story world, the character bios and each lesson's scenario |
| [`lesson-writing.md`](./lesson-writing.md) | `LW` | lesson text and examples |
| [`questions.md`](./questions.md) | `QP` | quiz cards, puzzles and the question pool |

A sheet has 8 to 15 rules. The sheets serve every course, so no rule names a story character: the cast is read from the course's `work/story-bible.md`.

## The format of a rule

```markdown
### CU-03 A short statement of the rule
**Do:** what the writer does.
**Fail it when:** what a reviewer can point at in the work.
**Why:** one or two sentences, with how strong the evidence is.
**Source:** Author (year), title, link.
```

A rule keeps its number for good, because old review files quote it. A dropped rule's number is not used again.

## How a reviewer uses a sheet

Go through the rules one by one. For each fault, give the rule's number, quote the rule, name the chapter, lesson or card, and ask for a specific change. Only the "Fail it when" line decides whether work fails. The "Why" line shows how much weight the rule can bear when two rules pull in different directions.

## How strong the evidence is

- **Strong:** many studies, or a review that pools them, point the same way.
- **Mixed:** studies disagree, are few or small, or tested other learners or other subjects than ours.
- **Practice advice:** the advice of experienced teachers, a theory with little testing, or a published course's example.
- **Product decision:** the owner's choice for this app, not a research finding. The source is the [design document](../superpowers/specs/2026-12-21-course-writing-skills-design.md), or the owner's later decisions below.
- **App rule:** how the app works, so breaking the rule gives the learner a broken or unfair card. The source is the code.

Very little of this research was done on adults teaching themselves HTML in an app. Where a study used children, another subject or a classroom, the "Why" line says so.

## The owner's later decisions

Made after the design document. Where the two differ, these win.

| Date | Decision | Rules it changed |
|---|---|---|
| 2026-12-23 | Lessons "start dead simple. Less reading, more doing": every screen is a task with a sentence or two before it, a result is seen before a question asks about it, and help fades from picking to tapping to typing. | CU-08, CU-09, CU-15, LW-01, LW-03, LW-04, LW-15, QP-01, QP-05, QP-14 |
| 2026-12-25 | An explainer (a concept card) may be the first step of a lesson, with only tasks after it. | CU-15, LW-15 |
| 2026-12-25 | One character may teach a course aloud. In the HTML course that is Alto. | SC-12 |

Two lessons show the style, and the owner has said yes to both: [lesson 1 of the HTML course](../../content/courses/html/lessons/01-two-notices-in-one-lump.json), and [the trial that starts with an explainer](../../content/courses/html-picture-trial/lessons/01-the-empty-gallery-wall.json). Follow their shape. They are not proof that a rule is met.

**Lessons written before the change.** Lessons 2 to 13 of the HTML course were finished in the older style, with reading screens. Until the owner asks for one to be rebuilt, do not fail it on CU-15 or LW-15, or on the LW-04 test that an effect is seen before it is asked about. Every other rule applies to it as it now reads: the other changes only allow more than before.

## Adding or changing a rule

- A rule goes in only when its source has been opened and read, or when it is the owner's decision, which is then added to the table above. A search result's summary does not count, and neither does memory.
- When only the abstract was read, the "Source" line says "(abstract read)", and the rule claims no more than the abstract does.
- Say it in your own words. Do not copy long passages.
- If the source turns out not to support the rule, correct the rule or drop it.
