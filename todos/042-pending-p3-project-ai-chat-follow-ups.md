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

## Checked 2026-12-13

The chat is merged (PR #143), and PRs #147 and #153 changed deletion and the daily count since this list was written. In the first list below, four points were confirmed against `main` and say "still" or quote the code: the tab label, the busy cap, the stale window and the close button's classes. The rest of that list, the "minor" lists and "Tests not written" were not re-checked, so reproduce each before changing code.

Two batches. Both are application code, so each gets the one review pass on its diff:

- **Batch A, frontend only.** Run the `frontend/` checks.
- **Batch B, the chat endpoint** (`apps/api/views/project_chat.py`, `apps/api/services/project_chat.py`). Gets the pass however small the change; the tutor's tests stay unchanged.

## Worth doing first

### Batch A: frontend

- [ ] **Tab strip label.** Still `aria-label="Open files"` at `frontend/src/projects/EditorTabs.tsx:83`, and the strip can hold the "Suggested: …" tab. Rename to "Open tabs" and update the tests that find it by name.
- [ ] **The 409 sentence** "Wait for the answer to your last message." stays on screen after that answer arrives, until the next send. `useProjectChat.ts` sets it at the `result.status === 409` branch and clears the error only on the next send; clear it when the pending row settles.
- [ ] **A failed exchange** disappears from the panel, then shows after a reload as "The AI could not answer that." Make the two agree: show the failed row at once.
- [ ] **Keyboard path to the review tab.** After pressing Review with the keyboard, focus stays on the Review button; the review tab is four Tab presses away. Move focus to the review tab. Check with a screen reader or the accessibility auditor that the move is announced.
- [ ] **Ctrl+Z after Apply** reverses the change in the editor, but the card still reads "Applied" with Undo. Decide what the card should say; needs a small design choice, so do it last or ask.
- [ ] **Review tab's close button.** On a phone it is `min-h-11` (44px) like the file tabs' "Close"; from `md` up both drop to the tab's own height (about 36px). It matches the file tabs, so the likely answer is to leave it. Measure in a browser, then close this point or change both together.

### Batch B: chat endpoint

- [ ] **Site-wide busy cap is soft.** Still true: `_reserve` in `apps/api/views/project_chat.py` locks only the requesting user's row (`select_for_update` on `User`) before counting pending rows, so requests from different learners in the same few milliseconds can each pass `PROJECT_CHAT_MAX_CONCURRENT`. A `pg_advisory_xact_lock` on a fixed key inside the same transaction closes it. Add a test with two users.
- [ ] **A reply that outlives the stale window.** Still true: a GET marks a pending row failed after `PROJECT_CHAT_TIMEOUT + 10` seconds (`_stale_before`), and the SDK's `timeout` is per read, not a total deadline, so a slow trickle could run longer; the answer then appears on the next load. Either keep that on purpose and say so in a comment, or give the call a total deadline.
- [ ] **GET payload.** The chat GET returns the full contents of every suggested file in the last 50 rows and is polled every 5 s while a row is pending. Nothing to do until it shows in logs; leave unless measured.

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
