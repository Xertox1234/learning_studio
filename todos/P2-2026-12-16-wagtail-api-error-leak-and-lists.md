---
title: "Wagtail API: stop leaking exception text; fix list performance and throttle writes"
status: backlog
priority: medium
created: 2026-12-16
updated: 2026-12-16
labels: [backend, api, performance]
---

# Wagtail API: stop leaking exception text; fix list performance and throttle writes

## Summary

Fourteen Wagtail views return raw exception text in 500s, `exercises_list` serializes the whole catalogue before "paginating", and authenticated write endpoints have no rate limit.

## Background

From the December 2026 code audit, all in `apps/api/views/wagtail.py`: (1) the repeated `{"error": f"…: {str(e)}"}` handler (e.g. ~:162) leaks DB/driver messages, and anonymous input reaches it trivially (`?page=abc` → ValueError at ~:51, `page_size=0` → ZeroDivisionError at ~:141). (2) `exercises_list` (~:1073, ~:1118) builds every exercise dict, then slices in Python (~:1143); the route is `AllowAny`. (3) `course_exercises` (~:831) queries per lesson with no pagination and no query-count test. (4) `complete_lesson` (~:925), course enroll (~:1699) and unenroll (~:1750) have no `@ratelimit` or throttle at all, unlike `lesson_position` (120/m). The unbounded positive `page_size` itself is tracked separately in `todos/P2-2026-12-16-unbounded-page-size-wagtail-lists.md` — do that one first or fold the input validation together carefully.

## Acceptance Criteria

- [ ] No Wagtail API response contains exception text: unexpected errors return a generic message (and log server-side); malformed `page`/`page_size` input returns the default or a 400, pinned by tests
- [ ] `exercises_list` paginates in the database (or otherwise bounds work per page), with a query-count/perf test in `apps/api/tests/test_query_performance.py`
- [ ] `course_exercises` gets a query-count test and no per-lesson query loop
- [ ] `complete_lesson`, enroll and unenroll have per-user rate limits comparable to `lesson_position`

## Implementation Notes

Files: `apps/api/views/wagtail.py`, `apps/api/tests/**`. Read `.claude/rules/api.md` first (404 re-raise rule, query-count tests, throttle-vs-ratelimit placement, test as visitor). Existing response shapes must stay; only error bodies for *unexpected* failures change. Keep the intentional 400s for known client errors.

## Scope Contract

- **Files in scope:** `apps/api/views/wagtail.py`, `apps/api/tests/**`
- No route or field renames.

## Dependencies

Soft: `todos/P2-2026-12-16-unbounded-page-size-wagtail-lists.md` touches the same views; sequence to avoid conflicts.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium/Low findings, REST API).
