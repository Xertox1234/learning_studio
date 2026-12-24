---
title: "Videos added inside blog text do not show"
status: blocked
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [frontend, content, security]
blocked_reason: "Owner decides whether videos in text are shown or the editor button goes"
human_led: true
---

# Videos added inside blog text do not show

## Summary

An editor can add a video inside a blog paragraph, but React removes the player, so readers see nothing.

## Background

The server's `sanitize_rich_text` (`apps/api/content_serializers/common.py`) lets an `iframe` through for YouTube and Vimeo. `frontend/src/utils/sanitize.js` has no `iframe` in its allowed tags. Checked on 2026-12-24: `sanitizeHTML` in rich mode turns a paragraph followed by a YouTube player into the paragraph alone. The separate embed block was removed in December 2026 because showing it would have put raw embed code into the app's pages; this is the other way to add a video.

## Acceptance Criteria

- [ ] The owner has chosen: show videos from the server's allowed hosts, or take the embed button out of the rich text editor
- [ ] If shown: React lets an `iframe` through only for the same hosts as the server, with tests for a foreign host, `http:` and `data:` addresses, and the player has a title
- [ ] If removed: the button is gone from the editor and existing videos in text are turned into links, not lost

## Implementation Notes

Files: `frontend/src/utils/sanitize.js`, `apps/api/content_serializers/common.py`, `apps/blog/models.py`. A change to HTML sanitising gets the review pass however small. Lesson text uses the same sanitizer, so the choice covers lessons too. Check the production content security policy's `frame-src` as well.

## Scope Contract

- **Files in scope:** the files above and their tests
- Never allow an `iframe` from any host

## Dependencies

- `todos/P2-2026-12-16-frontend-sanitize-and-redirect-hardening.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
