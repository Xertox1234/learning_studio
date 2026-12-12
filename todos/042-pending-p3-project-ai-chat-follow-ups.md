---
status: pending
priority: p3
issue_id: "042"
tags: [projects, ai-chat, frontend, api, follow-up]
dependencies: []
---

# Project AI chat: small points left after the final review

## Problem Statement

The project workspace's AI chat (branch `feat/project-ai-chat`) was reviewed task by task and then as a whole on 2026-12-12. The review found nothing that hurts a learner, leaks data or breaks the spec in the points below, so they were left. Each is small; several are one line.

**Category**: Follow-up (robustness, tests, accessibility, wording)
**Severity**: Low (P3)

## Worth doing first

- **Site-wide busy cap is soft.** `PROJECT_CHAT_MAX_CONCURRENT` is checked under a lock on the requesting user's row only (`apps/api/views/project_chat.py`, `_reserve`), so requests from different learners in the same few milliseconds can each pass. A `pg_advisory_xact_lock` on a fixed key inside the same transaction closes it.
- **A reply that outlives the stale window.** A GET marks a pending row failed after timeout + 10 s. The SDK's timeout is per read, not a total deadline, so a slow trickle could run longer; the answer then appears on the next load. Either keep that on purpose and say so in a comment, or give the call a total deadline.
- **Tab strip label.** The tablist in `frontend/src/projects/EditorTabs.tsx` is labelled "Open files" but can hold the "Suggested: …" tab. Rename to "Open tabs".
- **Keyboard path to the review tab.** After pressing Review with the keyboard, focus stays on the Review button; the review tab is four Tab presses away. Consider moving focus to the review tab.
- **Review tab's close button** is 36px tall, like the file tabs' (all the other new buttons are 44px).
- **Ctrl+Z after Apply** reverses the change in the editor, but the card still reads "Applied" with Undo.
- **The 409 sentence** "Wait for the answer to your last message." stays on screen after that answer arrives, until the next send (`useProjectChat.ts`).
- **A failed exchange** disappears from the panel, then shows after a reload as "The AI could not answer that."
- **GET payload.** The chat GET returns the full contents of every suggested file in the last 50 rows and is polled every 5 s while a row is pending. Revisit if it shows in logs.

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

## Not checkable from the repository

- Whether the live site's proxy lets a 60-second reply through. Ask one long question on the deployed site after release.
- Whether the default models finish an 8,000-token reply inside 60 seconds; one two-file question took 3.6 s on 2026-12-12.

## Rules that apply

- Tutor behaviour and `apps/api/tests/test_tutor.py` stay unchanged unless the change is meant for the tutor.
- Every project query goes through `_own_projects(request)`; a change to the chat endpoint gets the review pass.
- Model text reaches the page as React text nodes only.
