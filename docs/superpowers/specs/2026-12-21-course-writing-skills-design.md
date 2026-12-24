# Course writing and reviewing skills: design

Status: approved by the owner, 2026-12-21. Piece 2, part 2 of
`2026-12-20-course-system-roadmap.md`. Part 1 (the importer, the browser check
and the live HTML preview, `2026-12-20-course-importer-design.md`) is merged;
part 3 (concept-card suggestions) comes after this.

## Intent

The owner wants beginner courses written by a guided pipeline whose writing
and checking roles are grounded in learning research ("actual science behind
them"), with the owner's part at the end: approve the outline, then check
lessons in the browser. This part builds those roles as Claude Code skills and
agents and proves them on a real course.

**Finished means** (owner's choice B, 2026-12-21): the skills and reviewer
agents exist; they have produced an HTML course outline the owner approved;
and chapter 1 of that course is in the development Wagtail as drafts, played
by the browser check, which the owner has looked at.

## The shape of a course (unchanged, from piece 1)

```
HTML (course)
├── Chapter 1
│   ├── Lesson 1 … cards … ends with a quiz card
│   ├── …
│   └── Chapter 1 quiz (the chapter's last lesson, is_chapter_quiz)
├── Chapter 2 …
```

Every quiz question and puzzle carries a skill from its chapter or an earlier
one. Besides the lessons, each chapter gets a **question pool**: extra tagged
questions and puzzles for catch-up (piece 3). Learners do not see the pool in
this part.

## Owner's decisions

- Finished = skills plus HTML chapter 1 as checked drafts (choice B).
- **One story world for the whole course.** The HTML course's cast is the
  owner's tutor characters Alto, Orb, Shard and Joe. The learner is the newcomer
  who fixes their websites; the site grows chapter by chapter.
- **Each course has its own characters** (2026-12-21). Those four are for the
  HTML course only; a later course gets a different cast. Floater belongs to an
  upcoming cast and does not appear in the HTML course. Nothing in the
  skills or agents may name or assume the HTML cast.
- The characters appear as themselves in the text. There is no "your tutor"
  slot: the learner's picked tutor (the app's tutor picker) is simply one of the
  friends in the world. (Owner agreed to the proposal.)
- **Character bios are drafted with the outline** and approved by the owner
  with it: personality, way of speaking, role in the world, which part of the
  site is theirs. The app has names, looks and animations, no written
  personalities.
- **Approach A**: stage skills run by a guided `/build-course`, reviewer roles
  as separate agents in `.claude/agents/`, work handed on as files.
- **The question pool does not need the owner's approval** (2026-12-21). This
  replaces the roadmap's line that catch-up draws only on questions the owner
  approved. AI still never writes questions live: the pool is written, checked
  and reviewed ahead of time.
- **The owner notes edits while going through the finished lessons.** The
  pipeline has to take those notes and act on them (see "Owner's edits").
- From the roadmap, still binding: no up-front interviews; no LangGraph; AI
  never writes questions live; no hearts or guilt mechanics; nothing is
  published by the pipeline; a reviewer can send work back twice at most.

## Proposals the owner did not object to (made 2026-12-21)

1. The story world and the site it needs are proposed with the outline and kept
   in a **story bible**, with the cast bios. Every writer and reviewer reads it.
2. **Each lesson stands alone**: it may refer back to the story but never
   needs an earlier lesson's plot to make sense, so catch-up can lift questions
   out and a learner dropping in is not lost.
3. **Short lessons**: one new idea each, about 5 to 8 minutes, about 8 to 15
   cards, ending in the required quiz card.
4. **Reference sheets are researched once, now, with citations.** Every rule in
   a sheet names its source. Reviewers apply them as checklists and quote the
   rule they fail work on.
5. **The simulated beginner sees only what a learner sees**: the lesson up to
   the puzzle, never the answers.
6. **Machine checks come before reviewers**: the importer's dry run and the
   browser check catch format and puzzle faults first.

## Goals

- A repeatable `/build-course <language>` that, from the language alone,
  researches, proposes an outline with world and bios, stops for approval, then
  builds one chapter per run.
- Reviewer agents whose verdicts are specific (rule quoted, card named) and
  traceable to research.
- HTML chapter 1 that the owner would publish after a visual check.

## Non-goals

- Concept-card suggestions (part 3). The lesson writer leaves no placeholders
  for them; part 3 reads finished lessons.
- Catch-up, mastery tracking, showing the pool to learners (piece 3).
- Chapter projects (piece 4).
- Chapters 2 onwards of the HTML course (later runs of the same command).
- Changes to the app's learner screens.

## Anti-goals

- Reviewers that rubber-stamp: a review with no rule quoted is a failed review.
- Lessons that read as AI filler: generic praise, padding, "In this lesson we
  will learn".
- Characters drifting from their bios between lessons.
- Anything the importer or browser check would reject reaching a reviewer, or
  anything reaching the owner that the browser check did not play.

## Approaches considered

- **A. Stage skills plus reviewer agents (chosen).** Each stage a skill, each
  reviewer an agent with a clean context and its sheet; files carry the work.
  Most pieces to build; independent review; resumable.
- **B. One writer skill that reviews itself against the sheets.** Cheapest,
  but the writer grades its own work and tends to agree with it, which the
  roadmap's separate roles exist to prevent.
- **C. A scripted multi-agent workflow.** Repeatable and parallel, but needs
  the owner's explicit go-ahead each run, costs most, and an approval stop in
  the middle is awkward.

## Design

### Files

Course sources stay where part 1 put them. The importer reads only
`course.json` and `lessons/*.json`; everything else in the folder is the
pipeline's.

```
content/courses/<course>/
  course.json                 the importer's course file
  lessons/NN-<slug>.json      the importer's lesson files
  pool/<chapter-key>.json     question pool per chapter (new)
  work/
    research.md               language research with sources
    outline.md                chapters, skills, lesson ideas, for approval
    story-bible.md            world, cast bios, the site and its state per chapter
    status.md                 the run ledger: stage reached, approvals, open items
    chapters/<key>/plan.md    per-lesson topic, scenario, goal, skills
    chapters/<key>/reviews/   one file per review round, per reviewer
    chapters/<key>/owner-notes.md  the owner's edits and what was done for each
```

The cast belongs to the course. `/build-course` takes character names the owner
gives when starting a course and drafts their bios; if none are given, the
outline proposes a cast. Either way the owner approves it with the outline.

`work/` is committed (`build/` could not be: `.gitignore` ignores that name): it is the record of why the course is the way it is,
and the next run reads it. Research sheets for the reviewer roles live in
`docs/learning-research/`, one per role, so the owner can read them.

### Stages (skills under `.claude/skills/`)

`/build-course <language-or-course-folder>` is the guide. It reads
`work/status.md`, says where the course stands, and runs the next stage.

1. **`course-outline`**: researches the language for absolute beginners (web
   sources, cited in `research.md`); proposes chapters with skills, a lesson
   list per chapter, the story world, the cast bios and the site; writes
   `outline.md` and `story-bible.md`; gets them reviewed by the curriculum and
   scenario reviewers; then **stops for the owner's approval**. On approval it
   writes `course.json`.
2. **`chapter-plan`**: for one chapter, each lesson's topic, scenario and goal,
   the skills it tags, and the chapter quiz's coverage. Reviewed by curriculum
   and scenario reviewers.
3. **`lesson-writer`**: writes the chapter's lesson files and chapter quiz in
   the importer's format, then runs `import_course --dry-run` until clean.
4. **`question-pool`**: writes the chapter's pool file.
5. The **review round** (below), then the browser check, then a real import
   into the development database, and a report to the owner: drafts to open,
   screenshots, anything parked.

Every stage writes its outcome to `status.md` before handing on, so a stopped
run resumes from the files.

### Reviewer agents (`.claude/agents/`)

Each has its own reference sheet and reads only the files it is given.

| Agent | Checks | Grounded in (sheet covers, with sources) |
|---|---|---|
| `curriculum-reviewer` | outline and chapter plans: order, prerequisites, one idea per lesson, skills that are testable | backward design, prerequisite mapping, cognitive load |
| `scenario-reviewer` | world, bios, each lesson's scenario: the code change really saves the day, characters stay in character, lessons stand alone | anchored instruction, situated learning |
| `lesson-reviewer` | lesson text and examples | cognitive load, worked examples, PRIMM, subgoal labels, plain language |
| `question-reviewer` | quiz cards, puzzles, pool | retrieval practice, Parsons problems, misconception-based distractors, item-writing rules |
| `beginner-tester` | works every puzzle and quiz from the lesson so far, without answers | (simulates the learner; reports where it got stuck and why) |

A review file lists findings, each with the card or section, the sheet rule
quoted, and a requested change. The writer answers each finding (fixed, or
why not). A reviewer may send the same work back twice; after that the open
findings are **parked** in `status.md` and listed in the owner's report.

### Pool

`pool/<chapter-key>.json` is `{"cards": [...]}` in the lesson card format, only
`quiz`, `fill_blank_code`, `multiple_choice_code` and `tap_build_code`, each
with a `skill` from that chapter or earlier. The importer gains a check of pool
files with the same card and skill rules (it validates them, imports nothing).
Target size: at least three items per skill beyond those used in lessons.

Because no person signs the pool off, machines and reviewers must prove it: the
question reviewer reads every item, the beginner tester works every item, and
the browser check plays every item with its right answer. For that,
`check-course.sh --pool` plays a temporary course made only of the pool, one
lesson per chapter, in its throwaway database. A lesson must end with a quiz, so
each pool needs at least one quiz card. The real import never contains the pool,
and no app code changes. A pool item that fails and cannot be fixed within the review limit is
dropped from the pool, not parked.

### Owner's edits

The owner goes through the finished lessons and says what to change, in chat,
in any wording. `/build-course` records each note in `owner-notes.md`, changes
the course files (never the Wagtail pages: the importer refuses a lesson that
was edited there), fixes the same fault in the chapter's other lessons and
pool, then repeats the dry run, the browser check and the import. A note that
is really a rule ("shorter intros") also goes in the story bible, so later
chapters of the course follow it.

### Machine checks

- `import_course --dry-run` after every write of lesson or pool files.
- The browser check must take the last chapter from the lesson files, as the app
  does (the last chapter that has a quiz), not from the end of `course.json`.
  Otherwise it fails on a course with only chapter 1 written.
- `scripts/check-course.sh` once the chapter passes review; the owner gets its
  screenshots.
- Then the real import, which makes drafts in the private course.

### How the chapter-1 run reaches the owner

The HTML run happens in a worktree on its own branch and ends in a pull request
holding the course files and `work/` record, like any other change. Two owner
stops: approving the outline (with world and bios), and checking chapter 1's
drafts and screenshots, noting edits as they go.

## Left to the builder

- Exact skill and agent prompts, and which model each runs on (a reviewer may
  run on a cheaper model if its findings stay specific).
- The research for each sheet: which sources, how many rules. Every rule cited.
- How the pool check is exposed (a flag on `import_course` or its own command).
- Wording of the owner's report and of `status.md`.
- How the beginner tester is given "the lesson so far" without answers.
