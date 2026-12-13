---
status: pending
priority: p3
issue_id: "039"
tags: [content, seed, legacy]
dependencies: []
---

# Three seed commands' sample text has not been read for claims

## Checked 2026-12-13

Still true. The three commands exist (33 kB, 18 kB and 41 kB of mostly text). Split in two for the sweep:

- [ ] **Sweepable, no decision needed:** read each command's text and add to this file a list of every line that breaks the content rules (invented numbers or claims, "free" outside the trial line, Python-only wording). Read only; change nothing.
- [ ] **Owner:** are the three commands still wanted at all? The product is moving from Python-only to full-stack (2026-12-08), and `create_interactive_python_course` is a Python course.
- [ ] **After both:** reword or delete, with the owner's wording.

## Problem Statement

Todos 036 and 037 reworded the home page that the seed commands write. The sample courses, lessons, exercises and blog posts the other commands write date from "Python Learning Studio" and nobody has read them against the owner's content rules (no invented numbers or claims, "free" only in the one trial line, five languages).

**Category**: Content
**Severity**: Low (P3). The text reaches only a database a developer seeds by hand.

Found on 2026-12-09 while doing todo 037.

## What exists today

- `apps/blog/management/commands/create_sample_wagtail_content.py`: only `create_home_page` has been reworded.
- `apps/learning/management/commands/create_structured_content_examples.py`: not read.
- `apps/blog/management/commands/create_interactive_python_course.py`: not read.

## Proposed Solution

Read each command's text, list what breaks the rules, and reword or delete it. Ask the owner whether the commands are still wanted at all.

## Rules that apply

- Do not run the seed commands against a database with content; some delete exercises.
- Wording is the owner's call. Never delete without asking.
