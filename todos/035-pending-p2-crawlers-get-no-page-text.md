---
status: pending
priority: p2
issue_id: "035"
tags: [seo, frontend, blog, wagtail, routing]
dependencies: []
---

# Crawlers and link previews get the same text for every address

## Problem Statement

Since PR 126 Django serves the React app at `/`, `/blog/` and every blog post (before that, Wagtail's own templates answered there with the post's title and text in the HTML). The React app's page is an empty shell: one `<title>` ("Learning Studio"), one description and a `<div id="root">`. A program that does not run JavaScript, which is every link-preview bot (Slack, iMessage, X, Facebook, LinkedIn) and some search crawlers, sees that shell.

So a blog post shared in a chat shows "Learning Studio" and the site's general description, not the post's title, intro or picture. Search engines that do run JavaScript are slower to index such pages.

**Category**: Product gap (search and sharing)
**Severity**: Medium (P2). Nothing is broken for a person in a browser.

Found on 2026-12-08 while checking PR 126.

## What exists today

- `frontend/index.html` carries a static description and Open Graph tags (added 2026-12-08). They are the same for every address.
- `apps/frontend/views.py`: `built_react_app()` returns the built `index.html` unchanged; `_app_or_wagtail` (used for `/` and `/blog/...`) falls back to Wagtail only when there is no build.
- `frontend/src/pages/WagtailCourseDetailPage.jsx` sets `document.title` and the description in the browser, and `LegalPage.tsx` sets the title. No other page does. That helps tabs and JavaScript-running crawlers only.
- `BlogPage` has `title`, `seo_title`, `search_description`, `intro` and `featured_image`.

## Proposed Solution

Two steps, the first small.

1. **Per-page head tags from Django.** In `blog_view`, look up the live, public `BlogPage` for the address and put its title, description (`search_description`, else `intro`) and picture into the shell's `<title>`, `meta description` and `og:` tags before sending it. Do the same for a course at `/courses/<slug>` through the 404 middleware. Every value comes from the CMS, so escape each one (`django.utils.html.escape`) and never build the tags by string formatting without it. The CSP needs no change: these are tags, not scripts.
2. **Body text for crawlers (larger, optional).** Either pre-render the public pages at build time or put a plain-HTML copy of the post inside `<div id="root">` that React replaces on load. Decide only if step 1 is not enough.

Also give the other public React pages a `document.title` of their own (courses list, blog list, a blog post, the forum), since every tab now reads "Learning Studio".

## Rules that apply

- A change that writes CMS text into HTML is HTML handling: it gets the review pass however small (CLAUDE.md).
- `BuiltAppTestCase` in `apps/frontend/tests.py` uses a stand-in `index.html` with no `<title>`; the stand-in needs one before a test can check the swap.
- Settle the sample post's wording first (`create_wagtail_site`): its intro would otherwise be what a shared link shows.
