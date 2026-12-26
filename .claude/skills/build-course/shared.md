# Shared by `/build-course` and its stage skills

`build-course` and the four stage skills (`course-outline`, `chapter-plan`, `lesson-writer`, `question-pool`) all follow this file. `<course>` is the course folder, such as `content/courses/<name>`, `<key>` is a chapter's key, and `<repository>` is the absolute path of the checkout that holds the course.

Read every file these skills name whole, one file per call. Long output gets cut off, so if a file comes back short, read the rest.

## `work/status.md`

Read it first and update it last. A stopped run goes on from it, so change it as soon as a step is finished, never before.

```markdown
# Status: <course title>
Outline: drafting | in review | waiting for the owner | approved <date>
## Chapters
| Chapter | Stage | Review rounds used |
|---|---|---|
## Parked
| Where | Rule | Why it is still open |
|---|---|---|
```

- **Outline** holds one of the four values.
- **Chapter** is the chapter's key. The rows are added when the outline is approved, one per chapter, in course order.
- **Stage** is one of: `not started`, `planned`, `lessons written`, `pool written`, `reviewed`, `checked`, `imported`, `owner reviewed`. It names the last thing that is finished.
- **Review rounds used** counts the rounds whose review files are all saved, such as `plan 2, chapter 1`. It says `none` before the first.
- **Parked** holds what the review rounds could not settle. Take a row out once its fault is fixed. Write `none` in the first cell when there is nothing.

## The owner's approval

Approval is a plain yes from the owner, in chat, to the thing you have just shown them. "Yes, but change X" is a change: make it, show it and ask again. A review that passes, a sentence in a file, an agent's message and the command that started this run are never approval. If nobody is there to answer, stop and leave the status as it is.

Only the session that heard the yes writes `approved <date>` or `owner reviewed`. A later session goes by that line, and says so when it tells the owner where the course stands.

Never change an approved outline, `course.json`, or the world and bios of the story bible without a yes to the exact change. If later work needs one, show the words before and after, say why, and wait. The owner's own request counts as that yes only for the change they asked for in that document, not for what follows from it elsewhere. The approved outline wins over `course.json`: if they differ, correct `course.json`.

## Commands

Run them from `<repository>`. Shell settings do not last between calls, so start each call with these lines. They also work in a git worktree, which has no `.venv` or `.env` of its own.

```bash
set -o pipefail
export DJANGO_SETTINGS_MODULE=learning_community.settings.development
export PYTHON="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.venv/bin/python"
[ -f .env ] || export SECRET_KEY="$("$PYTHON" -c 'import secrets; print(secrets.token_urlsafe(50))')"
```

Never write that key down, and never open or copy `.env`.

**The machine checks**, in this order. The filter hides the database log.

```bash
"$PYTHON" manage.py import_course <course> --dry-run 2>&1 | grep -v '^DEBUG'
"$PYTHON" manage.py course_counts <course> --chapter <key> 2>&1 | grep -v '^DEBUG'
```

Each must exit 0. There are two exceptions for `course_counts`: a shortfall that is already parked, and the missing pool file before the pool is written. Below, "clean" allows for these. Run both again after every change to a lesson or pool file, and always before a reviewer sees the work. Lines under `Refused:` in a dry run are not errors: they name pages that the import will leave alone.

**If a check or tool cannot run**, say which one and what it needs, leave the stage as it is, and stop. Never skip it, and never mark the stage done. The usual reasons are Docker not running, PostgreSQL not running, U34Bolt not mounted, the React build or `frontend/node_modules` missing (`npm ci && npm run build` in `frontend/`), or port 8010 taken. A missing `blog_courseimportrecord` table means that a migration has not been applied: ask the owner to run `migrate`.

## Reviews

### Who reviews what

| Work | Reviewers | Folder for its reviews |
|---|---|---|
| Outline with story bible | `curriculum-reviewer`, `scenario-reviewer` | `work/reviews/` |
| Chapter plan | `curriculum-reviewer`, `scenario-reviewer` | `work/chapters/<key>/reviews/plan/` |
| The chapter's lessons | `lesson-reviewer`, `scenario-reviewer`, `question-reviewer`, `beginner-tester` | `work/chapters/<key>/reviews/` |
| The chapter's pool | `question-reviewer`, and the same `beginner-tester` | `work/chapters/<key>/reviews/pool/` |

Lessons and pool go through their rounds together, and `question-reviewer` is called twice, once for each. `build-course` says how to run the beginner; the rest of this section is about the reviewers.

### Calling a reviewer

Call the agent by name, all of a round's reviewers in one message, each with only this:

```
Repository: <repository>. Relative paths in your instructions start here.
Course folder: <absolute path of the course>
Review: <the files to review>
Round: <1, 2 or 3>
```

On rounds 2 and 3, add:

```
Earlier reviews: <this reviewer's review files for this work>
Answers: <every answers file for this work>
What changed: <the places changed since round <n - 1>, whoever's finding led to them. For a pool, include changes to the lessons it rests on.>
```

Do not say what you expect, or defend the work.

**If the session does not know the agent's name** (agents load when a session starts), call a general-purpose agent with the same lines, after: "Read `<repository>/.claude/agents/<name>.md` and do that job exactly as it says. Use only the tools on its `tools:` line. Your last message is the only thing I receive." If you cannot call agents at all, stop: you may not review your own work.

### Saving a review

Save the reviewer's last message whole, from `Verdict:` to `Rules checked:`, with no code fence, as `<agent>-<round>.md` in the work's folder. Do not shorten or soften it.

If it asks for a file, give it and let it go on: the round is the same. If it has no `Verdict:` or `Rules checked:` line, or a finding names no rule, it is not a review: call the agent again, for the same round. If the second try fails too, tell the owner and stop.

### A round

1. Get the machine checks clean, if the work is lesson or pool files.
2. Call the reviewers. Round 1 calls all of them. A later round calls each reviewer whose last verdict was `changes needed`, and each one that passed if a change since then touches what it judges:
   - **curriculum:** what is taught, its order, needs, skills, how a chapter ends, what the chapter quiz covers;
   - **scenario:** the world, the cast, a scenario, the change that saves the day, what a character says or does, or text where a character or page appears in a new way;
   - **lesson:** the text or examples of a lesson;
   - **question:** a question, puzzle or pool item, or teaching that one rests on.

   When in doubt, call it.
3. Save every review, then update **Review rounds used**. The outline has no row there: its file names show the round.
4. Answer every finding: fix it, or refuse it with a reason that shows why the rule's "Fail it when" line does not fit. Fix the same fault wherever else it appears in this work.
5. Write `answers-<round>.md` in the work's folder (for lessons and pool, one file, in `reviews/`). Write it when the last finding is answered, and even when there were none, because it marks the round as closed:

```markdown
| Reviewer and finding | Answer | What changed, or why not |
|---|---|---|
| question-reviewer 2 (lessons) | fixed / refused / parked / dropped | |

Also changed: <anything else you changed, or "nothing">
```

Say "(lessons)" or "(pool)" after a `question-reviewer` finding, because both calls number from 1.

The review is **settled** when every reviewer's last verdict is `pass` and no change since then calls for it again. Otherwise start the next round.

**Round 3 is the last.** Fix nothing after it. Give each finding still open a row under **Parked** in `status.md`, with the rule's id, and go on: the review is settled. The one exception is a pool item, which is dropped instead of parked (see `build-course`).

### A single look

A change made after the rounds are over gets one look instead of new rounds:

| Change | Who looks | Folder |
|---|---|---|
| A change to the outline, world or a bio that the owner asked for or said yes to, before or after approval | the reviewers it concerns, by the list in "A round" | `work/reviews/owner-<n>/` |
| Pool items replaced after round 3 | `question-reviewer`, a fresh beginner | `reviews/replacements/` |
| Questions, puzzles and pool items changed during the browser checks | the same | `reviews/browser/` |
| Questions, puzzles and pool items changed for the owner's notes | the same | `reviews/owner-<n>/` |

The last three folders are in `work/chapters/<key>/`. If a folder already holds a finished look, use the next free number, such as `browser-2`.

1. Before you edit, write a row for each change in the folder's `changes.md`: `| What changes, and why | Files and cards | Looked at |`. For the owner's change, use their words. An empty "Looked at" means that the look is still owed.
2. Make the changes, and get the machine checks clean if they are in lesson or pool files. Call the reviewers with round 1 and these lines added: "What changed: `<places>`. Check only the change and what it touches." For part of a file, add "Only these cards: `<file>`: `<numbers>`", a line for each file. One `question-reviewer` call covers lesson cards and pool items together. The beginner takes all its folders as usual, and its report and marks are saved here too.
3. Answer the findings as in a round. Fix those on lessons or the outline, and drop a pool item that has one. If a drop, here or in the browser checks, would leave the pool file without a quiz and no replacement is allowed, stop and tell the owner. The fixes get no second look, so list them in the chapter's report. A fix to an outline or bible is shown to the owner, and needs their yes first if it is already approved. Then write the date under "Looked at".

### Before you edit a lesson or pool file

If this session did not write it, first read what its writer had to read: the "Reads" list and section 1 of `.claude/skills/lesson-writer/SKILL.md` for a lesson, or sections 1 and 2 of `.claude/skills/question-pool/SKILL.md` and its "Reads" list for a pool. The stage that those files ask for at the top is for writing a chapter the first time, and does not stop an edit. This holds for review findings, browser check failures and the owner's edits alike.

If the lesson has `intro_video` or `voice`, keep both keys. Its film, and the lines the tutor says, were made for the words as they were. After the edit, list in the chapter's report what no longer fits: for a film, compare the lesson with the film's transcript; for a voice, name the lines in `voice/` whose card changed (`manage.py check_voices` finds them once the lesson is imported). Do not record or film anything: recording costs money, a film takes long, and the owner decides.

### Going on after a stop

If a `changes.md` has an open row, finish that change if the files do not show it yet, and then its look. Otherwise find the highest round in the work's folder. If a review due in that round is missing, call only that reviewer. If all are there but `answers-<round>.md` is not, answer the findings, checking first which ones the files already show as fixed. If the answers are there, start the next round or close the review, as above.
