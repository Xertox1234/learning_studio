---
title: "Tutor endpoint: concurrency cap and withhold flagged answers"
status: backlog
priority: medium
created: 2026-12-16
updated: 2026-12-16
labels: [backend, api]
---

# Tutor endpoint: concurrency cap and withhold flagged answers

## Summary

The exercise tutor can be used to pin all web workers, and its anti-answer-leak flag doesn't stop the answer it flags.

## Background

From the December 2026 code audit. `apps/api/views/tutor.py` (~:164) rate-limits to 12/m per user but nothing bounds simultaneous in-flight calls; each can hold a worker for the full 15s model timeout (`apps/api/services/tutor.py` ~:45, whose comment notes production is 3 workers × 2 threads), so six parallel requests saturate the site in repeatable waves. Project chat already solved this with a pending-row cap + advisory lock (`apps/api/views/project_chat.py` ~:135). Separately, replies flagged for containing >6 code lines (`services/tutor.py` ~:399) are still returned to the learner; the flag only excludes them from future history.

## Acceptance Criteria

- [ ] `POST /api/v1/tutor/` refuses (429 or 503) when the user already has a tutor request in flight, or a small per-user cap is reached, with a test proving parallel calls can't all proceed
- [ ] A flagged reply (>6 code lines) is replaced with a safe fallback message instead of being delivered; a test pins this
- [ ] Existing tutor tests still pass

## Implementation Notes

Files: `apps/api/views/tutor.py`, `apps/api/services/tutor.py`, `apps/api/tests/` (tutor tests). Read `.claude/rules/code-execution.md` and `.claude/rules/api.md` first. Mirror the project-chat cap shape (`apps/api/views/project_chat.py`) rather than inventing a second mechanism. Keep the scripted (non-AI) path exempt from the cap if it holds no model call.

## Scope Contract

- **Files in scope:** `apps/api/views/tutor.py`, `apps/api/services/tutor.py`, `apps/api/tests/**`
- Daily limits, entitlement rules (`apps/users/access.py`) and the reply schema must not change.

## Dependencies

None.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium findings, code-execution/AI area).
