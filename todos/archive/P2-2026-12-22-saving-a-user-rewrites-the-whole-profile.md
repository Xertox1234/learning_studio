---
title: "Saving a user writes their whole profile back, and can undo a newer change"
status: done
priority: medium
created: 2026-12-22
updated: 2026-12-22
labels: [backend]
---

# Saving a user writes their whole profile back, and can undo a newer change

## Summary

Every save of a `User` also saves the `UserProfile` object held in memory, all columns of it. If the row changed since that object was read, the change is lost.

## Background

`save_user_profile` in `apps/users/models.py` is a `post_save` receiver that calls `instance.profile.save()`. A request that has read `user.profile` and later saves the user writes back old values for every column, such as `theme`, `tutor`, `lesson_tour_seen` or `current_streak`, that another request changed in between. It also adds writes that nobody asked for. Found by reading the code; no lost value has been reported.

## Acceptance Criteria

- [x] A test loads a user and their profile, changes the profile's `theme` through a second instance, saves the first user, and finds the new `theme` still there
- [x] Creating a user still creates exactly one profile, and saving a user who has none still gives them one
- [x] Any code that relied on `user.save()` to store a changed profile saves the profile itself; the pull request lists what was found
- [x] The backend tests and `mypy apps/` pass

## Implementation Notes

Files: `apps/users/models.py` (the two receivers at the end). Search `apps/` for places that set a field on `user.profile` and then save only the user, forms and admin included. The receiver can keep its `else` branch, which gives old accounts a profile, without saving one that exists. Saving with `update_fields` is the pattern for single columns.

## Scope Contract

- **Files in scope:** `apps/users/models.py`, `apps/users/tests/**`, and callers that turn out to rely on the signal
- No migration, and no change to what the API returns

## Dependencies

None. `todos/P2-2026-12-16-user-profile-api-hardening.md` touches the profile API, not these receivers.

## Updates

### 2026-12-22

- Created from what was noticed while building the HTML course and the course opening.
- Done. One receiver, `ensure_user_profile`, creates a missing profile and never saves an existing one. No code relied on the old behaviour; the pull request lists what was checked.
