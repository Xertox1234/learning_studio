---
title: "Billing: three refund cases that change access wrongly"
status: done
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [backend, billing]
---

# Billing: three refund cases that change access wrongly

## Summary

Three rare combinations of refunds and subscriptions end paid access too early or leave it running too long.

## Background

All read from the code in `apps/billing/`, none reproduced:

1. A cancelled subscription still has paid time and the customer starts a newer one. The user has one `Subscription` row, so refunding the newer one in full also ends the older paid time (`sync.py`, `cut_revoked_access`).
2. One invoice was settled by several payments. A full refund or lost dispute of one of them ends the whole period, and a won dispute on one gives it back even if another was lost (`views.py`, `_is_taken_back` looks at one charge).
3. A renewal is never paid and the subscription is then cancelled. `cut_revoked_access` knows only `past_due` and `unpaid`, so refunding another, longer period can leave access until the unpaid renewal's end.

## Acceptance Criteria

- [x] Each case has a test that fails on the current code; a case that turns out not to happen is said so in the pull request, with the test that shows it
- [x] Case 1: refunding the newer subscription leaves the older paid time in place
- [x] Case 2: the period ends only when no paid money is left for the invoice, and comes back only when that is no longer so
- [x] Case 3: an unpaid renewal never keeps access alive
- [x] The existing billing tests pass unchanged

## Implementation Notes

Files: `apps/billing/sync.py`, `apps/billing/views.py`, `apps/billing/gateway.py`, `apps/billing/models.py`, tests in `apps/billing/tests/`. Follow the policy in `sync.py`'s module docstring: a full refund or lost dispute ends the period, a partial refund does not. Do not call Stripe inside a transaction. `PaidPeriod` holds one row per subscription and period and may be the place for case 1. A migration here must follow `billing/0002`.

## Scope Contract

- **Files in scope:** `apps/billing/`
- No change to the refund policy, and no change to account deletion

## Dependencies

- `todos/P2-2026-12-16-billing-transactions-and-revocation.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
- All three cases happened: each has a test in `apps/billing/tests/test_revocation.py` that failed on the code before the change.
- Case 1 has its own table, `SubscriptionAccess`, one row per Stripe subscription. `PaidPeriod` could not hold it: an existing test creates the row for a period that was just granted.
- Left as they were, because the docstring of `sync.py` does not settle them: a failed renewal with no refund still leaves access until the renewal's end (a sync never shortens the date), and so does refunding a period that ends before that renewal does.
