---
title: "The old shell's link prefetcher throws on every relative link"
status: blocked
priority: low
created: 2026-12-09
updated: 2026-12-13
labels: [legacy, javascript, bootstrap-shell]
legacy_id: "040"
blocked_reason: "The Bootstrap shell is not the product UI; parked until the template redesign removes the script"
human_led: true
---

# The old shell's link prefetcher throws on every relative link

## Checked 2026-12-13

Still true; parked under the standing rule (skip Bootstrap-only fixes unless asked). Not for a sweep.

- `static/js/smart-prefetch.js` has the same one-argument `new URL(url)` at line 305 (`.pathname`) as at line 364 (`.origin`), so a fix must cover both.
- The old templates are being redesigned, which may remove the script altogether. Recommendation: close when the redesign drops `templates/base/base.html`, or fix both lines if the owner asks.

## Problem Statement

On a page that uses the old Bootstrap shell (the allauth pages such as `/accounts/password/reset/`), the browser console shows `Uncaught TypeError: Failed to construct 'URL': Invalid URL` from `static/js/smart-prefetch.js`. Nothing visible breaks; the prefetch it was about to queue does not happen.

**Category**: Bug (old shell only)
**Severity**: Low (P3). The React app does not load this script.

Found on 2026-12-09 during a browser check of the old templates. Whether it is older than that day's template changes was not checked; the navbar had relative links (`/courses`) before them too.

## What exists today

- `static/js/smart-prefetch.js` line 364, in `shouldPrefetch`: `new URL(url).origin`. `new URL` with one argument throws for a relative address such as `/courses`.
- The comment above it says "Don't prefetch same origin" while the code returns false for a different origin.

## Proposed Solution

Either pass a base, `new URL(url, window.location.href)`, or stop loading the script from `templates/base/base.html` along with the other "just-in-time loading" scripts if nobody wants them.

## Rules that apply

- The Bootstrap shell is not the product UI; the owner's standing rule is to skip Bootstrap-only fixes unless asked.
