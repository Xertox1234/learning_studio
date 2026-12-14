---
title: "Make usernames and emails unique ignoring case in the database"
status: backlog
priority: low
created: 2026-12-13
updated: 2026-12-13
labels: [auth, data-integrity, migration]
---

# Make usernames and emails unique ignoring case in the database

## Problem

Sign-in (`apps/users/login_lockout.find_account`) matches an identifier against usernames and emails ignoring case, and PR #175 makes both sign-up paths refuse a clash (`identifiers_in_use`, `email_is_a_username`). That refusal is a check before the insert, with no lock between them, and the database's unique indexes compare case exactly. Two requests registering "Bob" and "bob" at the same moment both pass the check and both rows are saved. Sign-in by "bob" then always picks the lower pk, so the other account cannot sign in by username, and its failures lock the wrong account.

Found by the `/code-review` pass on PR #175, 2026-12-13.

## Proposed Solution

- Add functional unique constraints on `Lower("username")` and `Lower("email")` to `User` (`apps/users/models.py`), with a migration that first reports any existing case clashes (there should be none: no live server).
- In `apps/api/auth_views.register`, catch the `IntegrityError` and answer the same generic 400 as a clash.
- Cross-field (one account's email equal to another's username) cannot be a single index; the check stays for that, and new usernames cannot contain "@".

## Acceptance Criteria

- [ ] Migration adds both constraints; `makemigrations --check` is clean.
- [ ] A test saving "Bob" next to "bob" raises `IntegrityError`.
- [ ] The register view turns that into a 400 with the generic message (test with the check patched out).
- [ ] Backend tests, `mypy` and `pre-commit run --all-files` pass; one `/code-review` pass (authentication).
