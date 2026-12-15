---
title: "Restoring a deleted account re-activates one that had been banned"
status: done
priority: low
created: 2026-12-15
updated: 2026-12-15
labels: [admin, users, security]
blocked_reason: "Owner decides whether Restore keeps a deactivation made before the delete; the agreed criterion for PR #182 says Restore sets is_active"
human_led: true
---

# Restoring a deleted account re-activates one that had been banned

## Summary

`User.restore()` always sets `is_active=True`. An account that staff deactivated (banned) and later soft-deleted comes back able to log in when someone restores it from the "Deleted accounts" admin page.

## Background

`User.soft_delete()` (`apps/users/models.py`) sets `is_active=False` and keeps no record of what it was before. `restore()` then sets it to `True` unconditionally. Found by the `/code-review` pass on PR #182 (2026-12-15) and left, because the definition of done the owner agreed for that PR says Restore sets `is_active`.

Example: staff deactivate an abusive user, then soft-delete the account with reason `terms_violation`; another admin restores it and the user can log in again.

**Decision for the owner:** should Restore bring back the active flag the account had before it was deleted?

- **Recommended: yes.** Record the flag at deletion in a new field (for example `was_active_before_delete`, a nullable boolean) and have `restore()` put it back. Accounts deleted before the field existed (null) restore as active, as today. Needs a migration.
- Or: keep today's behaviour and only warn in the restore message when `deletion_reason` is `terms_violation`.

## Acceptance Criteria

- [x] The owner's answer is recorded under `## Updates`, with its date.
- [x] If yes: restoring an account that was inactive before its soft delete leaves it inactive, and restoring one that was active leaves it active; a test covers each, in `apps/users/tests/test_deleted_accounts_admin.py` or `apps/users/tests/test_soft_delete.py`.
- [x] If yes: an account soft-deleted before the change still restores as active (test).
- [x] The restore message in `DeletedUserAdmin.restore_selected` (`apps/users/admin.py`) says when an account was restored but left inactive.
- [x] `manage.py makemigrations --check` passes and the backend tests pass.

## Implementation Notes

- `apps/users/models.py`: `User.soft_delete()`, `User.restore()`, and the soft-delete fields next to `deletion_reason`.
- `apps/users/admin.py`: `DeletedUserAdmin.restore_selected`.
- A migration in `apps/users/migrations/`, made with `makemigrations users`.
- `soft_delete()` is idempotent and takes a `select_for_update` row lock; record the flag from that locked row, before it is set to `False`.
- This is a permissions change, so it gets the `/code-review` pass.

## Scope Contract

- **Files in scope:** `apps/users/models.py`, `apps/users/admin.py`, `apps/users/migrations/`, `apps/users/tests/`
- The Wagtail admin and the Django `UserAdmin` delete paths do not change.

## Dependencies

- `P3-2026-12-14-deleted-users-admin.md` (PR #182, which adds the Deleted accounts page)

## Updates

### 2026-12-15

- Created from a deferred `/code-review` finding on PR #182.
- **Owner's decision (2026-12-15, in a `/todo-fast` session): yes.** Restore puts back the active flag the account had before it was deleted. Recorded in a new nullable field set by `soft_delete()`; accounts deleted before the field existed restore as active.
- Done: `was_active_before_delete` (migration 0014) is set by `soft_delete()` from the locked row; `restore()` puts it back (null restores as active), clears it, and re-checks `is_deleted` on the locked row so a second restore cannot unban. The Restore action runs all-or-none, warns which accounts are still inactive, and says so in each one's history entry.
