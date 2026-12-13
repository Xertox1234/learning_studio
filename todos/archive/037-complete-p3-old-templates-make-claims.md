---
status: complete
priority: p3
issue_id: "037"
tags: [content, templates, legacy]
dependencies: []
---

# The old Bootstrap templates still state numbers and promises nobody has measured

## Problem Statement

The Django and Wagtail templates that are served where there is no React build carry their own hardcoded wording, apart from anything in the database. It dates from "Python Learning Studio" and breaks the owner's content rules: no invented numbers or claims, "free" only in the one trial line, and five languages rather than Python alone.

**Category**: Content
**Severity**: Low (P3). With the React build in place, visitors do not see these pages at `/` or `/blog/`. They appear only on a server without the build, or at an address Django still routes to a template.

Found on 2026-12-09 while finishing todo 036.

## What exists today

- `templates/blog/home_page.html`: the words "AI-Powered Learning" are added after the page's hero title, so the seeded title reads "Learn by doing! AI-Powered Learning"; the title and meta description say "AI-Powered Programming Education" and "Master Python programming"; buttons say "Start Learning Free" and "Sign Up Free"; the line under the features heading says "Experience the future of programming education"; the default feature cards (used when the page has none) are Python-only; the closing section says "Ready to Start Your Python Journey?" and "Get started for free".
- `templates/base/home.html`: the same hero, stats ("Active Learners") and features, hardcoded.
- `templates/base/footer.html` line 74 and around: "Students: 10,000+", "Exercises: 500+", "Courses: 50+", "Success Rate: 94%", and "AI-powered programming education platform designed to help you master Python".
- `templates/blog/blog_page.html` line 255: "Join 10,000+ Python developers. No spam, unsubscribe anytime."
- `templates/base/navbar.html`: course category links for Python Programming, Web Development and Data Science.
- `apps/blog/management/commands/create_sample_wagtail_content.py` lines 149 to 150: a second seed command that writes a home page titled "Master Python Programming" with the subtitle "AI-Powered Learning Platform". Its other sample text has not been read for claims.
- `apps/api/views/wagtail.py` lines 324 to 325: the home page API's fallback, used when there is no home page, answers "Learn Python Programming" and "Interactive Coding Exercises".

## Done on 2026-12-09

Option 1 below, using only text the React landing page already carries.

- `templates/blog/home_page.html`: no words added after the hero title; the title is the page's own (`seo_title`, else `title`); the description, the fallback hero paragraph, the default feature cards and the closing section use the landing page's text; the buttons say "Start learning" and "Sign up".
- `templates/base/footer.html`: the numbers column and "Powered by AI" are gone; the description is the shared one.
- `templates/base/base.html`, `templates/blog/blog_index_page.html`, `templates/blog/blog_page.html`: descriptions reworded; "Join 10,000+ Python developers. No spam, unsubscribe anytime." removed.
- `apps/api/views/wagtail.py`: the home page API's fallback uses the landing page's text and sends no stats.
- `create_sample_wagtail_content.py`: its home page is seeded like `create_wagtail_site`'s, with no stats.
- Tests in `apps/blog/test_seed_site.py`.

What is left is todo 038.

## Proposed Solution

One of these, the owner's choice:

1. Remove the claims and reword each template with the React landing page's approved text.
2. Retire the templates: make the addresses that still reach them answer with the React app or a plain "the site is being built" page.

## Rules that apply

- `templates/learning/` is being redesigned and is left alone; this todo is about `templates/base/` and `templates/blog/`.
- The Bootstrap shell is not the product UI, so do not restyle it; this is about the words only.
- Wording is the owner's call. Never promise a price, "no card needed" or that nothing is charged when the trial ends.
