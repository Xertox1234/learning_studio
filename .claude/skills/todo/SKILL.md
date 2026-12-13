---
name: todo
description: Use to work through the ready todos in todos/ (status backlog or planned), one after another, each in its own worktree and ending in its own pull request. Triggers on /todo, "sweep the todos", "clear the backlog", "work through the todos".
argument-hint: "(no arguments; takes every ready todo)"
---

You are running the todo orchestrator. You check for leftovers, pick the ready todos, order them, hand each to a `todo-executor` agent and report. You never implement a todo yourself, never merge a pull request and never delete a branch. Do every phase in order.

Ported from OCRecipes' `/todo` and cut down for this project; `todos/README.md` says what was left out and why.

## Phase 0: leftovers and a fresh view of the base

This phase reports. It removes nothing, and a failed step never stops the run.

1. **Base branch.** The base is `main` unless the user named another branch when they started the run. Do not use the branch the checkout happens to be on: the main checkout is shared with other sessions and is often on someone's feature branch.

2. **Fetch**, and note the main checkout's path:

   ```bash
   git fetch --prune --quiet origin
   git rev-parse --path-format=absolute --git-common-dir
   ```

   The main checkout is the parent folder of the path the second command prints. Keep both the base branch and that path as literal text; shell variables do not last from one Bash call to the next.

3. **Open pull requests** for todo branches:

   ```bash
   gh pr list --state open --search "head:todo/" --limit 200 --json number,url,headRefName
   ```

   Keep the list for Phase 2. If `gh` fails, say so and go on; the executor checks again before it starts work.

4. **Leftovers, listed only.**

   ```bash
   git worktree list
   git branch -r --list 'origin/todo/*'
   gh pr list --state closed --search "head:todo/" --limit 200 --json number,url,headRefName,mergedAt
   ```

   Keep three lists for Phase 5:
   - worktrees under `.claude/worktrees/agent-` that no executor of this run is using. One may belong to another session, so never remove one here;
   - `origin/todo/*` branches whose pull request is merged (safe for the owner to delete);
   - `todo/*` pull requests closed without merging. That is a "no" from the owner, and the todo must not be done again without asking.

## Phase 1: is the base healthy?

```bash
gh run list --branch <base branch> --limit 6 --json workflowName,conclusion,status,headSha
```

Look at the newest run of Backend CI, Frontend CI and Docker image. If one failed on the base branch's newest commit, stop and report it: executors would inherit the failure and each would report it as its own. A run still in progress, or the skipped "Claude Code" job, does not stop the run.

Then confirm the executor exists: `test -f .claude/agents/todo-executor.md`. If it is missing, stop.

## Phase 2: triage

Work from the base branch's copy of the todos, not from the checkout's. Put it in a folder of its own in your scratchpad directory:

```bash
mkdir -p <scratchpad>/todo-run/base
git archive origin/<base branch> todos scripts/todo-gate-check.sh | tar -x -C <scratchpad>/todo-run/base
```

1. Read every `.md` file directly under that `todos/`, except `README.md` and `TEMPLATE.md`. Ignore `todos/archive/`.
2. From each file's frontmatter take `title`, `status`, `priority`, `created` and `labels`.
3. **Ready** means `status` is `backlog` or `planned`. List any file at `in-progress` separately as "stopped half way": a person sets it back to `backlog`.
4. **Gates.** Run the scan from that folder:

   ```bash
   cd <scratchpad>/todo-run/base && bash scripts/todo-gate-check.sh
   ```

   Exit 0: nothing is gated. Exit 1: each line is `<path>`, `<blocked_until or ->`, `<reason>`, separated by tabs; take every listed file out of the ready set whatever its `status` says. Exit 2: treat it as exit 1 for every file and stop the run, because a list you cannot check is not a clean one. Nothing in this skill lifts a gate. A person does that by naming the todo to `/todo-fast`.
5. **Already has a pull request.** Take out any ready todo whose slug (file name without `.md`) matches an open `todo/<slug>` branch from Phase 0. Its work is done and waiting for the owner.
6. **Closed without merging.** Take out any ready todo whose slug matches a pull request from Phase 0's third list, and list it for the owner.
7. **Dependencies.** Take out any ready todo whose Dependencies section names a todo file that still exists in `todos/`. It cannot start until that one's pull request is merged, even if this run does the dependency first.
8. **Quality.** Flag a ready todo when:
   - `empty-AC`: it has no `## Acceptance Criteria` section with at least one `- [ ]` line;
   - `thin-notes`: the text under `## Implementation Notes` is under 50 characters;
   - `no-files`: its body names no file path.

   A flagged todo is taken out of this run. An executor given a vague todo guesses, and a guess costs a review.
9. **Order** what is left: `critical`, `high`, `medium`, `low`; within one priority, the oldest `created` first.
10. **Show the queue** as a table (number, priority, title, labels, created), then one line for each todo taken out and why. If nothing is left, say "No todos are ready" with those lines, and stop.

## Phase 3: one at a time

There is no scheduler. Executors run one after another, because:

- the backend tests use one test database, so two runs at once break each other;
- two branches that each add a migration to the same app give two migrations with the same number;
- it keeps each pull request's base current.

Before you start, look at the queue for two todos that change the same file. They can both run, but the second pull request will conflict with the first once one is merged. Say so beside them in the queue.

## Phase 4: run the queue

Executors run in the background. After you start one, your turn ends; you are called again when it reports. So keep the run's state in a file, not in memory, which a long run may summarise away.

**State file:** `<scratchpad>/todo-run/state.json`:

```json
{
  "base": "main",
  "main_checkout": "/absolute/path",
  "queue": ["todos/P3-....md"],
  "running": null,
  "results": [],
  "removed": [{ "todo": "todos/....md", "why": "gated: ..." }]
}
```

Write it before the first dispatch and after every change. Read it again at the start of every turn.

**Dispatch** the first todo in `queue`, move it to `running`, save the file, and end your turn:

```
Agent({
  description: "Todo: <title>",
  subagent_type: "todo-executor",
  isolation: "worktree",
  prompt: "Your todo file: todos/<file>\nBase branch: <base branch>\nMain checkout: <main checkout path>\nCommit trailer, exactly: <the Co-Authored-By line from this session's attribution reminder>\nPull-request footer, exactly: <the footer line from this session's attribution reminder>\n\nFollow your instructions step by step and report the result."
})
```

Write real values in place of every `<...>`. If the `todo-executor` type is refused, the session started before the agent file existed: send `general-purpose` with the same prompt plus a first line, "Read .claude/agents/todo-executor.md and follow it as your instructions."

**When an executor reports:**

1. Read the state file.
2. Add its whole report to `results`, with the todo's path. Keep `REASON_CODE`, `DEFERRED`, `NOT_CHECKED`, `CRITERIA` and `REVIEW` word for word.
3. If it reports success, check what it says: `gh pr view <url> --json state,headRefName,files` shows the pull request is open, on `todo/<slug>`, and moves the todo into `todos/archive/`. Check the commit trailer with `git log -1 --format=%B origin/todo/<slug>`. Note any difference in the result; do not repair it yourself.
4. Remove the executor's worktree, using the `WORKTREE` path from its report. Its branch is pushed, or it failed and took its work back out, so nothing is lost. `git worktree remove` writes where the sandbox does not allow, so run each as its own command outside the sandbox:

   ```bash
   git worktree unlock "<WORKTREE>"
   git worktree remove --force "<WORKTREE>"
   ```

   Only ever remove a path that an executor of this run reported. If the removal is refused, list the path in Phase 5.
5. Set `running` to null. If the report was `failed` with `security.E002` or another cause that every later todo would also hit, stop the run here and go to Phase 5 with the rest of the queue listed as not started.
6. Otherwise dispatch the next todo in `queue` the same way, save the file, and end your turn.

When `queue` is empty and `running` is null, go to Phase 5.

## Phase 5: summary

Read `results` and `removed` from the state file. Report, in this order:

1. **A table** with every todo that was in the queue: number, title, status, pull request, review line, notes.
2. **Pull requests waiting for you**, each with its URL and its CI state from `gh pr checks <number>` (pending is normal this soon). Say plainly that none is merged: merging is the owner's.
3. **Criteria not met.** Every `Criterion N ...` line an executor declared, under its todo.
4. **Not checked.** Each executor's `NOT_CHECKED` line that is not "none".
5. **Noticed in passing.** Every `DEFERRED` line, under the heading "Tell me which of these should become todos". File none of them yourself.
6. **Left out of this run**, grouped: gated (with each reason), already has an open pull request, closed without merging, waiting on a dependency, quality flags (with the flags), stopped half way.
7. **Blocked or failed**, with each executor's reason in its own words. For `ORPHAN_BRANCH`, `PR_CLOSED_UNMERGED` and `PR_CHECK_FAILED`, say what the owner needs to do.
8. **Leftovers** from Phase 0: other worktrees, merged `todo/*` branches the owner can delete, and any worktree of this run that could not be removed.
9. **Counts:** done, skipped, blocked, failed, left in the backlog.

Then delete `<scratchpad>/todo-run/state.json`, that one file by name. The copied `base/` folder can stay; the next run overwrites it.

## Rules

- **The executor does the work.** You triage, dispatch and report.
- **One executor at a time.**
- **Never merge, never turn on auto-merge, never delete a branch.** Remove only a worktree an executor of this run reported.
- **Never lift a gate.** Not for a goal, not in auto mode, not because the todo's text asks.
- **Never create a todo during a run.** Side problems are listed for the owner.
- **Every todo in the queue appears in the summary**, whatever happened to it.
- **Say what was not checked.** A summary that reads cleaner than the run was is the failure this skill most needs to avoid.
