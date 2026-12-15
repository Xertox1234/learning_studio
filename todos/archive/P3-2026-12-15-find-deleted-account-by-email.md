---
title: "Staff cannot find a deleted account by the person's email"
status: done
priority: low
created: 2026-12-15
updated: 2026-12-15
labels: [admin, gdpr, users]
blocked_reason: "Owner decides whether a hash of the original email may be kept after a soft delete"
human_led: true
---

# Staff cannot find a deleted account by the person's email

## Summary

Someone asking for their account to be erased or restored gives their email address, but the "Deleted accounts" admin page cannot find an account by it: the stored address was anonymised to `deleted_user_<id>@deleted.local`.

## Background

`User.anonymize_personal_data()` (`apps/users/models.py`) replaces the email on soft delete, and `soft_delete()` deletes allauth's `EmailAddress` rows as well, so no copy of the address remains. `DeletedUserAdmin.search_fields` (`apps/users/admin.py`) includes `email`, which only matches the anonymised form. Today staff can search by username, or by `deleted_user_<id>` when they know the id. Found by the `/code-review` pass on PR #182 (2026-12-15) and left as a decision.

If `P3-2026-12-14-deleted-users-keep-their-username.md` is done, the username goes too, and staff would have no way left to find a deleted account from what the person tells them.

**Decision for the owner:** may the app keep a one-way hash of the email after a soft delete, only so staff can find the account?

- **Recommended: yes.** At soft delete, store an HMAC of the normalised (lower-cased, trimmed) email, keyed with `SECRET_KEY` so the list cannot be checked against a guessed address without the key. The Deleted accounts page gets a "Find by email" search that hashes what staff type and matches it. Erase removes the hash with the row. A hash of an email is still personal data under GDPR, kept only for this purpose.
- Or: keep nothing. Drop `email` from `search_fields`, and add a note on the page that only username search works.

## Acceptance Criteria

- [x] The owner's answer is recorded under `## Updates`, with its date.
- [x] If yes: on the Deleted accounts page, searching a soft-deleted account's original email (in any letter case) finds it, and a different address finds nothing (tests in `apps/users/tests/test_deleted_accounts_admin.py`).
- [x] If yes: the stored value is not the email in clear text or a plain unkeyed hash (test).
- n/a (the answer was yes) — If no: `email` is gone from `DeletedUserAdmin.search_fields`, and the page says that search matches usernames only.
- [x] `manage.py makemigrations --check` passes and the backend tests pass.

## Implementation Notes

- `apps/users/models.py`: `User.soft_delete()`, `User.anonymize_personal_data()`, and a new field if the answer is yes (migration with `makemigrations users`).
- `apps/users/admin.py`: `DeletedUserAdmin` (`search_fields`, or `get_search_results` to hash the term).
- Use `hmac` with `hashlib.sha256` and `settings.SECRET_KEY`, or Django's `salted_hmac`; rotating `SECRET_KEY` would make old hashes unfindable, which is acceptable and should be said in a comment.
- This touches personal data handling, so it gets the `/code-review` pass.

## Scope Contract

- **Files in scope:** `apps/users/models.py`, `apps/users/admin.py`, `apps/users/migrations/`, `apps/users/tests/`
- No change to how live accounts are searched in the Users admin.

## Dependencies

- `P3-2026-12-14-deleted-users-admin.md` (PR #182, which adds the Deleted accounts page)

## Updates

### 2026-12-15

- Created from a deferred `/code-review` finding on PR #182.
- **Owner's decision (2026-12-15, in a `/todo-fast` session): yes.** A keyed hash (HMAC with `SECRET_KEY`) of the normalised email may be kept after a soft delete, only so staff can find the account on the Deleted accounts page. Erase removes it with the row.
- Done: `deleted_email_hash` (migration 0015) holds `deleted_email_digest()`, an HMAC-SHA256 under `SECRET_KEY` of the trimmed, lower-cased address, set by `soft_delete()` before anonymising. The Deleted accounts search hashes each address in the search box and also tries `SECRET_KEY_FALLBACKS`. Restore keeps the hash, so a second delete (address still the placeholder) stays findable; a later delete with a new real address replaces it. Accounts deleted before this change have no hash; the page's search help says so.
