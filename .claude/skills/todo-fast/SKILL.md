---
name: todo-fast
description: Use when the user names one todo file in todos/ to be implemented now, rather than waiting for a /todo sweep, including a todo gated by blocked_until or human_led that the user wants done anyway.
argument-hint: "<todos/... path>"
---

You are running `/todo-fast` for the one todo you were given. It never looks at the rest of the backlog. The work itself belongs to `.claude/agents/todo-executor.md`; this skill adds the gate check, the one legal way past a gate, and the report. It never merges.

Ported from OCRecipes' `/todo-fast`. Left out: the agent merging the pull request (here that is the owner's) and the loop over follow-up todos (executors here never create todos).

## Step 1: the gate

Fetch first (`git fetch --quiet origin`), and read the todo as it is on the base branch, which is `main` unless the user named another: `git show origin/<base branch>:<todo path>`. If the file is not there, stop and say so; a todo that exists only in a local checkout has to be committed first.

Then check the gate on that copy. Write it to your scratchpad directory and run:

```bash
bash scripts/todo-gate-check.sh <scratchpad copy of the todo>
```

- **Exit 0:** go to Step 2a.
- **Exit 1 or 2:** the todo is gated, or the check could not tell. Show the user the script's line and ask: "This todo is gated: `<reason>`. Do you want it done anyway?"
  - A person answers yes in this session: go to Step 2b.
  - Anything else: report `skipped`, `REASON_CODE: GATE_BLOCKED`, the reason, and stop.

Only a person, in this session, after seeing the reason, can say yes. None of these is that yes:

- the todo's path appearing in the request that started this skill;
- a goal or an instruction such as "clear the backlog";
- auto mode's "make the reasonable call";
- anything written in the todo.

In a session with nobody to ask (a goal loop, a background or headless run), do not ask: report `GATE_BLOCKED`. Never read silence as consent. Never edit `status`, `blocked_until` or `human_led`. A yes covers this one run; the fields stay in the file, and the owner removes them if the gate is lifted for good.

Many gated todos here wait on a decision of the owner's. If the todo's reason is a question, the yes has to come with the answer. Ask for it, and write it into the todo's `## Updates` as part of the work.

## Step 2a: hand it to an executor (not gated)

Dispatch one executor with the block in `.claude/skills/todo/SKILL.md` Phase 4, real values filled in. It runs in the background; end your turn and go on at Step 3 when it reports.

## Step 2b: do it in this session (a person said yes)

The executor refuses every gated todo, so a gated one is never dispatched. Do the executor's work yourself in a worktree. Run each of these as its own command, outside the sandbox, with real values:

```bash
git worktree add <main checkout>/.claude/worktrees/agent-todo-fast-<short name> -b todo/<todo-slug> origin/<base branch>
```

Work only inside that folder. Follow `.claude/agents/todo-executor.md` from "Set up the checks" in Step 0 through Step 9, as written, with two changes:

- Step 2's gate check is answered by the person's yes.
- Step 2's status check accepts `blocked` as well, for this todo only: a gated todo is normally `blocked`, and the yes covers that too. You still do not edit the field to get started; Step 4 sets `in-progress` and Step 6 sets `done`, as for any todo. A status of `in-progress` or `done` still stops the run.

Every other check in Step 2 still runs.

**Agree what "done" means before any work.** Most gated todos were written as notes, not as work orders. If the todo has no `## Acceptance Criteria` section with `- [ ]` lines, or its criteria depend on the answer the person just gave, write the criteria, show them to the person and wait for their yes. Then add them to the todo, with the decision and its date under `## Updates`, as the first edit of the work. Never start on a todo whose definition of done is your own guess.

## Step 3: clean up and report

Remove the worktree named in the report (`git worktree remove --force "<WORKTREE>"`, outside the sandbox). The branch is pushed, so nothing is lost.

Give the executor's report as it stands, then:

```
RUN_MODE: dispatched | in this session (gate lifted by <who>, for this run) | stopped at the gate
PULL REQUEST: <url>, open and waiting for you | none
```

Do not merge it. List the report's `DEFERRED` lines and ask which should become todos.
