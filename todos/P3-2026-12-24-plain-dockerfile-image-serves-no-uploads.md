---
title: "The plain Dockerfile image no longer serves uploads"
status: blocked
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [docker, settings]
blocked_reason: "Owner decides whether the plain Dockerfile is still wanted"
human_led: true
---

# The plain Dockerfile image no longer serves uploads

## Summary

`Dockerfile` runs Django's development server on the base settings. With `DEBUG` now off by default, that image shows no uploaded images unless `DEBUG=True` is passed in.

## Background

`learning_community/urls.py` serves `/media/` only with `DEBUG` on. `docker-compose.prod.yml` uses `Dockerfile.prod`, where nginx serves uploads, so production is not affected. No compose file builds the plain `Dockerfile`; CI builds it to check that the React app ends up inside. Read from the code; the image was not run.

## Acceptance Criteria

- [ ] The owner has said what the plain `Dockerfile` is for: a development image, or nothing
- [ ] If kept: it starts with the development settings or says in its own comments which environment it needs, and an uploaded image loads from it
- [ ] If dropped: the file, its CI build and its mentions in `CLAUDE.md` and `docs/` are gone

## Implementation Notes

Files: `Dockerfile`, `.github/workflows/docker-image.yml`, `learning_community/urls.py`. Do not turn `DEBUG` on by default again, and do not serve uploads from Django with `DEBUG` off.

## Scope Contract

- **Files in scope:** `Dockerfile`, `.github/workflows/docker-image.yml`, `CLAUDE.md`, `docs/`
- No change to `Dockerfile.prod`

## Dependencies

- `todos/P2-2026-12-16-settings-fail-safe-defaults.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
