---
title: "Tutor: cost of a withheld reply, and a site-wide limit"
status: blocked
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [backend, tutor]
blocked_reason: "Owner decides what a withheld reply costs and whether the tutor gets a site-wide limit"
human_led: true
---

# Tutor: cost of a withheld reply, and a site-wide limit

## Summary

Two choices about the AI tutor's limits are the owner's.

## Background

1. **Withheld replies.** A reply flagged for holding too much code is replaced by a fixed sentence, but still costs the learner 2 of the card's points and one of the day's messages, although it gave no help (`apps/api/services/lesson_points.py`, `questions_by_card`; `apps/api/views/tutor.py`, `_sent_today`).
2. **No site-wide limit.** One learner can have 2 questions waiting, but nothing limits all learners together. Production has six worker threads (`Dockerfile.prod`), so three learners with two questions each can hold them all. The project chat has such a limit, `PROJECT_CHAT_MAX_CONCURRENT`, with a default of 3.

## Acceptance Criteria

- [ ] The owner has said whether a withheld reply costs points, a daily message, both or neither, and a test in `apps/api/tests/test_tutor.py` pins the answer
- [ ] The owner has said whether the tutor gets a site-wide limit and its number; if so, it is a setting, a question over it gets a clear 503 or 429 that costs nothing, and a test covers it

## Implementation Notes

Read `.claude/rules/api.md`. If withheld replies become free, a learner could ask for full code without limit, so the per-minute rate limit is then the only brake. For the limit, copy the counting under an advisory lock in `apps/api/views/project_chat.py`; the tutor's and the project chat's limits together should leave at least one thread free.

## Scope Contract

- **Files in scope:** `apps/api/views/tutor.py`, `apps/api/services/lesson_points.py`, `learning_community/settings/base.py`, `apps/api/tests/test_tutor.py`
- No change to the scripted tutor

## Dependencies

- `todos/P2-2026-12-16-tutor-concurrency-and-flagged-answers.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
