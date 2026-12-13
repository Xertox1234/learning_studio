---
title: "Project AI chat: make the site-wide busy cap hold, and settle the stale window"
status: backlog
priority: low
created: 2026-12-12
updated: 2026-12-13
labels: [projects, ai-chat, api, follow-up]
legacy_id: "042"
---

# Project AI chat: make the site-wide busy cap hold, and settle the stale window

## Summary

Two points in the project chat endpoint, both confirmed against `main` on 2026-12-13: the site-wide cap on chats in flight can be passed by requests that arrive together, and a slow reply can outlive the window after which a GET marks it failed.

## Background

Split from the old todo 042 on 2026-12-13. Left after the final review of PR #143 because neither hurts a learner or leaks data.

- **Busy cap.** `_reserve` in `apps/api/views/project_chat.py` locks only the requesting user's row (`select_for_update` on `User`) before it counts pending rows. Requests from different learners in the same few milliseconds each see a count under `PROJECT_CHAT_MAX_CONCURRENT` and each pass.
- **Stale window.** A GET marks a pending row failed after `PROJECT_CHAT_TIMEOUT + 10` seconds (`_stale_before`). The SDK's `timeout` is per read, not a total deadline, so a reply that trickles in can run longer; the answer then appears on the next load although the row was shown as failed.

## Acceptance Criteria

- [ ] `_reserve` takes a transaction-level advisory lock (`pg_advisory_xact_lock` on one fixed key) inside its existing transaction, before the count, so two learners' requests cannot both pass the cap.
- [ ] A test in `apps/api/tests/test_project_chat_api.py` uses two users and shows the cap holds.
- [ ] The stale window is settled one way: either the model call has a total deadline shorter than the window, with a test; or the present behaviour is kept and a comment at `_stale_before` says it is on purpose and why. Say which was chosen under `## Updates`.
- [ ] `apps/api/tests/test_tutor.py` is unchanged and passes.

## Implementation Notes

- Files: `apps/api/views/project_chat.py`, `apps/api/services/project_chat.py`, `apps/api/tests/test_project_chat_api.py`, `apps/api/tests/test_project_chat_service.py`.
- Read `.claude/rules/api.md` first.
- Every project query goes through `_own_projects(request)`. Keep it that way.
- The tutor shares the OpenRouter call. Do not change the tutor's behaviour.
- For the stale window, prefer the comment unless a total deadline is a few lines: there is no live server, so nothing has measured a slow reply yet.
- This is a change to a chat endpoint, so it gets the review pass however small it is.
- Not in this todo: the size of the GET payload. Leave it until it shows in logs.

## Scope Contract

- **Files in scope:** the four files above.
- No new settings. No migration.

## Dependencies

None.

## Updates

### 2026-12-13

- Split from todo 042 during the backlog triage.
