---
name: build-course
description: Guides a beginner programming course from its language to checked Wagtail drafts, one stage at a time, and takes the owner's edits afterwards. Use for /build-course, to start a course, to go on with one in content/courses/, or when the owner comments on lessons that this pipeline wrote. Not for a single exercise (create-exercise) or a course edited by hand in Wagtail.
argument-hint: "<language or course folder>"
---

# Build a course

You find out where a course stands, run the next stage, and stop at two places for the owner: to approve the outline, and to look at each finished chapter. The files carry the work, so a run can stop anywhere and go on in a new session.

Read `.claude/skills/build-course/shared.md` now. It holds the status file, what counts as approval, the commands and how reviews work.

You never publish, never edit a Wagtail page and never work on production. The import into the development database is your only database write. Commit or push only if the owner or the project's own rules say so.

## 1. Find the course

- **A folder:** use it. A path that does not exist yet, or an empty folder, starts a new course there.
- **A language:** find the courses for it among `content/courses/*/work/status.md`. A folder named after the language is one; for the others, the start of `work/outline.md` says which language they teach, because a course's title may not. If one fits, go on with it. If several do, ask which. If none does, start a new one in `content/courses/<language>/`, written in lower-case letters, numbers and hyphens; if that folder exists without a `work/status.md`, ask before using it.
- **Nothing:** list the courses that have a status file and where each stands, and ask.

Character names in the request are the new course's cast: pass them to `course-outline`. Ask the owner nothing else before starting.

## 2. Say where it stands, then run the next stage

Tell the owner in a sentence or two what `status.md` says and what you will do next. Then follow the first row that fits. For chapters, take the first one in the table that is not `owner reviewed`.

| `status.md` | Next |
|---|---|
| no file | `course-outline`, from the start |
| Outline: `drafting` or `in review` | `course-outline`, going on from the files that are there |
| Outline: `waiting for the owner` | `course-outline`, section 5: show it, ask for approval, **stop**. After a yes, section 6 |
| Outline: `approved`, but no `course.json` or no chapter rows | `course-outline`, section 6 |
| `not started` | `chapter-plan` |
| `planned` | `lesson-writer` |
| `lessons written` | `question-pool` |
| `pool written` | the chapter review, section 3 |
| `reviewed` | the browser checks, section 4 |
| `checked` | the import, section 5 |
| `imported` | give the report again if this session has not, take the owner's notes (section 6), **stop** |
| every chapter `owner reviewed` | say that the course is finished, **stop** |

At `reviewed` or later, first finish any note in `owner-notes.md` that has no "What was done" (section 6).

To run a stage, read `.claude/skills/<stage>/SKILL.md` and follow it here, in this session. When it is done, come back to this table. One run takes one chapter as far as `imported`, and then stops for the owner. If the request says to stop earlier, stop there.

## 3. The chapter review

Run the rounds as `shared.md` says, with the lessons and the pool together. Each round also has one beginner.

**The beginner.** Call a fresh `beginner-tester` in round 1, and in a later round if a lesson or pool file has changed since the last one. Never reuse one.

1. Make a new folder for this round in your scratch space, outside the course folder. For each lesson from the course's first to this chapter's last, in order, then for this chapter's pool, run `"$PYTHON" manage.py beginner_view <file> --out <scratch folder>/<name>`, where the name is the lesson's file name without `.json`, or `pool-<key>`. Note how many parts each prints.
2. Call the agent with those folders in that order, the number of parts in each, which one is the pool, and the outline's own words on what the learner already knows. Give it no path in the course folder and no other hint. If the session does not know the agent's name, call a general-purpose agent with the same facts, after: "Read `.claude/agents/beginner-tester.md` and do that job exactly as it says. Use only the Read tool, and open nothing but that file and the parts in the folders below, one part at a time. Your last message is the only thing I receive."
3. When it has finished, save its report whole as `reviews/beginner-tester-<round>.md`.
4. Only then mark it. Save each JSON object from the report to a file in the scratch space and run `"$PYTHON" manage.py beginner_view <file> --mark <answers file>`, for this chapter's lessons and pool. Exit 1 means that some answers are wrong. Save what it prints as `reviews/beginner-marks-<round>.md`, and never show it to a beginner that is still answering.

These are the beginner's findings: each wrong answer, each "not taught" row even when the answer was right, and each doubt about what a question wanted. Leave out earlier chapters. A finding is against the lesson that should have taught it, or against the item if its list of right answers is too narrow or its wording misled. Fix it. If you refuse one on a lesson, park it with your reason and `beginner-tester` as its rule, because no reviewer will judge that reason.

The beginner gives no verdict. Its part is settled when each of its findings is answered and no lesson or pool file has changed since it read them. Taking a pool item out does not count as such a change, for the beginner or for a reviewer. If a run stopped after the report was saved and before it was marked, mark it. If it stopped earlier, start again with new parts and a fresh beginner.

**Pool items are dropped, not parked.** Nobody signs the pool off, so an item that still has a finding after round 3, or that you cannot fix, comes out of `pool/<key>.json`. Record it in `report.md` (section 5). Then run the machine checks again. If a skill is now short of items, or the file has no quiz, write replacements as sections 1 and 2 of `.claude/skills/question-pool/SKILL.md` say:

- after round 1 or 2, the replacement goes into the next round as a change;
- after round 3, do this once, and give the pool a single extra round: `question-reviewer`, round 1, on the replacements, with its files in `reviews/replacements/`, and a fresh beginner. Drop any replacement with a finding. Park a count that is still short, with `course_counts` as its rule. If the file would be left without a quiz, stop and tell the owner.

When the review is settled and the machine checks are clean, or short only by a parked count, set the stage to `reviewed`.

## 4. The browser checks

Run these outside the sandbox, because they start Chrome, and one at a time: they share a database. Each takes minutes, so give it the longest timeout or run it in the background and wait for it to end.

Put the opening lines from `shared.md` in the same call.

```bash
scripts/check-course.sh <course>
scripts/check-course.sh --pool <course>
```

Each must exit 0 on the files as they are now. The last lines name the output folder; its `report.md` says what failed.

- If a script refuses to start, that is a check that cannot run (`shared.md`).
- If a lesson fails, fix it, run the machine checks, and run the check again. If it fails a third time, stop and tell the owner.
- If a pool item fails twice, drop it as in section 3.
- List each change you make here under "Changed after the review" in the report.

When both have passed, put the two output folders in the report and set the stage to `checked`.

## 5. The import and the report

1. Run the dry run and read its `Database:` line, which must say `learning_studio`. Then run `"$PYTHON" manage.py shell -c 'from django.db import connection; print("host:", connection.settings_dict["HOST"])' 2>&1 | grep '^host:'`, which must show no host, `localhost` or `127.0.0.1`. If either is anything else, stop and ask.
2. Run the same command without `--dry-run`. It makes drafts in a course only editors can see. Read every line it prints.
3. Finish `work/chapters/<key>/report.md`, set the stage to `imported`, give the owner the report in chat, and stop.

You may have started the report earlier, for dropped items or output folders. It has these headings, with "none" under any that is empty:

- **Drafts to open:** each lesson's title, and where: the course in Wagtail at `/admin/pages/`, with the development server running.
- **Screenshots:** the output folders of both checks.
- **Parked findings:** this chapter's rows from `status.md`, in plain words.
- **Refused lessons:** each page the importer left alone, with its reason. If its file has changed, say that the change is in the files but not on the page. A lesson that is already published is always refused. If the reason is that the page was edited in Wagtail, ask which version to keep (section 6).
- **Dropped pool items:** the question, and why.
- **Changed after the review:** what no reviewer has seen.
- **What I need from you:** open the drafts, tell me what to change in any words, or say yes if the chapter is done.

## 6. The owner's edits

The owner says in chat what to change, in any wording. For each batch of notes:

1. Before changing anything, add a row for each note to `work/chapters/<key>/owner-notes.md`, in the owner's words: `| # | Date | Note | What was done | Also changed |`. Leave the last two empty. Set the stage back to `reviewed`, because the checks have to run again. Ask about a note only if you cannot tell what it wants.
2. Make the change in the course files, never on the Wagtail page, after reading what "Before you edit a lesson or pool file" in `shared.md` names. Where a note changes the plan, outline, story bible or `course.json`, change those too, so that they agree.
3. Look for the same fault in the chapter's other lessons and its pool, and fix it there.
4. If the note is really a rule, such as "shorter intros", add it to "Rules for every lesson" in the story bible, for later chapters.
5. Run the machine checks. If a question, puzzle or pool item is new or changed, or teaching that one rests on has gone, have it looked at once: a fresh beginner as in section 3, and `question-reviewer`, round 1, on the changed items. The files go in `reviews/owner-<first note's number>/`. Fix what they find, or drop the pool item, and list the fixes under "Changed after the review".
6. Fill in the last two columns. Then go through sections 4 and 5 again. The new report says what was done for each note.

**A lesson the importer refused because it was edited in Wagtail:** say that your change is in the files but not on the page, and ask which version to keep.

- **The page's:** ask the owner to paste its wording, and put that in the lesson file, so that the checks and later chapters match what learners will see. The importer goes on refusing that lesson, which is fine.
- **The files':** the owner deletes that draft in Wagtail, which loses their edits there. Then run the import again, and it makes a new draft.

When the owner says yes to the chapter, set it to `owner reviewed`, say which chapter comes next, and stop. The next `/build-course` starts it.
