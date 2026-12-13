---
status: complete
priority: p2
issue_id: "031"
tags: [docker, code-execution, claude-code, sandbox, developer-setup]
dependencies: []
---

# Claude Code's sandbox cannot reach Docker, so "Run" cannot be checked from a session

## Problem Statement

The app runs learners' code in Docker and has no other path (`.claude/rules/code-execution.md`). Claude Code runs shell commands in a sandbox that allows only a listed set of Unix sockets, and Docker Desktop's socket (`~/.docker/run/docker.sock`) is not on that list. A development server started from a session therefore cannot talk to Docker:

- "Run" on a coding exercise answers 503 ("Docker container service is required").
- `manage.py check` and `manage.py test` report `security.E002` unless that check is silenced.

So an agent cannot check the one feature the app needs Docker for, unless a person approves running the server outside the sandbox each time.

**Category**: Developer setup
**Severity**: Medium (P2). Nothing is broken for learners. Code execution goes unchecked in agent sessions, which is where most changes to this repository are made.

## What works today

On 2026-12-06 the server was started outside the sandbox, with approval, and "Run" was checked in a browser on a coding exercise:

| Code run | Result |
|---|---|
| A correct solution | Printed `78.54` in under a second |
| `numbers[5]` on a three-item list | The `IndexError` traceback was shown |
| `import os` | Refused: "Restricted pattern detected: import os" |
| `while True: pass` | Refused: "Potential infinite loop detected" |
| A counting loop that never ends | "Code execution timed out" after about six seconds |

Fill-in-the-blank, tap-to-build and quiz puzzles are checked in the browser and never needed Docker.

## Options

1. **Allow the Docker socket in the sandbox.** Add the socket path to `sandbox.network.allowUnixSockets` in the user's `~/.claude/settings.json` (the PostgreSQL and Redis sockets are already listed there). Claude cannot edit that file; the owner has to. The cost: whoever can reach the Docker socket can start a container that mounts any folder on the laptop, so every sandboxed command would be able to get around the sandbox's file limits. This is the simplest option and matches "the app needs Docker, so the sandbox should have it".
2. **Allow a filtered socket instead.** Run a Docker socket proxy locally, as `docker-compose.prod.yml` does with `tecnativa/docker-socket-proxy`, allow only that proxy in the sandbox, and point the app at it with `DOCKER_HOST`. The proxy can refuse everything except containers and images. It still has to allow creating containers, so check whether it can also refuse host-folder mounts before relying on it.
3. **Leave the sandbox as it is.** Keep starting the server outside the sandbox, with approval, for the checks that need Docker. No setup, but it needs a person each time.

## Resolution (2026-12-06)

Option 1 was chosen. The owner approved adding the Docker Desktop socket to `sandbox.network.allowUnixSockets` in `~/.claude/settings.json`. That file is per person and not in this repository, so each developer who wants this makes the same edit. The cost described under option 1 was accepted.

## Acceptance Criteria

- [x] One option is chosen and written into `CLAUDE.md` next to the existing `security.E002` note.
- [x] From a sandboxed command, `docker info` answers.
- [x] `manage.py check` passes from a sandboxed command with the development settings and no silenced checks.
- [x] With the server started inside the sandbox, the run endpoint (`POST /api/v1/execute/`) returns the program's output: `print(6 * 7)` answered `42`.
