---
title: "Project AI chat: a failed row the screen never shows can pass for a received send"
status: done
priority: low
created: 2026-12-13
updated: 2026-12-13
labels: [projects, ai-chat, frontend, follow-up]
---

# Project AI chat: a failed row the screen never shows can pass for a received send

## Summary

After a send that ends in an unexpected server error (a 500), the server keeps the question as a failed row but the chat panel never shows it. If the learner's next send then hits a network error, the recovery check counts that hidden row as the new question and reports the send as received.

## Background

Found by the code review of PR #166 (`P3-2026-12-12-project-chat-frontend-fixes`, archived) and left because it was there before that change. Confirmed against `main` at d123234 on 2026-12-13:

- **Server.** In `apps/api/views/project_chat.py`, `ProjectChatView.post` creates the row, and on any exception other than `ChatUnavailable` it runs `rows.update(status=ProjectChatMessage.Status.FAILED)` and re-raises, so the learner gets a 500 and the row stays as failed.
- **Client.** In `frontend/src/projects/useProjectChat.ts`, `send` handles that 500 in its last branch: `putMessages(before)` puts the old list back, so the failed row is not on screen until the next reload.
- **The recovery check.** On the next send, a network error (status 0, 502 or 504) runs a check. It reads the chat and counts server messages whose id is not in `before`, then says the send was received if there are more of them than local (negative-id) rows. The hidden failed row has an id the client has never seen, so it counts as new, and the send is reported as received although the server never saw it.

The learner then waits for an answer that never comes, until the poll finds the newest row failed. No data leaks and nothing is lost.

## Acceptance Criteria

- [x] After a send that ends in a 500, the failed exchange shows in the panel as "The AI could not answer that.", as it reads after a reload. A test in `frontend/src/projects/useProjectChat.test.ts` covers it.
- [x] After a 500 and then a network error on the next send that the server never saw, the send fails with the error shown and is not reported as received. A test covers it. The existing test "a failed exchange kept on screen is not taken for a new message after a network error" still passes.
- [x] The four `frontend/` checks in `CLAUDE.md` pass: type-check, lint, Vitest and build.

## Implementation Notes

- Files: `frontend/src/projects/useProjectChat.ts` and `frontend/src/projects/useProjectChat.test.ts`. Read only: `apps/api/views/project_chat.py`, to confirm which errors leave a row behind.
- Preferred fix: after an error that may have left a row on the server (a 500, or any status not handled above it), re-read the chat with `getChat` and show the server's list, rather than putting `before` back. Then `before` on the next send already holds the failed row with its real id, and the recovery check needs no change. Keep the existing `epoch` check after every `await`.
- If re-reading also fails, fall back to `putMessages(before)` as now, and say in the pull request that the gap remains in that case.
- Not this: do not guess "new" by comparing question text. Two identical questions are allowed.
- Model text reaches the page as React text nodes only. Do not add `dangerouslySetInnerHTML`.

## Scope Contract

- **Files in scope:** `frontend/src/projects/useProjectChat.ts`, `frontend/src/projects/useProjectChat.test.ts`.
- No backend change. No change to the tutor.

## Dependencies

None.

## Updates

### 2026-12-13

- Created from the DEFERRED list of the `/todo` run that produced PR #166.
- Done: after any refusal that may have left a row (anything but 400, 401, 403, 404, 409, 429, the plain 503 and the network errors), the hook re-reads the chat and shows the server's list. If that re-read fails too, the old list stays and the gap remains until the next reload.

### 2026-12-15

- **Owner (in session): finish the PR, fixing the three deferred findings.** Done:
  - **Re-read fails after a 500 or a network error:** the chat is marked stale. A background read retries every `POLL_MS` until one succeeds (a token drops a read overtaken by a later send; one that finds an answer still coming waits for it). The next send reads the chat first and is not sent if that read fails, so a hidden row can no longer pass for a received send.
  - **Rows from another tab or device:** `leftRow` counts only new rows with this send's question. Text is used only to rule out other questions; identical questions are still told apart by id and count, so asking the same thing twice works. The question is trimmed as Python's `strip()` trims it, so it reads back unchanged.
  - **"Messages left" one too high:** the background read, or the next send's read, brings it back in line; a good check read after a network error is now shown too.

