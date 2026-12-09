# Payments: subscribe with Stripe

Status: draft for owner review, 2026-12-09.

## Intent

Since PR #132, a learner whose 3-day trial has ended loses the AI tutor on paid courses. They get an upgrade banner, an in-app note and an email that all say "subscribe", but there is nowhere to subscribe. This adds that: a learner pays through Stripe, and the AI comes back.

The app already decides AI access from one field, `User.subscribed_until` (`apps/users/access.py`, `can_use_ai`). Payments only have to keep that field right. The tutor, the banner, the note and the emails then follow on their own.

## Owner decisions (2026-12-09)

- Provider: **Stripe**. The owner is the seller and handles sales tax.
- Build: **Stripe-hosted Checkout, Stripe's customer billing portal, and webhooks** (approach 1 below).

## Proposals the owner saw and did not correct

These were put to the owner as my proposals before the approach was chosen. They were not explicitly approved, so they are confirmed again on review.

- **No card at sign-up.** The trial stays as it is today.
- **Subscribing during the trial is not charged until the trial ends.** Checkout sets the Stripe subscription's `trial_end` to the learner's own trial end (`date_joined` + 3 days), but only when that is at least 48 hours away (Stripe's minimum). Otherwise the charge happens now. A learner who has already had a subscription never gets a second trial.
- **Renews automatically and can be cancelled at any time.** Cancelling takes effect at the end of the paid period. Until then the AI stays on.
- **Plans come from Stripe.** Settings name the Stripe Price IDs that are on offer, for example a monthly and a yearly price. The subscribe page shows each price's amount and interval as Stripe returns it. No price is ever written in our code or copy.

## Goals

1. A signed-in learner can open `/subscribe`, choose a plan, pay on Stripe's page and come back with the AI on.
2. `subscribed_until` follows Stripe:
   - after a successful payment, it is the end of the paid period;
   - on renewal, it moves forward;
   - on cancellation, it stays at the period end;
   - after a failed renewal, Stripe retries; once Stripe gives up and ends the subscription, nothing extends the date, so AI access lapses at the current period end.
3. A subscriber can manage billing (cancel, change card, invoices) from a "Manage billing" link that opens Stripe's portal.
4. The banner, the in-app upgrade note and the two emails link to `/subscribe`.
5. Nothing breaks without Stripe keys:
   - the subscribe page says payments are not set up yet;
   - the API answers 503;
   - the tests mock Stripe.

## Non-goals

- Our own card form (approach 2). Coupons and promo codes, team or seat plans, refunds from inside the app (the owner uses the Stripe dashboard), and proration UI (the portal handles plan switches).
- Gating course work behind the subscription. The owner said in December that course work needs a subscription after the trial. Today only the AI is gated, and this spec keeps it that way. It is a separate change for later.
- Sales tax calculation. Stripe Tax can be switched on in the dashboard later with no code change; we pass `automatic_tax` only if a setting says so.

## Anti-goals

- Card data never touches our server.
- `subscribed_until` is never set from the browser's redirect alone. It is set only from what Stripe says: a webhook, or a verified retrieve of the Checkout Session.
- No price, "no card needed" or "not charged when the trial ends" in any copy unless it comes from Stripe at runtime.
- No secret key or webhook secret in git, logs, chat, the frontend bundle or the API responses.

## Approaches considered

1. **Stripe Checkout, the billing portal and webhooks (chosen).** The least code. Card data stays on Stripe, which keeps us in the lightest PCI scope (SAQ A). The page looks like Stripe's, with the owner's logo and colours.
2. **Stripe Elements in our own page.** Fully on-brand, but roughly three times the work: errors, 3-D Secure and our own cancel screens. It can be done later on top of the same webhooks.
3. **Payment Links.** Almost no code, but payments are matched to accounts by the email the learner types, which breaks in practice. Rejected.

## Design

### Data

New app `apps/billing`, with a model `Subscription`, one row per user (OneToOne):

| Field | Holds |
|---|---|
| `user` | the account |
| `stripe_customer_id` | unique |
| `stripe_subscription_id` | unique, nullable |
| `status` | Stripe's status string: `trialing`, `active`, `past_due`, `canceled` and the others |
| `price_id` | the Stripe Price the learner is on |
| `current_period_end` | when the paid period ends |
| `cancel_at_period_end` | true once the learner has cancelled |
| `updated_at` | last change |

New model `StripeEvent`, holding `event_id` (unique) and `received_at`, for idempotency. A webhook event already stored is acknowledged with 200 and skipped.

`Subscription` also has `had_subscription` (bool), set the first time Stripe reports a subscription for this customer. An abandoned Checkout Session doesn't set it. It decides trial eligibility: a learner gets `trial_end` only while `had_subscription` is false. *(my call)*

`User.subscribed_until` stays the one field `can_use_ai` reads. A single function, `apply_subscription(sub)`, sets it. It only ever moves the date forward, so a date set by staff is never shortened *(my call)*:

- `active` or `trialing`, cancelled or not: `subscribed_until = max(existing, current_period_end)`;
- every other status leaves the date alone, so access runs to the end of the period already paid for. The other statuses are `past_due`, `unpaid`, `incomplete`, `incomplete_expired`, `paused` and `canceled`.
  - A first payment that is still `incomplete`, waiting on 3-D Secure, gives no access.
  - A subscription cancelled immediately from the dashboard keeps access to the period end. Staff can shorten the date by hand.

A daily `sync_subscriptions` command is the safety net if a webhook is missed. It retrieves each `Subscription` that has a Stripe ID, then runs `apply_subscription`. It goes next to the other daily commands in CLAUDE.md. *(my call)*

**Account deletion.** `User.anonymize` cancels the Stripe subscription immediately (no refund) before it rewrites the email, and deletes the `Subscription` row. **The owner confirms this on review.** The Stripe customer record and invoices stay in Stripe, as tax law requires. The privacy page says so.

Its help text is changed from "Payment code will set it" to "Set by billing from Stripe; staff may set it by hand for users without a subscription."

### Server endpoints (under `/api/v1/billing/`, all login-required except the webhook)

- `GET plans/` lists the configured prices from Stripe (`stripe.Price.retrieve` for each ID in `STRIPE_PRICE_IDS`, with the product name, amount, currency and interval). The list is cached for 10 minutes. Without keys it answers `503 {"configured": false}`.
- `POST checkout/` takes `{price_id}`. It rejects a price that is not in `STRIPE_PRICE_IDS` with 400, and a learner whose status is already `active` or `trialing` with 409 ("already subscribed; use Manage billing"). Otherwise it gets or creates the Stripe Customer (`metadata.user_id`, the account's email), then creates a Checkout Session:
  - `mode=subscription`;
  - `client_reference_id=user.pk`;
  - `subscription_data.metadata.user_id`;
  - `subscription_data.trial_end` only when the learner has their own trial left, as in the proposals above;
  - `success_url=<site>/subscribe/done?session_id={CHECKOUT_SESSION_ID}` and `cancel_url=<site>/subscribe`.

  It returns `{url}`, and the browser goes there. Rate limited.
- `POST checkout/confirm/` takes `{session_id}`. It retrieves the session from Stripe, checks that it belongs to this user (`client_reference_id`), and applies the subscription it contains. This makes `/subscribe/done` correct at once, even if the webhook is late. It never trusts anything except Stripe's reply.
- `POST portal/` creates a Billing Portal session for the user's customer, with return URL `<site>/subscribe`, and returns `{url}`. It answers 404 when the user has no customer.
- `GET status/` returns `{status, current_period_end, cancel_at_period_end, price_id}`, or `{status: null}`.
- `POST webhook/`:
  - is CSRF-exempt and needs no auth;
  - verifies the signature with `STRIPE_WEBHOOK_SECRET` and answers 400 when it is wrong;
  - skips events it has already stored;
  - handles `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted` and `invoice.paid`;
  - finds the user through the stored customer ID first, then through `metadata.user_id`;
  - retrieves the subscription fresh from Stripe rather than trusting the order events arrive in;
  - answers 200 to events it doesn't handle.

`<site>` comes from a new `FRONTEND_BASE_URL` setting. It defaults to `http://localhost:3000`, the Vite dev server. In production Django serves the React app at the site's own address, so the setting is that address *(my call)*.

**Double clicks and races** *(my call)*:
- `checkout/` locks the user's row (`select_for_update`) while it gets or creates the customer.
- It passes Stripe an idempotency key made of the user, the price and the current minute, so a double click returns the same session.
- The rate limit is per user.

**Who can open `/subscribe`:** any signed-in user, staff included, under the same rules. Guests are sent to log in, as `ProtectedRoute` already does. *(my call)*

Prices are shown exactly as Stripe gives them, with no tax added, while `STRIPE_AUTOMATIC_TAX` is off. The plans cache is not cleared by hand; changes appear within 10 minutes. *(my call)*

### Settings (`.env`, never committed)

| Setting | What it is |
|---|---|
| `STRIPE_SECRET_KEY` | test key in development |
| `STRIPE_WEBHOOK_SECRET` | the webhook signing secret |
| `STRIPE_PRICE_IDS` | a comma-separated list of Price IDs |
| `STRIPE_AUTOMATIC_TAX` | `False` by default |
| `FRONTEND_BASE_URL` | the site's address for return links |

A system check warns, and does not fail, when one key is set without the other.

### Frontend

- **`/subscribe`**, signed in only:
  - **Without a subscription:** a plan card per configured price, showing the name, the amount and interval as Stripe formats them, and a "Subscribe" button. The button calls `checkout/`, then sets `window.location` to the returned URL.
  - **When subscribed:** the status ("Your subscription renews on …", or "ends on …" when cancelled) and a "Manage billing" button, which calls `portal/`.
  - **Without keys:** "Subscriptions are not open yet."
- **`/subscribe/done`:** calls `checkout/confirm/`, refreshes the user (so `can_use_ai` flips), and says "You're subscribed. The AI tutor is back." with a link to the courses page. If it fails, it says the payment is still being confirmed and the page will update, and it retries `status/` a few times.
- **The banner and the in-app upgrade note** get a "Subscribe" link to `/subscribe`. The in-app note is the tutor panel's footer line. `UPGRADE_NOTE`'s wording stays.
- **The two emails** end with a line: "Subscribe: <site>/subscribe".
- **The account menu** in the navbar gets "Subscription", linking to `/subscribe`, for signed-in users.
- **Look:** `/subscribe` follows DESIGN.md: flat cards and the existing tokens. It is a small Operate-mode page, so it needs no canvas boards. Impeccable `critique` and `polish` run after the build.

### Copy rules

- Amounts come from Stripe at runtime.
- No "no card needed".
- The renewal is stated plainly next to the button: "Renews automatically. Cancel any time from Manage billing."
- The terms page's line about subscriptions gets one added sentence naming Stripe as the payment processor. The privacy page gets one line saying Stripe receives the email and the payment details.

## Testing

- **The webhook:**
  - a bad signature gets 400;
  - an event delivered twice is applied once;
  - each handled event type sets `subscribed_until` as the table above says;
  - an unknown customer is logged and gets 200;
  - events arriving out of order end in the state Stripe holds, because the subscription is retrieved fresh.
- **Checkout:**
  - a price not in the list gets 400;
  - an already-subscribed learner gets 409;
  - `trial_end` is set only when at least 48 hours of the learner's own trial remain and they have never subscribed before;
  - the customer is reused on a second call.
- **Confirm:** a session belonging to another user is refused; a paid session flips `can_use_ai`, but an `incomplete` one does not.
- **Dates and the rest:**
  - a date set by staff is never shortened;
  - `had_subscription` blocks a second trial, but an abandoned Checkout Session doesn't count;
  - `sync_subscriptions` brings a row up to Stripe's state;
  - `anonymize` cancels the Stripe subscription immediately and removes the row.
- **Without keys:** every endpoint answers 503 and the subscribe page shows its message.
- **The rest:**
  - the frontend tests (Vitest) cover the subscribe page, the done page, and the banner and note links;
  - Stripe is mocked at the `stripe` module boundary, and the tests never call the network;
  - Stripe test mode end to end: before merging, a documented manual run with the Stripe CLI (`stripe listen --forward-to localhost:8000/api/v1/billing/webhook/`). The owner runs it, because it needs their test keys.

## What only the owner can do

1. Create the Stripe account, or use an existing one.
2. Create the product and its prices in test mode.
3. Put the test secret key, the webhook secret and the Price IDs in `.env`.
4. Set up the branding and the billing portal settings in the Stripe dashboard.
5. Before taking real payments: switch to live keys, register the live webhook URL (`<site>/api/v1/billing/webhook/`, which must be reachable from the internet), and schedule `sync_subscriptions` daily.

## Left to the builder

- File layout inside `apps/billing`, the serializers, and the exact cache mechanism.
- The rate-limit rates, which follow the existing `@ratelimit` uses.
- The exact layout of the subscribe page, which must stay inside DESIGN.md.
