---
title: "Billing: network calls out of transactions; revocation must revoke"
status: done
priority: medium
created: 2026-12-16
updated: 2026-12-23
labels: [backend, billing]
---

# Billing: network calls out of transactions; revocation must revoke

## Summary

Stripe HTTP calls run inside DB transactions holding user-row locks, and `subscribed_until` can only ever grow — so a fraud cancellation or refund can't take AI access away early.

## Background

From the December 2026 code audit. Checkout takes `select_for_update` on the user (`apps/billing/views.py` ~:213) then calls `list_live_subscriptions`, `expire_open_checkout_sessions` and `create_checkout_session` inside the same `atomic()`; the webhook wraps `gateway.retrieve_subscription` in its transaction (~:75). Slow Stripe responses hold locks + pooled connections for the round trip. Separately, `apps/billing/sync.py` (~:49) sets `max(existing, period_end)` and `HANDLED_EVENTS` (~:38) has no refund/dispute events, so Stripe-side revocation leaves AI access running to the old period end (protecting staff-granted dates is the intent, pinned by tests — revocation needs a distinguishable path). Also: webhook events for unknown/deleted users are consumed permanently (200 + event row saved, ~:99) and daily sync can't recover them (iterates existing `Subscription` rows only). And there is no test that two simultaneous checkouts can't both create live subscriptions.

## Acceptance Criteria

- [ ] Stripe gateway calls happen outside DB transactions (gather first, then lock + write), with the concurrent-checkout behaviour proven by a test
- [x] An explicit revoke path exists (refund/dispute events handled, or a staff action) that can shorten `subscribed_until` — without breaking the staff-grant protection tests; the intended policy is stated in code comments/docstring
- [x] Webhook events for unknown users are not silently consumed (non-200 so Stripe retries, or a recoverable record), decided and tested

## Implementation Notes

Files: `apps/billing/views.py`, `apps/billing/sync.py`, `apps/billing/gateway.py` (read-only reference), `apps/billing/tests/**`. Preserve the existing idempotency design (event row inside the transaction so failures roll back for Stripe retry) — moving network out must not weaken it; re-read fresh subscription state after the call as now. The revoke semantics are a policy call: keep "never shorten" as the automatic-sync default and add revocation as an explicit event-driven exception.

## Scope Contract

- **Files in scope:** `apps/billing/**`
- Price allowlist, checkout/portal responses unchanged.

## Dependencies

None.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium/Low findings, billing).

### 2026-12-23

- Criterion 1 not met: checkout, checkout confirm, the webhook and the daily sync now call Stripe with no transaction open, and concurrent checkout is tested. Account deletion still cancels the subscription inside `User.soft_delete()`'s transaction (and Django's own delete transaction), on purpose, so that a Stripe error keeps the account. That code is in `apps/users/models.py`, outside the Scope Contract.
- Revocation: a full refund, or a dispute that withdraws the money and is not won, ends the period that payment was for. The policy is in the docstring of `apps/billing/sync.py`.
- Unknown users: a live subscription with no user gets a 404 and no event row, so Stripe retries. An ended one is accepted, because deleting an account always sends one.
- The Stripe webhook endpoint must also send `charge.refunded`, `charge.dispute.funds_withdrawn` and `charge.dispute.funds_reinstated`.
