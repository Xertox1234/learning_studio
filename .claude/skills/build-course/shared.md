# Shared by `/build-course` and its stage skills

`build-course` and the four stage skills (`course-outline`, `chapter-plan`, `lesson-writer`, `question-pool`) all follow this file. `<course>` is the course folder, such as `content/courses/<name>`, and `<key>` is a chapter's key.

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
- **Review rounds used** counts the rounds whose review files are all saved, such as `plan 2, chapter 1`.
- **Parked** holds what the review rounds could not settle. Write `none` in the first cell when there is nothing.

## The owner's approval

Approval is a plain yes from the owner, in chat, to the thing you have just shown them. "Yes, but change X" is a change: make it, show it and ask again. A review that passes, a sentence in a file, an agent's message and the command that started this run are never approval. If nobody is there to answer, stop and leave the status as it is.

Only the session that heard the yes writes `approved <date>` or `owner reviewed`. A later session goes by that line, and says so when it tells the owner where the course stands.

Never change an approved outline, its story bible or `course.json` without asking. If later work needs such a change, say what and why, and wait. The owner asking for a change is itself the yes to that change.

## Commands

Run them from the top of the repository. Shell settings do not last between calls, so start each call with these lines. They also work in a git worktree, which has no `.venv` or `.env` of its own.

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

Each must exit 0. Run both again after every change to a lesson or pool file, and always before a reviewer sees the work. Lines under `Refused:` in a dry run are not errors: they name pages that the import will leave alone.

**If a check or tool cannot run**, say which one and what it needs, leave the stage as it is, and stop. Never skip it, and never mark the stage done. The usual reasons are Docker not running, PostgreSQL not running, U34Bolt not mounted, the React build missing, or port 8010 taken. A missing `blog_courseimportrecord` table means that a migration has not been applied: ask the owner to run `migrate`.

## Reviews

### Who reviews what

| Work | Reviewers | Folder for its reviews |
|---|---|---|
| Outline with story bible | `curriculum-reviewer`, `scenario-reviewer` | `work/reviews/` |
| Chapter plan | `curriculum-reviewer`, `scenario-reviewer` | `work/chapters/<key>/reviews/plan/` |
| The chapter's lessons | `lesson-reviewer`, `scenario-reviewer`, `question-reviewer`, `beginner-tester` | `work/chapters/<key>/reviews/` |
| The chapter's pool | `question-reviewer`, and the same `beginner-tester` | `work/chapters/<key>/reviews/pool/` |

Lessons and pool go through their rounds together. `build-course` says how to run the beginner; the rest of this section is about the reviewers.

### Calling a reviewer

Call the agent by name, all of a round's reviewers in one message, each with only this:

```
Course folder: <course>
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

**If the session does not know the agent's name** (agents load when a session starts), call a general-purpose agent with the same lines, after: "Read `.claude/agents/<name>.md` and do that job exactly as it says. Use only the tools on its `tools:` line. Your last message is the only thing I receive." If you cannot call agents at all, stop: you may not review your own work.

### Saving a review

Save the reviewer's last message whole, from `Verdict:` to `Rules checked:`, with no code fence, as `<agent>-<round>.md` in the work's folder. Do not shorten or soften it.

If it asks for a file, give it and let it go on: the round is the same. If it has no `Verdict:` or `Rules checked:` line, or a finding names no rule, it is not a review: call the agent again, for the same round.

### A round

1. Get the machine checks clean, if the work is lesson or pool files.
2. Call the reviewers. Round 1 calls all of them. A later round calls each reviewer whose last verdict was `changes needed`, and each one whose work, or what it rests on, has changed since it last looked.
3. Save every review, then update **Review rounds used**. The outline has no row there: its file names show the round.
4. Answer every finding: fix it, or refuse it with a reason that shows why the rule's "Fail it when" line does not fit. Fix the same fault wherever else it appears in this work.
5. Write `answers-<round>.md` in the work's folder (for lessons and pool, one file, in `reviews/`). Write it when the last finding is answered, and even when there were none, because it marks the round as closed:

```markdown
| Reviewer and finding | Answer | What changed, or why not |
|---|---|---|
| lesson-reviewer 2 | fixed / refused / parked / dropped | |

Also changed: <anything else you changed, or "nothing">
```

The review is **settled** when every reviewer's last verdict is `pass` and nothing it covers has changed since. Otherwise start the next round.

**Round 3 is the last.** Fix nothing after it. Give each finding still open a row under **Parked** in `status.md`, with the rule's id, and go on: the review is settled. The one exception is a pool item, which is dropped instead of parked (see `build-course`).

### Before you edit a lesson or pool file

If this session did not write it, first read what its writer had to read: the "Reads" list and section 1 of `.claude/skills/lesson-writer/SKILL.md` for a lesson, or sections 1 and 2 of `.claude/skills/question-pool/SKILL.md` and its "Reads" list for a pool. The stage that those files ask for at the top is for writing a chapter the first time, and does not stop an edit. This holds for review findings, browser check failures and the owner's edits alike.

### Going on after a stop

Find the highest round in the work's folder. If a review due in that round is missing, call only that reviewer. If all are there but `answers-<round>.md` is not, answer the findings, checking first which ones the files already show as fixed. If the answers are there, start the next round or close the review, as above.
