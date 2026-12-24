---
title: "Icon saves release their lock too early; register sets no last login"
status: done
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [backend, users]
---

# Icon saves release their lock too early; register sets no last login

## Summary

Two leftovers of the settings work: the avatar fix was not made for two sister models, and a new account has no `last_login`.

## Background

`ProgrammingLanguage.save()` and `Achievement.save()` in `apps/users/models.py` lock the row, read the old icon, release the lock and only then write. Two uploads at once can each miss the other's file, which is then never deleted. `User.save()` had the same fault and now holds the lock until the write. Separately, `register` in `apps/api/auth_views.py` signs the person in without setting `last_login`, which signing in does through `update_last_login` in `apps/api/views/auth.py`.

## Acceptance Criteria

- [x] In both models the row stays locked from reading the old icon to writing the new one; tests check the order of the queries, as `apps/users/tests/test_avatar_replacement.py` does
- [x] The old icon's file is deleted only after a successful save
- [x] After registering, the account's `last_login` is set; a test covers it

## Implementation Notes

Follow `User.save()`. Its early return for `update_fields` without the file field fits here too. Registering is authentication code, so the change gets the review pass.

## Scope Contract

- **Files in scope:** `apps/users/models.py`, `apps/api/auth_views.py` and tests in `apps/users/tests/` and `apps/api/tests/`
- No change to the registration answer or its cookies

## Dependencies

- `todos/P2-2026-12-16-settings-fail-safe-defaults.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
- Done. `register` follows the `UPDATE_LAST_LOGIN` setting, as signing in does.
- A save that named its columns and left the icon out used to delete the old icon's file while the row still pointed at it; the early return ends that too.
