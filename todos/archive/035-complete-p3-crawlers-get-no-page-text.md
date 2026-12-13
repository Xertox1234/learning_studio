---
status: complete
priority: p3
issue_id: "035"
tags: [seo, frontend, blog, wagtail, routing]
dependencies: []
---

# Crawlers and link previews get the same text for every address

## Checked 2026-12-13

Closed. Steps 1 and 2 shipped on 2026-12-09 and 2026-12-11. The one point left, the forum's tab title, cannot be done in this repository: `frontend/src/forum/` is an upstream copy, so the title belongs in `plant_id_community` and arrives here with a re-copy. The body below says P2 in one place; the todo was filed and stayed p3.

## Problem Statement

Since PR 126 Django serves the React app at `/`, `/blog/` and every blog post (before that, Wagtail's own templates answered there with the post's title and text in the HTML). The React app's page is an empty shell: one `<title>` ("Learning Studio"), one description and a `<div id="root">`. A program that does not run JavaScript, which is every link-preview bot (Slack, iMessage, X, Facebook, LinkedIn) and some search crawlers, sees that shell.

So a blog post shared in a chat shows "Learning Studio" and the site's general description, not the post's title, intro or picture. Search engines that do run JavaScript are slower to index such pages.

**Category**: Product gap (search and sharing)
**Severity**: Medium (P2). Nothing is broken for a person in a browser.

Found on 2026-12-08 while checking PR 126.

## What exists today

- `frontend/index.html` carries a static description and Open Graph tags (added 2026-12-08). They are the same for every address.
- `apps/frontend/views.py`: `built_react_app()` returns the built `index.html` unchanged; `_app_or_wagtail` (used for `/` and `/blog/...`) falls back to Wagtail only when there is no build.
- `frontend/src/pages/WagtailCourseDetailPage.jsx` sets `document.title` and the description in the browser, and `LegalPage.tsx` sets the title. No other page did when this was written (see "Done" below). That helps tabs and JavaScript-running crawlers only.
- `BlogPage` has `title`, `seo_title`, `search_description`, `intro` and `featured_image`.

## Done on 2026-12-09

Step 1 below. `apps/frontend/head_tags.py` puts a blog post's and a course's own title, description, address and picture into the page's `<head>` before Django sends it (escaped; tests in `apps/frontend/tests.py`). A public course also answers clients that send `Accept: */*` or no `Accept` header, which is what link-preview fetchers send. The blog list, a blog post, the course list, a course and the legal pages set the browser tab's title through `frontend/src/utils/usePageTitle.ts`.

Also on 2026-12-09 (second change): a lesson, an exercise, the exercise list, the playground, the dashboard, the sign-in page and the sign-up page set the tab's title. The API responses for a post and a course carry `seo_title`, and the two pages show it in the tab when an editor filled it in (`apps/api/tests/test_seo_title.py`).

## Done on 2026-12-11

Step 2 below, by its second route. `apps/frontend/page_text.py` writes a plain copy of a blog post (title, intro, body text) or a course (title, both descriptions) into `<div id="root">`; React replaces it on start, and the `.page-copy` rule in `frontend/src/styles/index.css` keeps it out of sight until then. Editors' text is reduced to words and escaped; embed blocks and pictures are left out.

Also `/sitemap.xml` and `/robots.txt` (`apps/frontend/sitemap.py`): the app's page has no links before its script runs, so a crawler had no way to find a post or a course. Neither file existed before.

Not measured: which crawlers read the copy. Text hidden by a class is in the HTML every parser sees, but a tool that also applies the stylesheet could skip it.

The general share picture, approved by the owner on 2026-12-11: `frontend/public/share.png` (the landing hero at 1200 × 630). `with_general_picture` in `apps/frontend/head_tags.py` names it on every app page that has no picture of its own.

## Still open

- **The forum** still shows the tab title "Learning Studio". Its code is an upstream copy, so a title there belongs upstream (`plant_id_community`).

## Proposed Solution

Two steps, the first small.

1. **Per-page head tags from Django.** In `blog_view`, look up the live, public `BlogPage` for the address and put its title, description (`search_description`, else `intro`) and picture into the shell's `<title>`, `meta description` and `og:` tags before sending it. Do the same for a course at `/courses/<slug>` through the 404 middleware. Every value comes from the CMS, so escape each one (`django.utils.html.escape`) and never build the tags by string formatting without it. The CSP needs no change: these are tags, not scripts.
2. **Body text for crawlers (larger, optional).** Either pre-render the public pages at build time or put a plain-HTML copy of the post inside `<div id="root">` that React replaces on load. Decide only if step 1 is not enough.

Also give the other public React pages a `document.title` of their own (courses list, blog list, a blog post, the forum), since every tab now reads "Learning Studio".

## Rules that apply

- A change that writes CMS text into HTML is HTML handling: it gets the review pass however small (CLAUDE.md).
- `BuiltAppTestCase` in `apps/frontend/tests.py` uses a stand-in `index.html` with no `<title>`; the stand-in needs one before a test can check the swap.
