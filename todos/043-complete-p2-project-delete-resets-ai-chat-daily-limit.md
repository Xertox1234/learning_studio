---
status: complete
priority: p2
issue_id: "043"
tags: [projects, ai-chat, api, cost]
dependencies: []
---

# Deleting a project hands back its AI chat messages for the day

## Problem Statement

The project AI chat's daily limit (`PROJECT_CHAT_DAILY_LIMIT`, 30 by default) is counted from the day's `ProjectChatMessage` rows. Deleting a project deletes its rows (the owner's ruling of 2026-12-12, as the design says), so the count drops with them: send 30 messages, delete the project, create a new one, send 30 more. Only the per-minute throttle then bounds a learner's paid calls, which the final review put at about 8,600 a day on one trial account.

## Findings

- The count is in `_reserve` in `apps/api/views/project_chat.py`.
- The branch first kept the rows (emptied, with no project) to close this; the owner chose not to keep them, and migration `projects` 0004 removed that.

## Proposed Solutions

1. Count the day's messages somewhere a project delete does not reach: a small per-user, per-day counter row (user, date, count), raised in the same transaction that reserves a message. The chat rows can then go with the project. Recommended.
2. A cache counter with a one-day expiry. Simpler, but a cache flush resets everyone.
3. Accept it and rely on the per-minute throttle and OpenRouter's own spending cap.

## Acceptance Criteria

- [x] A learner at the daily limit who deletes the project and asks from a new one gets 429.
- [x] Deleting a project still leaves no chat text behind.

## Resolution

Solution 1: `ProjectChatUsage` (user, day, count) in `apps/projects/models.py`, raised in `_reserve` under the lock on the learner's row. `prune_tutor_chats` deletes counts older than its cutoff.
