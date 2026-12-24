---
title: "A soft-deleted account still shows its username"
status: done
priority: low
created: 2026-12-14
updated: 2026-12-24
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
- [x] The choice about the old username staying taken is recorded and tested.

## Updates

### 2026-12-24

- **Choice, for the owner to check: a deleted account's old username may be taken again.** The old email already may be: the stored address is a placeholder, and its keyed hash exists only so staff can find the account. PR #175 kept the username taken because the row still held it, which gave a 500 at sign-up or a second "alice" after a restore; a renamed row does neither. Tested in `apps/api/tests/test_signup_identifiers.py` and `apps/users/tests/test_deleted_username.py`.
- Not chosen: a keyed-hash column that both sign-ups check. It keeps personal data about a deleted person for good, needs a new column and checks in two places, and changing `SECRET_KEY` would free the names anyway.
- The new name is `deleted_user_` and 16 random hex digits, not the account's id: `deleted_user_57` could be registered beforehand, and account 57 could then not be deleted.
- The forum shows a profile's own display name before the username, and that may be the username, so it is cleared too. Migration 0018 does both for accounts deleted earlier.
- The admins' own history of a delete still names the old username. Only staff see it.
- Criterion 1 needs a person: every place that names the account (forum authors, API user fields) no longer shows the old username, but text that people typed, such as an `@name` in a forum post, is left as written. Decide whether that is acceptable.
