# Course Writing and Reviewing Skills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A guided `/build-course` that researches a language, proposes an outline, then writes and reviews one chapter per run, proven on chapter 1 of an HTML course.

**Architecture:** Five skills in `.claude/skills/` do the stages; five agents in `.claude/agents/` review, four of them from cited reference sheets in `docs/learning-research/`. Work passes between them as files in `content/courses/<course>/`. Small Python and shell additions let machines check what no person will: the question pool, and puzzles answered from a learner's view.

**Tech Stack:** Claude Code skills and agents (Markdown), Django 6.1 / Wagtail 8.1.1, Python 3.13, bash, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-21-course-writing-skills-design.md`

## Global Constraints

- HTML course cast: **Alto, Orb, Shard and Joe**. Floater does not appear in it. No skill, agent or sheet names any character: the cast is read from the course's `work/story-bible.md`.
- The learner is the newcomer who fixes the characters' websites. No "your tutor" slot in the text.
- Lessons: one new idea, about 5 to 8 minutes, about 8 to 15 cards, last card a `quiz`. Each lesson makes sense without an earlier lesson's plot.
- Callout types are only `info`, `warning`, `tip`, `danger`.
- Pool: only `quiz`, `fill_blank_code`, `multiple_choice_code`, `tap_build_code`; at least three items per skill beyond those in lessons; at least one `quiz` per file. It never needs the owner's approval. An item that cannot be fixed is dropped.
- A reviewer sends the same work back twice at most; what is still open is parked in `work/status.md` and listed in the owner's report.
- Every reference-sheet rule cites a source that was opened and read. Paraphrase; no long quotations.
- The pipeline never publishes, never edits Wagtail pages, never touches production, writes no hearts, streak or guilt mechanics, and no concept-card placeholders.
- No changes to learner screens in `frontend/src/`.
- Tests run serially with Docker running. Every `manage.py` command takes `DJANGO_SETTINGS_MODULE=learning_community.settings.development`; in a worktree set a throwaway `SECRET_KEY` for the shell and never write it down. The venv is `/Users/williamtower/projects/learning_studio/.venv`. Never copy `.env`.
- `check-course.sh` runs outside the sandbox (Chrome), one at a time, after `npm ci && npm run build` in the worktree's `frontend/`.
- Commit messages end with the `Co-Authored-By` trailer the controller's session gives; put the exact line in every brief.

## Review Focus

1. A pool puzzle whose blanks and answers do not match: must fail the check and name the file. (Task 2)
2. A course with only chapter 1 written: the check must pass. (Task 3)
3. An answer leaking into the beginner's view (hint, explanation, a later card): the simulated learner would then prove nothing. (Task 4)
4. A run stopped partway, or a second `/build-course` on an existing course: must resume from the files, never redo approved work. (Task 8)
5. The owner edited a draft in Wagtail before giving notes: the importer refuses that lesson, and the report must say so plainly, not claim the edit went in. (Task 8)

## Branches

- Tasks 1 to 8: branch `feat/course-writing-skills` from `main`, one pull request.
- Tasks 9 and 10: branch `content/html-course`, cut from the first branch, its own pull request.
- Agents and skills load when a session starts. A session started elsewhere will not list the new ones: dispatch a general-purpose agent told to read the agent file and follow it, with only the tools that file lists.

## Files

| File | Responsibility |
|---|---|
| `apps/blog/course_import/pool.py` | Read pool files; write the pool-only course |
| `apps/blog/course_import/beginner.py` | A lesson as a learner meets it; mark a learner's answers |
| `apps/blog/management/commands/write_pool_course.py`, `beginner_view.py` | Command-line access to those |
| `apps/blog/course_import/importer.py`, `chapters.py` | Check the pool during import |
| `scripts/check-course.sh`, `frontend/tests/course-check/course.spec.ts` | `--pool`; the last-chapter fix |
| `docs/learning-research/*.md` | Four cited reference sheets and an index |
| `.claude/agents/*.md` | Five reviewers |
| `.claude/skills/{build-course,course-outline,chapter-plan,lesson-writer,question-pool}/SKILL.md` | The stages |

---

### Task 1: The importer checks the question pool

**Files:**
- Create: `apps/blog/course_import/pool.py`, `apps/blog/course_import/tests/test_pool.py`
- Modify: `apps/blog/chapters.py` (`content_problems`), `apps/blog/course_import/files.py`, `apps/blog/course_import/importer.py` (`_check_content`, `import_course`), `content/courses/README.md`

**Interfaces:**
- Produces: `read_pool(course_dir: Path, chapters: list[ChapterSpec]) -> tuple[list[LessonSpec], list[Problem]]`. One spec per `pool/*.json`, in chapter order: `source="pool/<key>.json"`, `chapter=<key>`, `slug="pool-<key>"`, `number` from 1, `title=f"Pool: {chapter.title}"`, `intro="<p>Question pool.</p>"`, `is_chapter_quiz=False`. No `pool/` folder gives `([], [])`.
- Produces: `content_problems(content, allowed, *, needs_final_quiz: bool = True)` and the same keyword on `_check_content`.

- [ ] **Step 1: Write the failing tests** in `test_pool.py`, with the `valid_course()` helper from `test_files.py` and the database set-up from `test_command.py`

  - `test_no_pool_folder_is_fine`
  - `test_reads_pools_in_chapter_order`: files for `links` and `tags` give chapters `["tags", "links"]`
  - `test_unknown_chapter_file_is_a_problem`: `pool/nope.json` gives message `'nope' is not a chapter key of the course (keys: links, tags)`
  - `test_only_scored_cards`: a `text` card gives `a pool holds only quizzes and puzzles, not 'text'` at `card 1 (text)`
  - `test_needs_a_quiz`: only puzzles gives `a pool needs at least one quiz card`
  - `test_unknown_key_in_file`: `{"cards": [], "title": "x"}` reports `unknown key 'title'`
  - `test_import_refuses_a_pool_skill_from_a_later_chapter`: `import_course` raises `ImportProblems` naming `pool/tags.json`
  - `test_import_refuses_a_quiz_answer_outside_its_options`
  - `test_pool_not_ending_in_a_quiz_is_accepted`
  - `test_pool_is_never_imported`: after a real import, `LessonPage` count equals the number of lesson files, and the report does not mention the pool

- [ ] **Step 2: Run them.** `$VENV/bin/python manage.py test apps.blog.course_import.tests.test_pool`. Expected: import error for `pool`.
- [ ] **Step 3: Implement.** Reuse `_load`, `_Fields`, `_check_card` and `_lesson_content_blocks` from `files.py`; drop their leading underscores, since another module now uses them. `import_course` checks the pool with the skills it allows lessons to use, adds its problems to the same list, and plans no page for it.
- [ ] **Step 4: Run** `manage.py test apps.blog`. Expected: OK.
- [ ] **Step 5: Document** `pool/` and `work/` in the README: the format, that the pool is checked and never imported, and that `work/` is the pipeline's own record.
- [ ] **Step 6: Commit** `feat(courses): check a course's question pool`

### Task 2: Play the pool in the browser check

**Files:**
- Create: `apps/blog/management/commands/write_pool_course.py`
- Modify: `apps/blog/course_import/pool.py`, `scripts/check-course.sh`, `scripts/README.md`
- Test: `apps/blog/course_import/tests/test_pool.py`

**Interfaces:**
- Consumes: the pool file format from Task 1.
- Produces: `write_pool_course(course_dir: Path, target: Path) -> int`, the number of pool lessons written. `manage.py write_pool_course <course_dir> <target>`. `scripts/check-course.sh [--pool] <course-dir>`.

- [ ] **Step 1: Write the failing tests**
  - `test_pool_course_has_one_lesson_per_pool`: `target/lessons/` holds `01-pool-tags.json` and `02-pool-links.json`; `target/course.json` equals the source's
  - `test_quizzes_come_last`: every card is present, puzzles first, then quizzes, each group in its original order
  - `test_pool_course_imports`: `import_course(target)` succeeds
  - `test_no_pool_is_an_error`: raises `ValueError("the course has no question pool")`; the command turns it into a `CommandError`
- [ ] **Step 2: Run them.** Expected: FAIL, `write_pool_course` not defined.
- [ ] **Step 3: Implement both.** The function copies raw JSON, so what is played is what the pool file says.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Add `--pool` to the script.** Its output folder is named `<slug>-pool`. After the check database is migrated it runs `manage write_pool_course "$COURSE_DIR" "$OUT/course"` and uses that folder as `COURSE_DIR` from there on.
- [ ] **Step 6: Prove it both ways.** In a scratch copy of `sample-html`, add a pool of one puzzle of each kind and one quiz per chapter. `scripts/check-course.sh --pool <copy>`: PASS. Remove one `solutions` entry from a puzzle and run again: FAIL, with the pool lesson named in `report.md`. Then run without `--pool` on `sample-html`: PASS.
- [ ] **Step 7: Commit** `feat(courses): play a question pool in the browser check`

### Task 3: The check passes on a part-written course

**Files:**
- Modify: `frontend/tests/course-check/course.spec.ts:278`

- [ ] **Step 1: Reproduce.** In a scratch copy of `sample-html`, add a third chapter with one skill and no lessons to `course.json`. Run `scripts/check-course.sh <copy>`. Expected: FAIL on lesson 03, waiting for a "Chapter 2 complete" dialog.
- [ ] **Step 2: Fix.** `lastChapter` is the key of the last entry in `course.chapters` that has a lesson file with `is_chapter_quiz` true. This is the app's rule (`apps/api/views/wagtail.py`, `last_with_quiz`); say so in a comment.
- [ ] **Step 3: Run** on the copy and on `sample-html`. Expected: PASS twice.
- [ ] **Step 4: Run** `npm run lint` in `frontend/`. Expected: 0 errors.
- [ ] **Step 5: Commit** `fix(course-check): take the last chapter from the lessons written so far`

### Task 4: A lesson as a beginner meets it

The simulated beginner must not see answers, so a command writes what it may see and marks what it says.

**Files:**
- Create: `apps/blog/course_import/beginner.py`, `apps/blog/management/commands/beginner_view.py`, `apps/blog/course_import/tests/test_beginner.py`

**Interfaces:**
- Produces: `learner_parts(data: dict[str, Any]) -> list[str]`: Markdown, one part per scored card. A part holds the reading cards since the last scored card, then that card without its answer. From the second part on, each opens with `The app then showed:` and the previous card's answer and explanation, as a learner sees after solving it. A last part with only that is added at the end.
- Produces: `mark(data: dict[str, Any], answers: dict[str, Any]) -> list[str]`, one line per wrong or missing answer, empty when all are right. `answers` is keyed by card position from 1: a quiz is an option index; a puzzle is `{"1": "h1"}`, or a list of tokens per slot for `tap_build_code`.
- Produces: `manage.py beginner_view <lesson-or-pool.json> --out <dir>` writes `part-01.md` and so on. `manage.py beginner_view <file> --mark <answers.json>` prints the lines and exits 1 if there are any.

- [ ] **Step 1: Write the failing tests**
  - `test_a_part_ends_at_each_scored_card`
  - `test_answers_never_show_before_they_are_given`: for each of the four scored types, give `solutions`, `alternative_solutions`, `ai_hints`, `ai_explanations`, `explanation` and `correct_answer` marker strings; assert no marker is in the part that asks the card, and that the right answer and `explanation` are in the next part
  - `test_tap_build_pieces_are_mixed`: solution tokens and distractors are listed together, sorted, with nothing saying which is which
  - `test_choices_and_options_are_shown_in_order`: options are numbered from 0
  - `test_rich_text_is_readable`: `&lt;h1&gt;` appears as `<h1>`, `<p>` tags do not appear
  - `test_mark_follows_the_app`: typed answers are trimmed, case matters, `alternative_solutions` count; tokens must match exactly and in order
  - `test_mark_reports_a_missing_answer`: `card 4 (quiz): no answer`
  - `test_a_pool_file_works`: input with only `cards`
- [ ] **Step 2: Run them.** Expected: import error.
- [ ] **Step 3: Implement.** Marking copies `frontend/src/components/puzzle/grade.ts`; name that file in the docstring. Show a card by listing the fields a learner sees, never by removing the hidden ones, so a new field cannot leak.
- [ ] **Step 4: Run** `manage.py test apps.blog`, mypy, and `pre-commit run --all-files` twice. Expected: OK and clean.
- [ ] **Step 5: Commit** `feat(courses): show a lesson as a beginner meets it, and mark the answers`

### Task 5: Reference sheets for curriculum and scenarios

**Files:**
- Create: `docs/learning-research/README.md`, `curriculum.md`, `scenarios.md`

**Interfaces:**
- Produces: the sheet format every reviewer quotes. Each sheet has 8 to 15 rules:

```markdown
### CU-03 A chapter's skills can each be shown by doing something
**Do:** what the writer does.
**Fail it when:** what a reviewer can point at in the work.
**Why:** one or two sentences, with how strong the evidence is (strong, mixed, or practice advice).
**Source:** Author (year), title, link.
```

- Rule prefixes: `CU` curriculum, `SC` scenarios, `LW` lesson writing, `QP` questions and puzzles.

- [ ] **Step 1: Research and write `curriculum.md`:** backward design, prerequisite mapping, one idea per lesson (cognitive load), order of topics for a first language.
- [ ] **Step 2: Research and write `scenarios.md`:** anchored instruction, situated learning, interest and seductive details, keeping recurring characters consistent, lessons that stand alone.
- [ ] **Step 3: Write `README.md`:** what the sheets are for, the format, the prefixes, and that a rule without a source that was read does not go in.
- [ ] **Step 4: Check every source.** Open each link again and confirm it says what the rule claims. Correct or drop any rule that fails. Where evidence is contested or comes from another age group or field, the **Why** line says so.
- [ ] **Step 5: Commit** `docs: learning research sheets for curriculum and scenarios`

### Task 6: Reference sheets for lessons and questions

**Files:**
- Create: `docs/learning-research/lesson-writing.md`, `docs/learning-research/questions.md`

- [ ] **Step 1: Research and write `lesson-writing.md`:** cognitive load, worked examples and fading, PRIMM, subgoal labels, plain language, signs of filler text.
- [ ] **Step 2: Research and write `questions.md`:** retrieval practice, Parsons problems, wrong options built from real misconceptions, item-writing rules, feedback. Include two rules this app needs: the app does not shuffle quiz options, so the right answer's position must vary; and a typed blank must match exactly, so every reasonable spelling goes in `alternative_solutions`.
- [ ] **Step 3: Check every source** as in Task 5, Step 4. The two app rules cite the code (`QuizStep.tsx`, `grade.ts`).
- [ ] **Step 4: Commit** `docs: learning research sheets for lessons and questions`

### Task 7: The reviewer agents

**Files:**
- Create: `.claude/agents/curriculum-reviewer.md`, `scenario-reviewer.md`, `lesson-reviewer.md`, `question-reviewer.md`, `beginner-tester.md`

**Interfaces:**
- Consumes: the sheets (Tasks 5 and 6) and `beginner_view` (Task 4).
- Produces: the four reviewers have `tools: Read, Grep, Glob` and end with this message, which the calling skill saves as `work/chapters/<key>/reviews/<agent>-<round>.md` (outline reviews: `work/reviews/`):

```markdown
Verdict: pass | changes needed
| # | Where | Rule | What is wrong | Change to make |
Rules checked: every rule id on the sheet
```

- `beginner-tester` has `tools: Read`. It is given a folder of parts per file, reads them one at a time in order, and commits to each answer before opening the next. It ends with one JSON answers object per file, in Task 4's format, and for each scored card: how sure it was, and what in the lesson told it the answer or was missing.

- [ ] **Step 1: Make the planted-fault test.** In the scratchpad, copy `sample-html` and add a story bible with two invented characters, an outline and a chapter plan. Plant one fault per reviewer: a lesson that needs a skill taught two lessons later (curriculum); a character acting against their bio (scenario); a lesson that introduces three new ideas in one card (lesson); a quiz with two defensible answers (question); a puzzle that needs a tag no lesson mentions (beginner).
- [ ] **Step 2: Write the agents.** Each says what it judges, which sheet it reads, that a finding needs a rule id and a place, that it leaves out matters of taste, that a pass with no findings is a fine result, and that "Rules checked" is filled in either way. On rounds 2 and 3 it checks the earlier findings and the changed parts only.
- [ ] **Step 3: Run each on the planted copy.** Expected: each reviewer reports its planted fault with a fitting rule id, and the beginner misses the untaught puzzle.
- [ ] **Step 4: Run each on the same copy with the faults fixed.** Expected: the planted fault is not reported. If either run fails, change the prompt and repeat both.
- [ ] **Step 5: Commit** `feat: reviewer agents for course writing`, with both runs' results in the task report

### Task 8: The stage skills and `/build-course`

**Files:**
- Create: `SKILL.md` in `.claude/skills/build-course/`, `course-outline/`, `chapter-plan/`, `lesson-writer/`, `question-pool/`
- Modify: `CLAUDE.md` (one line under Commands, pointing to `/build-course`), `content/courses/README.md`

**Interfaces:**
- Consumes: everything above.
- Produces: `work/status.md`, which every skill reads first and updates last:

```markdown
# Status: <course title>
Outline: drafting | in review | waiting for the owner | approved <date>
## Chapters
| Chapter | Stage | Review rounds used |
Stage is one of: not started, planned, lessons written, pool written, reviewed, checked, imported, owner reviewed
## Parked
| Where | Rule | Why it is still open |
```

- [ ] **Step 1: `course-outline`.** Researches the language on the web into `work/research.md` (sources linked). Writes `work/outline.md` (chapters, their skills, a one-line list of lessons, and the course page's title, descriptions, code, difficulty, and whether it is free) and `work/story-bible.md` (world, a bio per character with personality, way of speaking, role and part of the site, and the site's state after each chapter). Uses the characters the owner named; proposes a cast if none were named. Has the curriculum and scenario reviewers check it, then **stops for the owner**. Writes `course.json` only after a yes in chat.
- [ ] **Step 2: `chapter-plan`.** Writes `work/chapters/<key>/plan.md`: per lesson the idea, the scenario, the small code change that saves the day, the goal, the skills; and what the chapter quiz covers. Same two reviewers.
- [ ] **Step 3: `lesson-writer`.** Reads the plan, the story bible, the `lesson-writing` and `questions` sheets and `content/courses/README.md`. Writes the lesson files and the chapter quiz, then runs `import_course --dry-run` until clean.
- [ ] **Step 4: `question-pool`.** Writes `pool/<key>.json` to the target size, then the dry run. No item repeats a lesson's question.
- [ ] **Step 5: `build-course`.** Reads `status.md`, says where the course stands and runs the next stage. For a chapter: plan, lessons, pool, then the lesson, question and scenario reviewers and the beginner, then `check-course.sh` and `check-course.sh --pool`, then `import_course` into the development database, then the report. One beginner goes through the chapter's lessons in order, then the pool; `beginner_view --mark` marks it. A wrong answer is a finding against the lesson, or against the item if its answer list is too narrow. A fresh beginner is used after changes. The report lists the drafts to open, the screenshots folder, parked findings, refused lessons and dropped pool items.
- [ ] **Step 6: Owner's edits, in `build-course`.** As the spec's "Owner's edits". If the importer refuses a lesson because it was edited in Wagtail, the report says that the change is in the files but not on the page, and asks which version to keep.
- [ ] **Step 7: Walk through resuming.** Give a fresh agent the skill and, in turn, a course folder at each of: outline waiting for the owner, outline approved, lessons written, imported. Expected: it names the right next step each time and never rewrites an approved outline.
- [ ] **Step 8: Small end-to-end run.** On a scratch course with an invented cast and one chapter of two lessons, run every stage but the development import. Expected: both checks pass, every review file exists, `status.md` ends at `checked`. Fix what it shows up.
- [ ] **Step 9: Commit** `feat: build-course skills`. Run `/code-review` once on the branch, fix what is real, run main's CI steps, then open the pull request.

### Task 9: The HTML outline (stops for the owner)

- [ ] **Step 1:** On `content/html-course`, run `/build-course HTML` with the cast Alto, Orb, Shard and Joe, course folder `content/courses/html/`.
- [ ] **Step 2:** Check the outline names no Floater and gives each of the four a bio.
- [ ] **Step 3:** Commit `docs(html-course): outline, story world and bios` and push. **Stop: the owner approves or changes the outline.** Nothing in Task 10 starts before a yes in chat.

### Task 10: HTML chapter 1 (ends with the owner)

- [ ] **Step 1:** Run `/build-course` through chapter 1.
- [ ] **Step 2:** Before the development import, run `manage.py showmigrations blog`. If `0024_courseimportrecord` is not applied, ask the owner to run `migrate`.
- [ ] **Step 3:** Confirm: both browser checks PASS, the lessons are drafts, the course page is private, nothing was published.
- [ ] **Step 4:** Commit, open the pull request, and send the owner the report and screenshots.
- [ ] **Step 5:** Apply the owner's notes as Task 8, Step 6 says, until they are happy. Then set the chapter to `owner reviewed`.
