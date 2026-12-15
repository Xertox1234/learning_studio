---
title: "Let staff find, restore or erase a soft-deleted account"
status: done
priority: low
created: 2026-12-14
updated: 2026-12-15
labels: [admin, gdpr, users]
blocked_reason: "Owner decides whether erasure (hard delete) belongs in the admin at all"
human_led: true
---

# Let staff find, restore or erase a soft-deleted account

## Problem

Since branch `fix/hide-instructor-email-admin-soft-delete`, every admin delete (Django admin and Wagtail admin, single and bulk) calls `User.soft_delete()`. Both admins list users through the default manager, which hides `is_deleted` rows, so a deleted account disappears from every listing. Staff then have no way to see it, undo a mistaken delete, or erase it for good: `User.hard_delete()` has no caller. A learner who asks for full erasure keeps their projects, chats and forum posts, attributed to "[Deleted User]".

Found by the `/code-review` pass on that branch, 2026-12-14. The owner ruled the admin delete soft-deletes; whether erasure should be possible from the admin is theirs to decide.

## Proposed Solution

- A separate Django admin for deleted accounts (a proxy model whose `get_queryset` uses `User.objects.deleted_only()`), read-only, with two actions: restore (clear `is_deleted`, `deleted_at` and `deletion_reason`, set `is_active`; the anonymised email and name cannot be brought back) and, if the owner wants it, erase (`hard_delete()`), behind its own permission.
- Or, if erasure stays outside the admin: a management command `erase_user <pk>` that only works on a soft-deleted account.

## Acceptance Criteria

- [x] A soft-deleted account can be found by staff.
- [x] Whatever the owner chooses for restore and erase works and is tested.

Agreed with the owner on 2026-12-15, after the rulings below:

- [x] A "Deleted accounts" page in the Django admin lists only soft-deleted users, read-only (no add, no edit form), visible to staff who can view users.
- [x] Restore brings an account back: `is_deleted`, `deleted_at` and `deletion_reason` cleared, `is_active` set; it then appears in the normal Users list again.
- [x] Erase is offered only to superusers, first shows a confirmation page listing what will be permanently removed (the account and its related rows), and only the Yes button erases via `hard_delete()`.
- [x] A non-superuser cannot erase, even by posting the form directly.
- [x] Erasing does not call Stripe again for an already-cancelled subscription, or the call is harmless; checked and tested.
- [x] Tests cover each of these.

## Updates

### 2026-12-15

The owner ruled both questions:

- **Erase: yes, in the admin.** Build the "Deleted accounts" admin (proxy model over `User.objects.deleted_only()`, read-only) with an Erase action that calls `User.hard_delete()`, for superusers only. No management command is needed.
- **Restore: yes.** A Restore action on the same page. The existing `User.restore()` (apps/users/models.py) clears `is_deleted` and `deleted_at` and sets `is_active`, but leaves `deletion_reason` set; clear it too. The anonymised email and name cannot come back, so the restored person sets a new email.

Further rulings the same day:

- **Erase shows a confirmation page first**, like Django's own delete: it lists what will be permanently removed, with a Yes button.
- **Only superusers can erase** (`request.user.is_superuser`), not a grantable permission; one can be added later. This replaces "its own permission" above.

Still to check while building: what `hard_delete()` does with Stripe (the `pre_delete` receiver in `apps/billing/apps.py` cancels the subscription, which should already be cancelled by the soft delete).

The `status` and `human_led` fields are left for the owner to change, or for `/todo-fast` to be named on this file.

Later the same day the owner named this todo to `/todo-fast`, lifting the gate for that run, and agreed the six criteria added above.

Stripe, checked: `soft_delete()` cancels the subscription and deletes the `Subscription` row, so on erase the billing `pre_delete` receiver finds no row and makes no Stripe call (`test_erase_does_not_call_stripe_again`). Erase calls `hard_delete()` on a plain `User`, so that receiver, connected for `sender=User`, still runs.
