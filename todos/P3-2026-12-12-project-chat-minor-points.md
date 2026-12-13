---
title: "Project AI chat: unverified minor points from the final review"
status: blocked
priority: low
created: 2026-12-12
updated: 2026-12-13
labels: [projects, ai-chat, frontend, api, follow-up]
legacy_id: "042"
blocked_reason: "An unverified list with two design choices in it; the owner picks what is worth doing, and each pick becomes its own todo"
human_led: true
---

# Project AI chat: unverified minor points from the final review

## Summary

What is left of the old todo 042 after its checkable points moved to `P3-2026-12-12-project-chat-frontend-fixes.md` and `P3-2026-12-12-project-chat-endpoint-busy-cap.md`. Nothing here was re-checked against `main` after PRs #147 and #153, so reproduce a point before acting on it.

## Needs a decision

- **Ctrl+Z after Apply** reverses the change in the editor, but the card still reads "Applied" with Undo. What should the card say?
- **Review tab's close button.** On a phone it is `min-h-11` (44px) like the file tabs' "Close"; from `md` up both drop to the tab's own height (about 36px). It matches the file tabs, so the likely answer is to leave it. Measure in a browser, then close this point or change both together.
- **GET payload.** The chat GET returns the full contents of every suggested file in the last 50 rows and is polled every 5 s while a row is pending. Leave unless measured.

## Backend, minor

- Raw file content between `<file>` tags can close the fence early (`apps/api/services/project_chat.py`); a learner can only confuse a conversation about their own files.
- `PROJECT_CHAT_MODELS` default repeats the tutor's string in settings.
- `tutor._cost` logs "Tutor reply came with no cost" for project chats.
- A malformed JSON body gets DRF's `{"detail"}` 400, not `{"error"}`.
- The per-minute throttle also counts requests later refused with 409 or "busy"; `ProjectsThrottle` runs before the 403/503/400 checks.
- `ProjectChatMessage` ordering has no tie-breaker for equal timestamps.

## Frontend, minor

- `settle()` does not wait for an in-flight add, rename or delete; a send during an in-flight new-file Apply can miss that file in the context.
- `settle()` called before the first mount effect returns false; a comment would help.
- After a 409 with a failed follow-up read, the hook polls without knowing a row is pending.
- `SuggestionCard`'s `moveFocus` can stay true after an ignored double Apply.
- A stale refusal alert still shows when the card later reads "Already in your project".
- `undo` reads its records from render state.
- On a phone, a double-tap on Apply in the review tab jumps to the AI pane though nothing was refused; a refused review Apply focuses the AI pane, not the card.
- `ReviewPane` keys its editor on the whole file text; a counter or hash is lighter.
- The main bundle grew again (it was already over Vite's 500 kB warning); code-splitting the workspace is its own task.

## Tests not written

- Exactly 5 files in one reply passing.
- Concurrent `settle()` calls, and a project id change resolving false.
- Unmount in the middle of a send; `slow` through the 0/409 recovery; StrictMode double effects.
- A panel-level test for Applied + Undo surviving a learner's edit, and focus on a newly added card.
- A prune test with mixed old and new rows; one chat test slices `messages[3:-1]`.

## Waiting for a live server

There is no live server yet (owner, 2026-12-12), so these are not owed now. Move them to the release checklist when one is written.

- Whether the live site's proxy lets a 60-second reply through.
- Whether the default models finish an 8,000-token reply inside 60 seconds; one two-file question took 3.6 s on 2026-12-12.

## Rules that apply

- Tutor behaviour and `apps/api/tests/test_tutor.py` stay unchanged unless the change is meant for the tutor.
- Every project query goes through `_own_projects(request)`; a change to the chat endpoint gets the review pass.
- Model text reaches the page as React text nodes only.

## Updates

### 2026-12-13

- Split from todo 042 during the backlog triage.
