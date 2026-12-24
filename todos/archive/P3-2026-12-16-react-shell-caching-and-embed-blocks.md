---
title: "React shell caching, invisible embed blocks, unenforced exercise fields"
status: done
priority: low
created: 2026-12-16
updated: 2026-12-24
labels: [backend, frontend]
---

# React shell caching, invisible embed blocks, unenforced exercise fields

## Summary

Small correctness/consistency leftovers around serving: no cache headers on the per-page-injected React shell, an editor embed block that renders nowhere, a restriction-blind legacy listing, and editor fields nothing enforces.

## Background

From the December 2026 code audit. (1) `built_react_app` (`apps/frontend/views.py` ~:20) re-reads `index.html` per request and returns it with no `Cache-Control`/ETag/`Vary`, though head tags are injected per page and the share URL per host — a shared cache could serve one post's head (or a stale pre-deploy shell) for another URL; the exists→open pair also 500s instead of 503ing on a deploy race. (2) `BlogPage.body` offers an `embed` RawHTML block (`apps/blog/models.py` ~:310) that `BlogPostPage.jsx` has no case for (`default: return null`, ~:173), while the legacy template renders it via a second, wider sanitizer (`apps/blog/sanitization.py` ~:84) than the API's (`apps/api/content_serializers/streamfield.py` ~:41) — editors see embeds work in one surface and vanish in the product. (3) `BlogIndexPage.get_context` (`models.py` ~:233) uses `.live()` without `.public()`, listing view-restricted posts on the legacy-template fallback path. (4) `ExercisePage.max_attempts`/`time_limit` (~:1593) are sent by the API but never enforced or even run in the frontend; `WagtailCourseEnrollment.calculate_progress()`/`mark_completed()` (~:2161) have no callers. (5) Lesson publish/unpublish/delete recounts every enrolment in the course one save each (`apps/blog/signals.py` ~:23, `models.py` ~:2184), inside the editor's request.

## Acceptance Criteria

- [x] The React shell response carries sane cache headers (no-store or short max-age + correct `Vary`), and a missing-at-read-time build answers 503, not 500 — tests in `apps/frontend/tests.py`
- [x] The `embed` block either renders in React (via the one sanitizer) or is removed from the block list with existing content handled; the two embed sanitizers are unified or the legacy one deleted with its template path
- [x] `BlogIndexPage.get_context` uses `.public()`
- [x] `max_attempts`/`time_limit` are enforced or removed from the editor UI/API; dead enrollment methods removed
- [x] The enrolment recount on lesson publish is batched/bulk or moved off the request path, with behaviour otherwise unchanged

## Implementation Notes

Files: `apps/frontend/views.py`, `apps/frontend/tests.py`, `apps/blog/models.py`, `apps/blog/sanitization.py`, `apps/blog/signals.py`, `frontend/src/pages/BlogPostPage.jsx`. Read `CLAUDE.md`'s "React build is not in git" note before touching serving. Security-adjacent (sanitizer unification) → review pass per `CLAUDE.md`.

## Scope Contract

- **Files in scope:** the files above
- Split into two PRs if it grows (serving vs models) — say so rather than landing half silently.

## Dependencies

None.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Low findings, Wagtail/serving).

### 2026-12-24

- The shell is sent with `Cache-Control: no-store`, so nothing stores it and `Vary` stays as it was.
- The `embed` block is removed, with its sanitizer. Migration 0026 turns a stored embed, in pages and revisions, into a paragraph of links to what it showed, or of its code as text when it holds no link.
- `time_limit` and `max_attempts` are gone from the editor, the API and the React pages. The two columns stay in the model, because the sample-exercise command and the `create-exercise` skill still write them.
- The recount is one UPDATE for the whole course.
