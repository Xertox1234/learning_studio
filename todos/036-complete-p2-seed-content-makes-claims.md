---
status: complete
priority: p2
issue_id: "036"
tags: [content, wagtail, blog, seed-data]
dependencies: []
---

# The starter content `create_wagtail_site` writes is out of date and makes claims that are not true

## Problem Statement

`apps/blog/management/commands/create_wagtail_site.py` fills a new database with a home page, a blog index, blog categories and one sample blog post. The text dates from when the product was "Python Learning Studio" and it states things nobody has measured.

The sample post is the part visitors see: the React app lists it on `/blog` and on the landing page's "From the blog" section, and shows it at `/blog/welcome-python-learning-studio`. The development database holds a copy, and any server set up with the command does too.

**Category**: Content
**Severity**: Medium (P2). The owner's content rules are: no invented numbers, testimonials or claims; the product teaches Python, JavaScript, TypeScript, SQL and HTML to people new to coding.

Found on 2026-12-08 while checking PR 126.

## Done on 2026-12-08

The owner chose to remove the sample post. The command no longer creates one, and the post in the development database was deleted. Any other server that ran the old command still has its copy: unpublish or delete it in the Wagtail admin there. The home page and category wording below is still open.

## Done on 2026-12-09

The home page fields, the blog index intro and the categories were rewritten in the command.

- **Home page**: the hero now uses the React landing page's wording ("Learn by doing!" and its paragraph naming Python, JavaScript, TypeScript, SQL and HTML). The feature cards are the landing page's three lesson steps and its "Hints before answers" card. No stats are seeded, because none has been measured.
- **Old template** (`templates/blog/home_page.html`): the stats section shows only when the page has stats. Before, an empty field brought back hardcoded numbers ("10,000+", "94% Success Rate").
- **Categories**: Python, JavaScript, TypeScript, SQL, HTML and "Learning to code". "AI & Machine Learning", "Web Development", "Tips & Tricks" and "Student Success" are no longer created.
- **Tests**: `apps/blog/test_seed_site.py`.

Still to do by hand, on each server that ran the old command: the command does not change a home page or categories that already exist. Edit the home page and rename or delete the old categories in the Wagtail admin there. The development database was not touched.

The other hardcoded wording, in the old Bootstrap templates, a second seed command and the home page API's fallback, is todo 037.

## What the command wrote (the sample post is gone; the rest remains)

- **Sample post** (lines 231 to 296): the slug `welcome-python-learning-studio`; the intro "Discover how our AI-powered platform is revolutionizing the way people learn Python programming."; a callout saying the AI assistant "has helped students debug over 50,000 code snippets and provided personalized learning paths for thousands of learners"; promises of "Success Stories" and "AI & Machine Learning" articles; Python named as the only language throughout.
- **Home page fields** (lines 41 to 92): "Master Python with AI-Powered Learning", "Join thousands mastering Python", courses "created by experienced Python developers and educators". The React landing page does not read these; they show only where there is no React build.
- **Blog index intro and categories** (lines 171 to 199): Python-only wording.

## Proposed Solution

1. The owner approves new wording for the sample post (title, intro, body), or decides the command should create no sample post at all.
2. Change the command to match, and its home page and category text with it.
3. Existing databases are not touched by the command (it skips a post when any exists). Edit or delete the existing post in the Wagtail admin, on each server that has one. If the slug changes, add a redirect in Wagtail from the old address.

## Rules that apply

- Wording is the owner's call: propose it, do not publish it unasked.
- Do not run seed commands against a database with content (`.claude/rules/wagtail-pages.md`).
