---
title: "Legacy usernames that equal another account's email cannot sign in by username"
status: blocked
priority: low
created: 2026-12-13
updated: 2026-12-13
labels: [auth]
blocked_reason: "Owner decides: rename such usernames, or match the known user by pk on reauthentication"
human_led: true
---

# Legacy usernames that equal another account's email cannot sign in by username

## Problem

Since PR #175 the sign-in backend refuses outright, instead of letting Django's plain `ModelBackend` retry by exact username. `find_account` prefers an email match. So if legacy account A has the username `x@y.com` and account B has the email `x@y.com`:

- A cannot sign in by that username: the password is checked against B and fails, and the failure counts towards B's lockout.
- allauth's `reauthenticate()` (before changing email or password at `/accounts/`) passes `username=user.username`, so A fails reauthentication too.
- A related gap: `/accounts/email/` can add an address to account B equal to A's "@" username, creating this state after sign-up.

New usernames can no longer contain "@" (PR #175), so only accounts made earlier, or by staff with `createsuperuser`, can be like A. There is no live server, so possibly none exist.

Found by the `/code-review` pass on PR #175, 2026-12-13.

## Options

1. A data migration or command that lists "@" usernames and renames them (owner chooses the new names).
2. On reauthentication, when the user is already known, match by pk instead of `find_account`.
3. Refuse an added email address that equals another account's username (`apps/users/adapters.py`).

## Acceptance Criteria

- [ ] The owner has chosen among the options.
- [ ] A test with accounts A and B as above shows A can sign in (or reauthenticate) after the fix, and B's lockout is not charged.
