---
title: "Tutor endpoint: concurrency cap and withhold flagged answers"
status: done
priority: medium
created: 2026-12-16
updated: 2026-12-23
labels: [backend, api]
---

# Tutor endpoint: concurrency cap and withhold flagged answers

## Summary

The exercise tutor can be used to pin all web workers, and its anti-answer-leak flag doesn't stop the answer it flags.

## Background

From the December 2026 code audit. `apps/api/views/tutor.py` (~:164) rate-limits to 12/m per user but nothing bounds simultaneous in-flight calls; each can hold a worker for the full 15s model timeout (`apps/api/services/tutor.py` ~:45, whose comment notes production is 3 workers × 2 threads), so six parallel requests saturate the site in repeatable waves. Project chat already solved this with a pending-row cap + advisory lock (`apps/api/views/project_chat.py` ~:135). Separately, replies flagged for containing >6 code lines (`services/tutor.py` ~:399) are still returned to the learner; the flag only excludes them from future history.

## Acceptance Criteria

- [x] `POST /api/v1/tutor/` refuses (429 or 503) when the user already has a tutor request in flight, or a small per-user cap is reached, with a test proving parallel calls can't all proceed
- [x] A flagged reply (>6 code lines) is replaced with a safe fallback message instead of being delivered; a test pins this
- [x] Existing tutor tests still pass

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

### 2026-12-23

- Cap: at most two of a learner's questions may wait for the model at once (`MAX_WAITING` in `apps/api/views/tutor.py`); a third is a 429 that spends no message. The check runs under the lock on the learner's row, and a pending row stops counting 25 seconds after it was made. Scripted hints are exempt.
- The cap is per learner. There is no site-wide cap as the project chat has, so several learners together can still fill the workers.
- Flagged replies: the learner gets a fixed sentence; the model's words stay on the row for staff. The question still counts toward the daily limit and the card's points, as before.
- The line count read one short on a fence with no language name, so seven lines passed as six; fixed.
- `test_long_reply_is_cut_and_long_code_is_flagged` asserted that a flagged reply is delivered, which criterion 2 reverses. It is now two tests, one for the cut and one for the withheld reply. The other existing tutor tests are unchanged.
