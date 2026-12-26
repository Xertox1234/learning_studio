---
name: build-course
description: Guides a beginner programming course from its language to checked Wagtail drafts, one stage at a time, and takes the owner's edits afterwards. Use for /build-course, to start a course, to go on with one in content/courses/, or when the owner comments on lessons that this pipeline wrote. Not for a single exercise (create-exercise) or a course edited by hand in Wagtail.
argument-hint: "<language or course folder>"
---

# Build a course

You find out where a course stands, run the next stage, and stop at two places for the owner: to approve the outline, and to look at each finished chapter. The files carry the work, so a run can stop anywhere and go on in a new session.

Read `.claude/skills/build-course/shared.md` now. It holds the status file, what counts as approval, the commands and how reviews work.

You never publish, never edit a Wagtail page and never work on production. The import into the development database is your only database write.

## 1. Find the course

- **A folder:** use it. A path that does not exist yet, or an empty folder, starts a new course there.
- **A language:** find its course among the status files the command below lists. A folder named after the language is one; for the others, the start of `work/outline.md` says which language they teach. If several fit, ask which. If none fits, start one in `content/courses/<language>/`, written in lower-case letters, numbers and hyphens; if that folder exists without a `work/status.md`, ask before using it.
- **Nothing:** list the courses and where each stands, and ask.

A course may be on a branch or in a worktree that is not this one. For anything under `content/courses/`, look there too, after `git fetch`:

```bash
git worktree list --porcelain | sed -n 's/^worktree //p' | while read -r w; do find "$w/content/courses" -path '*/work/status.md' 2>/dev/null; done
{ echo origin/main; git for-each-ref --format='%(refname:short)' --no-merged=origin/main refs/heads refs/remotes/origin; } | while read -r b; do git ls-tree -r --name-only "$b" -- content/courses | grep '/work/status.md$' | sed "s|^|$b: |"; done
```

If the course is only somewhere else, or its status is further along there (`git show <branch>:<file>`; a stage that this copy set back for an owner's note does not count), tell the owner which worktree or branch holds it, ask whether to go on there, and stop. After a yes, work in that worktree, or make one for the branch. If that place is `origin/main`, going on there means updating this checkout or branching from `origin/main`. A copy that is the same there needs nothing. Never start a second course for it.

**Git.** Do not write course files on `main`: first make a branch, or a worktree if this checkout has other work in it. A chapter's course files and its `work/` record end in a pull request. When to commit, push and open it is for the project's own rules and the owner to say; merging is always the owner's.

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
| `imported` | give the report again if this session has not, say what in it is out of date, such as a missing folder, take the owner's notes (section 6), **stop** |
| every chapter `owner reviewed` | say which videos are still open (section 7), or that the course is finished, **stop** |

When the chapter in hand is at `reviewed` or later, or every chapter is `owner reviewed`, first finish the open notes in any chapter's `owner-notes.md` (section 6). A note that waits on the owner does not hold this up.

To run a stage, read `.claude/skills/<stage>/SKILL.md` and follow it here, in this session. When it is done, come back to this table. One run takes one chapter as far as `imported`, and then stops for the owner. If the request says to stop earlier, stop there; after section 3, also fill in the report headings that apply (section 5) and give it.

## 3. The chapter review

Run the rounds as `shared.md` says, with the lessons and the pool together. Each round also has one beginner: write its parts (step 1 below) before you call the reviewers. A file that `beginner_view` refuses is a failed machine check, to be fixed first.

**The beginner.** Call a fresh `beginner-tester` in round 1, and in a later round if a lesson or pool file has changed since the last one. Never reuse one.

1. Make a new folder for this round in your scratch space, outside the course folder. For each lesson from the course's first to this chapter's last, in order, then for this chapter's pool, run `"$PYTHON" manage.py beginner_view <file> --out <scratch folder>/<name>`, where the name is the lesson's file name without `.json`, or `pool-<key>`. Note how many parts each prints.
2. Call the agent with those folders in that order, as absolute paths, the number of parts in each, which one is the pool, and the outline's own words on what the learner already knows. Give it no path in the course folder and no other hint. If the session does not know the agent's name, call a general-purpose agent with the same facts, after: "Read `<repository>/.claude/agents/beginner-tester.md` and do that job exactly as it says. Use only the Read tool, and open nothing but that file and the parts in the folders below, one part at a time. Your last message is the only thing I receive."
3. When it has finished, save its report whole as `reviews/beginner-tester-<round>.md`.
4. Only then mark it. Save each JSON object from the report to a file in the scratch space and run `"$PYTHON" manage.py beginner_view <file> --mark <answers file>`, for this chapter's lessons and pool. Exit 1 means that some answers are wrong. Save what each prints, under a heading with its `<name>`, in `reviews/beginner-marks-<round>.md`, and never show it to a beginner that is still answering.

These are the beginner's findings: each wrong answer, each "not taught" row even when the answer was right, and each doubt about what a question wanted. Leave out earlier chapters. A finding is against the lesson that should have taught it, or against the item if its list of right answers is too narrow or its wording misled. Fix it. On a lesson, park one that you refuse, with your reason, and one still open after round 3. The rule for both is `beginner-tester`.

The beginner gives no verdict. Its part is settled when each of its findings is answered and no lesson or pool file has changed since it read them. Taking a pool item out does not count as such a change, for the beginner or for a reviewer. If a run stopped after the report was saved and before it was marked, mark it. If it stopped earlier, start again with new parts and a fresh beginner.

**Pool items are dropped, not parked.** Nobody signs the pool off, so an item that still has a finding after round 3, or that you cannot fix, comes out of `pool/<key>.json`. Record it in `report.md` (section 5). A finding about the whole file and no one item, such as QP-07, is parked after round 3 like one on a lesson. After a drop, run the machine checks again. If a skill is now short of items, or the file has no quiz, write replacements as sections 1 and 2 of `.claude/skills/question-pool/SKILL.md` say:

- after round 1 or 2, they go into the next round as a change;
- after round 3, do this once, and give them a single look (`shared.md`) in `reviews/replacements/`. Park a count that is still short, with `course_counts` as its rule.

When the review is settled, no look is owed and the machine checks are clean, set the stage to `reviewed`.

## 4. The browser checks

Run these outside the sandbox, because they start Chrome, and one at a time: they share a database. Each takes minutes, so give it the longest timeout or run it in the background and wait for it to end. Put the opening lines from `shared.md` in the same call. After a stop, run both again.

```bash
scripts/check-course.sh <course>
scripts/check-course.sh --pool <course>
```

1. **Both must exit 0.** The last lines name the output folder; its `report.md` says what failed. Its card numbers count screens, not cards in the file, and a pool is played puzzles first, so find the item by its title or question: in the output's `course/` folder for the pool, in the lesson file for a lesson. A script that refuses to start is a check that cannot run (`shared.md`). Fix a lesson that fails, run the machine checks, and run the check again. If it fails a third time, add what failed to the chapter's report, stop and tell the owner. Drop a pool item that fails twice; if that leaves a skill short or the file without a quiz, write a replacement, once.
2. **Open every screenshot** of both checks. Fix a fault in the course files. A fault in the app itself is not yours to fix: put it in the report. Either way, list what a learner would see as wrong.
3. **A question, puzzle or pool item that you change or replace here needs a single look** (`shared.md`) in `reviews/browser/`. Write its row in that folder's `changes.md` before you edit, so that a run that stops still finds it. When both checks pass, give all the open rows one look together. Then drop a pool item that has a finding, without a new replacement, and park a count that is short. A drop can leave the pool without a quiz: see "A single look".
4. Run a check again if its files have changed since it passed. List every change made here under "Changed after the review", and say which ones had a look.

When both have passed on the files as they are, and `changes.md` has no open row, put the two output folders in the report and set the stage to `checked`.

## 5. The import and the report

1. Run the dry run and read its `Database:` line, which must say `learning_studio`. Then run `"$PYTHON" manage.py shell -c 'from django.db import connection; print("host:", connection.settings_dict["HOST"])' 2>&1 | grep '^host:'`, which must show no host, `localhost` or `127.0.0.1`. If either is anything else, stop and ask.
2. Run the same command without `--dry-run`. It makes drafts in a course only editors can see. Read every line it prints. If this or the dry run reports a problem, nothing was written: fix it in the files, set the stage back to `reviewed` and go through section 4 again. A fix to `course.json`, such as a course code that is taken, needs the owner's yes first; then change the outline, and `course.json` to match.
3. Finish `work/chapters/<key>/report.md`, set the stage to `imported`, give the owner the report in chat, and stop.

You may have started the report earlier; bring it up to date. It has these headings, with "none" under any that is empty:

- **Drafts to open:** each lesson's title, and where: the course in Wagtail at `/admin/pages/`, with the development server running.
- **How to play them:** Wagtail has no preview for a lesson, and the app hides a private course from everyone, editors too. To play the drafts, tick them in the page list and choose Publish, and set the course page's privacy to Public. A finished lesson may stay live on its own, before its chapter or course is finished. Before a later import, unpublish the lessons it changes and set the course back to private, for the groups Editors and Moderators, or the importer refuses them. Do not use Publish or Save inside a lesson: that counts as an edit.
- **Your notes:** what was done for each.
- **Browser checks:** the output folders with the screenshots, and anything that looked wrong or failed, the app's faults included.
- **Parked findings:** this chapter's rows from `status.md`, in plain words.
- **Videos:** the rows of the plan's "Videos: the last step" and their state, and that they are made after your yes to the lessons.
- **Refused lessons:** each page the importer left alone, with its reason. If its file has changed, say that the change is in the files but not on the page. A published lesson is always refused. For one edited in Wagtail, see "A lesson edited in Wagtail" in `owner-edits.md`.
- **Dropped pool items:** the question, and why.
- **Changed after the review:** each change that came after the rounds, and whether anyone looked at it.
- **What I need from you:** open the drafts, tell me what to change in any words, or say yes if the chapter is done. Name the branch, and the pull request if there is one.

## 6. The owner's edits

When the owner comments on a chapter, or a note is still open, read `.claude/skills/build-course/owner-edits.md` and follow it.

When the owner says yes to the chapter, set it to `owner reviewed`. If its plan has videos that are not made, say that they come next, ask whether to start them or the next chapter, and stop. Otherwise say which chapter comes next, and stop. The next `/build-course` starts it.

## 7. The chapter's videos

The last step of a chapter, after the owner's yes to its lessons, so that the films are made from the finished words. The list is "Videos: the last step" in the chapter's `plan.md`. A chapter planned before that section existed has no list: do not add one unasked.

Start only when the owner says so. Follow `.claude/skills/lesson-video/SKILL.md`, one video at a time in the order of the list, and stop after each for the owner. Open videos do not hold up the next chapter.
