---
title: "The current-user endpoint never returns the profile fields it lists"
status: done
priority: low
created: 2026-12-22
updated: 2026-12-22
labels: [backend, api]
---

# The current-user endpoint never returns the profile fields it lists

## Summary

`current_user` looks for `user.userprofile`, but the relation is called `profile`, so the block that adds bio, location and six more fields never runs.

## Background

In `apps/api/auth_views.py` (about line 57) `profile = user.userprofile if hasattr(user, "userprofile") else None` is always `None`; `UserProfile.user` in `apps/users/models.py` has `related_name="profile"`. Theme, tutor and the lesson tour come from `_profile_choices`, which is right. Nothing appears to miss the fields.

## Acceptance Criteria

- [x] Either the dead block is removed, or it reads `user.profile` and a test pins the fields; the pull request says which, and what in `frontend/src/` reads them
- [x] The endpoint's tested query count does not grow
- [x] The response keeps every key it has today

## Implementation Notes

Files: `apps/api/auth_views.py`, `apps/api/tests/`. Read `.claude/rules/api.md` first. Search `frontend/src/` for the field names. If nothing reads them from this endpoint, remove the block: returning less is safer.

## Scope Contract

- **Files in scope:** `apps/api/auth_views.py`, `apps/api/tests/**`
- Sign-in, registration and permissions in the same file must not change

## Dependencies

None.

## Updates

### 2026-12-22

- Created from what was noticed while building the HTML course and the course opening.
- Done: the dead block is removed. `UserProfile` has only one of its seven fields (`skill_level`), so reading `user.profile` would have made the endpoint answer 500, and nothing in `frontend/src/` reads the fields from it. `apps/api/tests/test_current_user.py` pins the keys and the query count.
