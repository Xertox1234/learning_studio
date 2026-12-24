---
title: "User/profile API: throttle bypass, serializer __all__, always-500 create"
status: done
priority: medium
created: 2026-12-16
updated: 2026-12-23
labels: [backend, api]
---

# User/profile API: throttle bypass, serializer __all__, always-500 create

## Summary

The avatar upload throttle can be bypassed, the profile serializer auto-publishes every future column, and profile creation 500s for every normal user.

## Background

From the December 2026 code audit: (1) `FileUploadThrottle` (10/min) is set only on `upload_avatar` (`apps/api/viewsets/user.py` ~:74), but `PATCH /users/me/` accepts the same multipart `avatar` through the same serializer with no throttle. (2) `UserProfileSerializer` uses `fields = "__all__"` (`apps/api/serializers.py` ~:88), against the `.claude/rules/api.md` rule — future `UserProfile` columns become public *and writable* by default. (3) `UserProfileViewSet` is a full `ModelViewSet` (`user.py` ~:119) but a `post_save` signal already creates every profile (`apps/users/models.py` ~:734) on a `OneToOneField`, so `POST /v1/user-profiles/` always raises unhandled `IntegrityError`; own-profile `DELETE` is likewise exposed untested. (4) The staff profile list returns bare `UserProfile.objects.all()` (`user.py` ~:137) while the serializer nests user + M2M — two extra queries per row.

## Acceptance Criteria

- [x] Avatar writes are throttled on every route that accepts them; a test pins the `PATCH /users/me/` path
- [x] `UserProfileSerializer` names its fields explicitly, with correct read-only choices; existing profile tests pass unchanged in what they may read
- [x] `UserProfileViewSet` no longer exposes a create that 500s (restrict http methods or make create idempotent) and profile `DELETE` behaviour is decided and tested
- [x] Staff profile list uses `select_related`/`prefetch_related`

## Implementation Notes

Files: `apps/api/viewsets/user.py`, `apps/api/serializers.py`, `apps/api/tests/test_object_permissions.py` and neighbours. Read `.claude/rules/api.md` first (serializer-fields rule, throttle placement, per-user data). Check frontend usage of profile fields before trimming the serializer (`grep user-profiles frontend/src`).

## Scope Contract

- **Files in scope:** `apps/api/viewsets/user.py`, `apps/api/serializers.py`, `apps/api/tests/**`
- Response fields the frontend actually reads must not be removed.

## Dependencies

None.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium/Low findings, REST API).

### 2026-12-23

- Done. Every `PATCH /users/me/` counts against the same 10 a minute as `upload_avatar`, whether or not it carries an avatar.
- `DELETE` decision: `POST` and `DELETE` on `/user-profiles/` answer 405 for everyone, staff included. A signal gives each account its one profile, and the profile goes with the account. `test_cannot_delete_other_user_profile` now expects 405 in place of 403 or 404.
