---
title: "Remove code the December changes left unused"
status: backlog
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [backend, cleanup]
---

# Remove code the December changes left unused

## Summary

A package, a mypy section, a serializer branch and a wrong page lookup have no use any more.

## Background

- `beautifulsoup4` in `requirements.in` and `[mypy-bs4.*]` in `mypy.ini`: no project code imports `bs4`; mypy prints an "unused section" note.
- `apps/api/content_serializers/streamfield.py`: its `embed` branch can't be reached, as no block has that name.
- `apps/blog/models.py`: `ExercisePage.get_context` takes the parent for a lesson and the grandparent for a course, which is wrong for an exercise directly under a course. The page redirects to React, so nothing is thought to render it.

## Acceptance Criteria

- [ ] `beautifulsoup4` is not in `requirements.in` and `[mypy-bs4.*]` is not in `mypy.ini`; `mypy` prints no unused-section note
- [ ] The `embed` branch is gone
- [ ] `ExercisePage.get_context` is gone, or is correct for both kinds of parent if Wagtail's preview turns out to use it
- [ ] `scripts/check-requirements-lock.sh` and the whole backend test suite pass

## Implementation Notes

Files: `requirements.in`, `requirements.txt`, `mypy.ini`, `apps/api/content_serializers/streamfield.py`, `apps/blog/models.py`. Compile the locks as `scripts/check-requirements-lock.sh` prints. Wagtail itself needs `beautifulsoup4`, so it stays in `requirements.txt`.

## Scope Contract

- **Files in scope:** the files above
- No other model or template

## Dependencies

- `todos/P3-2026-12-16-react-shell-caching-and-embed-blocks.md`
- `todos/P2-2026-12-16-global-slug-ambiguity.md`
- `todos/P3-2026-12-16-ci-and-test-hardening.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
