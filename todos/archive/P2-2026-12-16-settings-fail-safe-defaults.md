---
title: "Settings fail-safes: DEBUG default, dead email config, last_login, cookie scope"
status: done
priority: medium
created: 2026-12-16
updated: 2026-12-23
labels: [backend]
---

# Settings fail-safes: DEBUG default, dead email config, last_login, cookie scope

## Summary

Base settings are safe only because production overrides everything: `DEBUG` defaults on (dragging cookie `Secure` flags down with it), email config is silently overwritten, and API logins never update `last_login`.

## Background

From the December 2026 code audit, all in `learning_community/settings/base.py` unless noted: (1) `DEBUG = config("DEBUG", default=True)` (~:57) with `AUTH_COOKIE_SECURE`/`SESSION_COOKIE_SECURE`/`CSRF_COOKIE_SECURE` all `not DEBUG` (~:355, ~:473, ~:477) — a deployment pointed at `base` gets debug pages + non-Secure auth cookies. (2) `EMAIL_BACKEND` is read from env (~:280) then unconditionally overwritten with the console backend (~:518); a future settings module inheriting base alone would drop password-reset mail silently. (3) `UPDATE_LAST_LOGIN=True` (~:349) is inert for API logins because `EmailTokenObtainPairSerializer.validate` (`apps/api/views/auth.py` ~:59) replaces the simplejwt parent without `super().validate()` — `last_login` is stale for every React user. (4) `AUTH_COOKIE_PATH = "/"` (~:358) sends the long-lived refresh cookie on every request instead of scoping it to refresh/logout. (5) Every `User.save()` does a locked re-read to compare avatars (`apps/users/models.py` ~:401) but releases the lock before `super().save()`, paying the query without the serialisation; `_profile_choices` `get_or_create`s on every login/`GET /auth/user/` (`apps/api/auth_views.py` ~:35).

## Acceptance Criteria

- [x] `DEBUG` defaults to `False` in `base.py` and `True` only in `development.py`; cookie `Secure` defaults no longer derive from a default-true DEBUG (dev still works over http via the development module)
- [x] The double `EMAIL_BACKEND` assignment is resolved to one obvious source; development/production behaviour unchanged
- [x] API login updates `last_login`, pinned by a test
- [x] Refresh cookie path scoped to the auth endpoints that need it (or a code comment recording why `/` is required), with login/refresh/logout tests passing
- [x] The avatar-compare locking in `User.save()` actually covers the write or is removed; no write-on-read for existing profiles

## Implementation Notes

Files: `learning_community/settings/base.py`, `learning_community/settings/development.py`, `apps/api/views/auth.py`, `apps/users/models.py`, `apps/api/auth_views.py`, tests. `manage.py` defaults to the empty `learning_community.settings` package (see `CLAUDE.md`) — verify `manage.py check` and the dev flow under `.development` after the DEBUG change. Careful with `SIMPLE_JWT` re-patching in `production.py` (~:15).

## Scope Contract

- **Files in scope:** `learning_community/settings/**`, `apps/api/views/auth.py`, `apps/users/models.py`, `apps/api/auth_views.py`, tests
- Production-effective values must end unchanged; only defaults/fallbacks move.

## Dependencies

None.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium/Low findings, settings/auth).

### 2026-12-23

- Done. The refresh cookie's path changes in production too (`/` to `/api/v1/auth/`), which criterion 4 asks for; the other production cookie, email and debug values are as before.
- Sentry's `before_send` read `DEBUG` from `base.py` itself, so the old default also dropped every event in production unless `DEBUG` was set there. It now reads the settings in use.
- Existing profiles were already only read on sign-in and `GET /auth/user/`; a test now pins it.
