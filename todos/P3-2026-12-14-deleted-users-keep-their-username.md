---
title: "A soft-deleted account still shows its username"
status: backlog
priority: low
created: 2026-12-14
updated: 2026-12-14
labels: [gdpr, users, privacy]
---

# A soft-deleted account still shows its username

## Problem

`User.anonymize_personal_data()` (`apps/users/models.py`) clears the email, names, bio, avatar and links but keeps `username`, and a username often names the person (`john.smith.1987`). Since the admins' delete became a soft delete, the account's rows stay, and anything that shows an author by username (forum topics and posts from `wagtail_forum`, the API's user fields) keeps showing it.

Found by the `/code-review` pass on branch `fix/hide-instructor-email-admin-soft-delete`, 2026-12-14. Pre-existing in `soft_delete`, made reachable by that branch.

## Proposed Solution

- In `anonymize_personal_data`, set `username` to `deleted_user_<pk>`.
- Check first how this meets PR #175's rule that a soft-deleted account's identifiers stay taken (`apps/users/login_lockout.identifiers_in_use` counts `all_with_deleted()`): renaming frees the old username for a new sign-up. Decide whether that is wanted, or keep the old name in a hashed column that `identifiers_in_use` also checks.
- Check what the forum shows for a deleted author; it may already prefer a display name.

## Acceptance Criteria

- [ ] A soft-deleted account's old username appears nowhere a visitor can see.
- [ ] The choice about the old username staying taken is recorded and tested.
