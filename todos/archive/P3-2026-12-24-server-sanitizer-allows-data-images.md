---
title: "The API still sends data: images in rich text"
status: done
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [backend, security]
---

# The API still sends data: images in rich text

## Summary

React now drops `data:` images from stored HTML, but the API still sends them, so any other reader of the API gets them.

## Background

`ALLOWED_PROTOCOLS` in `apps/api/content_serializers/common.py` adds `data` to bleach's list, and `apps/api/tests/test_rich_text_iframes.py` has a test that a `data:` image passes. An SVG in a `data:` image can draw a fake form, which is why the React side stopped accepting them. Wagtail serves its own images from real addresses.

## Acceptance Criteria

- [x] `sanitize_rich_text` drops a `data:` address from an image and from a link, in any letter case and with leading spaces; tests cover these
- [x] Ordinary `https:` and `/media/` images and the allowed video players still pass
- [x] The old test is replaced, not only deleted

## Implementation Notes

Files: `apps/api/content_serializers/common.py`, `apps/api/tests/test_rich_text_iframes.py`. First look for stored `data:` images in `content/` and the seed commands, and name any in the pull request. Sanitising changes get the review pass.

## Scope Contract

- **Files in scope:** the two files above
- No other protocol, tag or attribute changes

## Dependencies

- `todos/P2-2026-12-16-frontend-sanitize-and-redirect-hardening.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
- Done. No `data:` image or link is stored in `content/`, the seed commands or the development database, so no caller relied on one.
- The review found rich text that `apps/api/views/wagtail.py` sends without `sanitize_rich_text` at all, such as a course's `detailed_description` and an exercise's `description`. A `data:` address in those still goes out. They are outside this todo's scope, so they were left.
