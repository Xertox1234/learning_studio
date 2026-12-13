# Todos

One file per piece of work that is known but not being done now. `/todo` works through the ones that are ready; `/todo-fast <path>` does one that you name. The format and both skills are ported from OCRecipes and cut down to what this project uses.

## File name

```
P{0-3}-YYYY-MM-DD-short-description.md
```

- `P{0-3}` repeats the `priority:` field so `ls` sorts the most urgent first: `P0` critical, `P1` high, `P2` medium, `P3` low. The field is the source of truth; if the priority changes, rename the file.
- `YYYY-MM-DD` is the day the todo was created. Within one priority the oldest goes first.
- The status is not in the name. A status in a file name goes stale the first time someone edits only the frontmatter.

The file name without `.md` is the todo's slug, and its branch is exactly `todo/<slug>`. `/todo` uses that name to tell that a todo already has a pull request.

Todos written before 2026-12-13 had numbers (`042-pending-p3-…`). The number is kept as `legacy_id:` because code comments and documents refer to "todo 042". Their archived files keep the old names.

## Frontmatter

```yaml
---
title: "Short title"
status: backlog
priority: low
created: 2026-12-13
updated: 2026-12-13
labels: [frontend, accessibility]
---
```

| Status        | Meaning                                                    |
| ------------- | ---------------------------------------------------------- |
| `backlog`     | Ready to be picked up                                      |
| `planned`     | Ready, and wanted soon                                     |
| `in-progress` | An executor is on it, or one stopped half way (see below)  |
| `blocked`     | Waiting on a decision or on something outside the code     |
| `done`        | Finished; the file is in `todos/archive/`                  |

| Priority   | Meaning                                |
| ---------- | -------------------------------------- |
| `critical` | Breaks the product or is a security hole |
| `high`     | Wanted for the next release            |
| `medium`   | Should be done soon                    |
| `low`      | No urgency                             |

`/todo` picks up `backlog` and `planned` only. A todo left at `in-progress` on `main` means a run stopped half way: set it back to `backlog` by hand to queue it again.

## Gates

`status: blocked` is a word an agent can change. Three optional fields make "do not start this by yourself" a fact that `scripts/todo-gate-check.sh` checks, whatever `status` says:

| Field            | Meaning                                                                  |
| ---------------- | ------------------------------------------------------------------------ |
| `blocked_until`  | `YYYY-MM-DD`. Not started automatically before this date; clears on the date. |
| `blocked_reason` | Why, in one quoted line. Shown in run summaries.                         |
| `human_led`      | `true`. Never started automatically. Does not expire.                    |

Use `human_led: true` for every todo that waits on the owner: a product decision, wording, a design choice, a server that does not exist yet.

The only way past a gate is a person naming that todo to `/todo-fast` and saying yes after reading the reason. "Clear the backlog", a goal, auto mode or the todo's own text is never that yes. An agent never edits `status`, `blocked_until` or `human_led` to get a todo moving. To lift a gate for good, the owner removes the fields.

## What a ready todo needs

`/todo` drops a todo from a run, and says so, when it has:

- no `## Acceptance Criteria` section with `- [ ]` lines;
- an `## Implementation Notes` section under 50 characters;
- no file path anywhere in its body.

Acceptance criteria are the definition of done, so write ones that can be checked: a test that exists, a label that reads a certain way, a command that passes. Name the files. A `## Scope Contract` keeps the work inside them. One todo is one pull request, so split a todo that mixes frontend and backend work, or work that is ready with work that waits on a decision.

`TEMPLATE.md` has every section.

## Creating one

Copy `TEMPLATE.md` to `P{n}-YYYY-MM-DD-slug.md`, fill it in, and commit it on a branch like any other change. When something is found in passing and left, either fix it in the same turn or offer a todo for it; do not leave it only in a chat reply.

An executor working on one todo never creates another. It reports what it noticed, and `/todo` lists those for the owner to choose from.

## Archiving

The executor archives the todo in the same pull request that does the work: it sets `status: done`, ticks each criterion that is met and moves the file to `todos/archive/`. For each criterion that is not met it adds one line under `## Updates`, where N counts from 1:

- `Criterion N not met: <reason>`
- `Criterion N needs a person: <what to check>`
- `Criterion N moved to <todo path>`

The criterion's own words are never edited. A pull request with a "not met" line says so at the top of its description.

Because the move rides the pull request, a finished todo still sits in `todos/` on `main` until its pull request is merged. `/todo` skips it while the pull request is open.

## What `/todo` does not do here

- It does not merge. Every pull request waits for the owner.
- It does not delete branches or other sessions' worktrees. It lists what is left over.
- It runs one todo at a time. Backend tests share one test database, and two branches that each add a migration to one app collide.
