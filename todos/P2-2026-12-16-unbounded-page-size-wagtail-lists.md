---
title: "Bound page_size on the Wagtail list views"
status: backlog
priority: medium
created: 2026-12-16
updated: 2026-12-16
labels: [backend, api, performance]
---

# Bound page_size on the Wagtail list views

## Summary

Three Wagtail list views take `page_size` straight from the query string with no upper limit, so one request can ask for (and be served) an arbitrarily large page. Clamp it, the way `StandardResultsSetPagination` already clamps DRF-paginated lists to 100.

## Background

Flagged as Finding #2 in the October 2025 PR #23 audit (`docs/archive/PR-23-N-PLUS-ONE-AUDIT.md`) and still unfixed when that audit was archived in the December 2026 docs cleanup. The audit's Finding #1 (instructor email exposure) was fixed via `_public_instructor()` in `apps/api/views/wagtail.py`; this one was not. The unbounded reads are at `apps/api/views/wagtail.py:52` (`blog_index`, default 9), `:556` (`courses_list`, default 12) and `:1048` (default 12): each is `page_size = int(request.GET.get("page_size", …))` with no validation, so `?page_size=1000000` (or a negative value) reaches the slicing arithmetic unchecked.

## Acceptance Criteria

- [ ] `apps/api/views/wagtail.py` clamps `page_size` to a named maximum (100, matching `apps/api/pagination.py`) and a minimum of 1 in all three list views (lines 52, 556, 1048), ideally via one shared helper
- [ ] A non-integer `page_size` does not 500: the view falls back to its default page size or answers 400 (either is acceptable; the test pins whichever is chosen)
- [ ] Tests in `apps/api/tests/` cover an over-large and a malformed `page_size` for at least one of the three views, and `apps/api/tests/test_query_performance.py` still passes

## Implementation Notes

Files: `apps/api/views/wagtail.py` (the three list views), tests under `apps/api/tests/`. Read `.claude/rules/api.md` first (query counts are tested; test as a visitor too). `apps/api/pagination.py` has `StandardResultsSetPagination(max_page_size=100)`, but these are function views that paginate by hand, so a small `get_validated_page_size`-style helper in `wagtail.py` is the likely shape — verify no such helper exists yet before adding one. Keep each view's existing default (9 or 12). Run backend tests with `DJANGO_SETTINGS_MODULE=learning_community.settings.development .venv/bin/python manage.py test apps.api.tests.test_query_performance` plus the new tests (Docker must be running or `manage.py test` fails at `security.E002`).

## Scope Contract

- **Files in scope:** `apps/api/views/wagtail.py`, `apps/api/tests/**`
- Response shape and the existing defaults (9/12) must not change; only out-of-range input is clamped or rejected.

## Dependencies

None.

## Updates

### 2026-12-16

- Created from the docs audit: rescued from `docs/archive/PR-23-N-PLUS-ONE-AUDIT.md` before that audit was archived.
