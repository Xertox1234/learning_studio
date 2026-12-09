---
status: complete
priority: p3
issue_id: "038"
tags: [content, templates, legacy]
dependencies: []
---

# The old Bootstrap templates still offer things that do not exist

## Problem Statement

Todo 037 removed the numbers and promises from the old templates' wording. Reading them showed parts that are not wording but still mislead a visitor on a server without the React build. They need a decision (remove the part, or retire the templates), not a rewording.

**Category**: Content
**Severity**: Low (P3). With the React build in place, visitors do not see these pages.

Found on 2026-12-09 while doing todo 037.

## What exists today

- `templates/base/home.html` (348 lines): no Python code renders it. It carries the old hero, a "Success Rate" figure, made-up courses with placeholder pictures and a line about certificates. Deleting it needs the owner's yes.
- `templates/blog/blog_page.html` and `templates/blog/blog_index_page.html`: a "Subscribe" box whose button does nothing. There is no newsletter.
- `templates/base/footer.html`: links to "Certifications", "Live Sessions", "Events", "Help Center" and others that go to `#` or to raw API addresses; social icons that go to `#`; "© 2024".
- `templates/base/navbar.html`: course category links (Python Programming, Web Development, Data Science, Advanced Topics) and "Coming soon!" community entries.
- `templates/blog/home_page.html`: the sample editor is labelled "AI-Assisted" and its comment says "AI suggests".
- `apps/blog/models.py` line 78: `HomePage.features_title` defaults to "Why Learn With Us?". Changing it needs a migration.
- `apps/blog/management/commands/create_sample_wagtail_content.py`: only its home page was reworded; its sample courses, lessons and posts have not been read for claims. `create_structured_content_examples.py` and `create_interactive_python_course.py` have not been read either.

## Done on 2026-12-09

The owner chose option 1: "Remove dead parts one by one."

- `templates/base/home.html` deleted.
- The subscribe boxes are gone from both blog templates.
- Footer: only links that lead somewhere are left (courses, exercises, privacy, terms); the social icons are gone; the year is the current one.
- Navbar: "Courses" and "Exercises" are plain links; the "Coming soon!" community menu, the notification bell with its fixed count of 3, the menu entries that led to `#` and the assistant button (its dialog no longer exists) are gone.
- The sample editor on the old home page no longer says "AI-Assisted" or "AI suggests".
- `HomePage.features_title` defaults to "Every lesson works the same way." (migration `0021`).
- Test: `test_the_old_page_offers_nothing_that_does_not_exist` in `apps/blog/test_seed_site.py`.

## Still open

- The sample courses, lessons and posts of `create_sample_wagtail_content.py`, `create_structured_content_examples.py` and `create_interactive_python_course.py` have not been read for claims. They write only into a database a developer seeds by hand.
- Retiring the old templates altogether (option 2) was not chosen.

## Proposed Solution

One of these, the owner's choice:

1. Remove each dead part from the templates.
2. Retire the templates: make the addresses that still reach them answer with the React app or a plain "the site is being built" page, then delete them.

## Rules that apply

- `templates/learning/` is being redesigned and is left alone.
- The Bootstrap shell is not the product UI, so do not restyle it.
- Never delete without asking.
- Do not run the seed commands against a database with content.
