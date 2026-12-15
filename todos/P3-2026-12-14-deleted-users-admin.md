---
title: "Let staff find, restore or erase a soft-deleted account"
status: blocked
priority: low
created: 2026-12-14
updated: 2026-12-14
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

- [ ] A soft-deleted account can be found by staff.
- [ ] Whatever the owner chooses for restore and erase works and is tested.
