---
title: "Frontend hardening: rich-mode form controls, billing redirect, fail-open URL helper"
status: done
priority: medium
created: 2026-12-16
updated: 2026-12-24
labels: [frontend, security]
---

# Frontend hardening: rich-mode form controls, billing redirect, fail-open URL helper

## Summary

CMS rich HTML may contain fake form controls, the billing flow redirects to whatever URL the API returns, and the exported URL validator passes anything it doesn't recognise.

## Background

From the December 2026 code audit (a security change: gets the review pass however small, per `CLAUDE.md`). (1) All `dangerouslySetInnerHTML` sinks correctly sanitize, but `RICH_CONFIG` is just `DEFAULT_CONFIG` (`frontend/src/utils/sanitize.js` ~:65), allowing `input`/`button` + `type/value/disabled/tabindex` (~:17) and `data:`-URL SVG images — a lower-privilege Wagtail author could embed pixel-convincing fake login/payment controls in trusted lesson pages. Nothing in lesson/blog content needs form controls. (2) `frontend/src/services/billing.ts` (~:56) accepts any string `url` from checkout/portal and `SubscribePage.tsx` (~:77) `window.location.assign`s it with no allowlist — a backend/config fault becomes an open redirect off the payment page. (3) `isSafeURL`/`sanitizeURL` (`sanitize.js` ~:193) are a 5-scheme blocklist that passes everything else (including control-character-obfuscated schemes), have zero callers, and CMS `href`s (`WagtailLessonPage.jsx` ~:85, ~:555) render unvalidated — currently mitigated only by React's own `javascript:` rewriting.

## Acceptance Criteria

- [x] Rich/default sanitize configs drop form controls (`input`, `button`, `form`, related attrs) and either drop or explicitly justify `data:` images; `sanitize.test.js` pins the new behaviour and existing content rendering is unaffected
- [x] Checkout/portal redirects are refused unless the URL is https on an expected Stripe host; a test covers the refusal
- [x] `isSafeURL`/`sanitizeURL` become allowlist-based (http/https/mailto/relative) or are deleted; CMS-supplied hrefs pass through them
- [x] One review pass on the diff (security change, per `CLAUDE.md`)

## Implementation Notes

Files: `frontend/src/utils/sanitize.js` + test, `frontend/src/services/billing.ts`, `frontend/src/pages/SubscribePage.tsx`, `frontend/src/pages/WagtailLessonPage.jsx`. Check `apps/blog/sanitization.py` for the server-side counterpart policies to avoid drift between the two sanitizers (the embed-block divergence is tracked in the P3 serving todo).

## Scope Contract

- **Files in scope:** the five files above + tests
- Forum copy `frontend/src/forum/` keeps its own `createSafeMarkup` (upstream parity) — untouched.

## Dependencies

None.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium/Low findings, frontend core).

### 2026-12-24

- Done. `tel:` links are now refused by `isSafeURL`, as the criterion's list leaves it out; links inside rich HTML still allow it.
- The review found one difference left between the two sanitizers: the server's `sanitize_rich_text` (`apps/api/content_serializers/common.py`) still lets `data:` image URLs through, and `apps/api/tests/test_rich_text_iframes.py` pins that. The React side drops them before they are shown. The server file is outside this todo's scope, so it was left.
