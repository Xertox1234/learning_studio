---
title: "Reword or delete the three seed commands' sample text"
status: blocked
priority: low
created: 2026-12-09
updated: 2026-12-24
labels: [content, seed, legacy]
legacy_id: "039"
blocked_reason: "Owner decides whether the three seed commands are still wanted, and the wording is the owner's"
human_led: true
---

# Reword or delete the three seed commands' sample text

## Summary

Three seed commands write sample courses, lessons, exercises and blog posts that date from "Python Learning Studio". Once the rule-breaking lines are listed, the owner decides: reword them, or delete the commands.

## Background

Found on 2026-12-09 while doing todo 037. The product is moving from Python-only to full-stack (owner, 2026-12-08), and `create_interactive_python_course` is a Python course, so the first question is whether the commands are still wanted at all.

- `apps/blog/management/commands/create_sample_wagtail_content.py`: only `create_home_page` has been reworded.
- `apps/learning/management/commands/create_structured_content_examples.py` (deleted on 2026-12-13, see Updates)
- `apps/blog/management/commands/create_interactive_python_course.py`

## Acceptance Criteria

- [ ] The owner has said, for each of the three commands, keep or delete.
- [ ] Every line listed under `## Findings` in a kept command is reworded with the owner's wording, or the owner has said to leave it.
- [ ] A deleted command leaves no reference behind in `CLAUDE.md`, the docs or another command.

## Implementation Notes

- Do not run the seed commands against a database with content; some delete exercises.
- Wording is the owner's call. Never delete without asking.

## Dependencies

- `P3-2026-12-09-seed-text-list-rule-breaks.md` fills in `## Findings` below.

## Findings

Listed on 2026-12-13 by `P3-2026-12-09-seed-text-list-rule-breaks.md`, read from `main` at 7809e5e. Line numbers are that commit's. All three commands were read in full; `create_home_page` in the first was skipped, as it has been reworded.

Rules, as named in each entry:

- **Claims**: no invented numbers or claims (learner counts, ratings, success rates, testimonials), and nothing the product does not do.
- **Free**: the word "free" only in the one trial line.
- **Python-only**: no Python-only wording for the product as a whole (a Python lesson may say it teaches Python).
- **Price**: never promise a price or "no card needed".

Counts: `create_sample_wagtail_content.py` 20, `create_structured_content_examples.py` 0, `create_interactive_python_course.py` 4. Total 24. No line in any of the three uses the word "free" in shown text or says "no card needed"; the `is_free` values are flags, not wording.

### `apps/blog/management/commands/create_sample_wagtail_content.py` (20)

1. Line 212, blog index intro: "Discover tutorials, insights, and AI-powered learning strategies for Python development." Python-only (the blog as a whole), and Claims ("AI-powered learning strategies").
2. Line 224, first post's intro: "Learn the fundamentals of Python programming with this comprehensive guide for beginners." Claims: the post is four short blocks, not a comprehensive guide.
3. Line 386, `reading_time=5 + i`: reading times of 5 to 9 minutes, made up from the post's position rather than its text. Claims (invented numbers).
4. Line 410, learning index intro: "Explore our comprehensive Python courses designed to take you from beginner to expert." Python-only (the course list as a whole) and Claims ("comprehensive", "beginner to expert").
5. Line 428, Python Fundamentals: "Master the basics of Python programming from variables to functions." Claims: the course's two lessons cover an introduction and variables; none covers functions.
6. Line 429, Python Fundamentals: "This comprehensive course covers all the fundamental concepts you need to start programming in Python. Perfect for absolute beginners!" Claims: two lessons do not cover all the fundamentals.
7. Line 432, Python Fundamentals: `"estimated_duration": "4 weeks"`. Claims (invented number; two short lessons).
8. Line 490, Web Development with Django: "Learn to build professional web applications with Django. From models to views to templates, master the MTV architecture!" Claims: the course has one lesson, on project setup.
9. Line 493, Web Development with Django: `"estimated_duration": "6 weeks"`. Claims (invented number; one lesson).
10. Line 495, Web Development with Django: `"price": "49.99"`. Price: the course list and course page show it as "$49.99".
11. Line 525, Data Science Masterclass: "Comprehensive data science course covering pandas, numpy, matplotlib, and machine learning." Claims: the course has no lessons (line 533).
12. Line 526, Data Science Masterclass: "Dive deep into data science with Python. Learn to analyze, visualize, and extract insights from data using industry-standard tools." Claims: no lessons.
13. Line 529, Data Science Masterclass: `"estimated_duration": "8 weeks"`. Claims (invented number; no lessons).
14. Line 531, Data Science Masterclass: `"price": "99.99"`. Price: shown as "$99.99".
15. Line 584, feature card on every seeded course: "Hands-on Projects". Claims: none of the three courses has a project.
16. Line 585, same card: "Build real-world applications". Claims, as above.
17. Line 592, feature card on every seeded course: "AI Assistance". Claims: Python Fundamentals is seeded with `is_free` and no price, so its tutor is the scripted one for everyone, not AI (`CoursePage.tutor_is_free`).
18. Line 593, same card: "Get help when you're stuck". Claims only through the card's "AI Assistance" title; the sentence alone is true of the scripted tutor too.
19. Line 600, feature card on every seeded course: "Mobile Friendly". Claims: not checked or measured.
20. Line 601, same card: "Learn on any device". Claims, as above.

### `apps/learning/management/commands/create_structured_content_examples.py` (0)

None. Every line is lesson text that teaches Python and says so, or course metadata for a sample course named "Structured Content Examples". No numbers about learners or results, no prices, no product claims. `"is_free": True` (line 83) is a flag, not wording.

### `apps/blog/management/commands/create_interactive_python_course.py` (4)

1. Line 125, course short description: "Master Python basics through hands-on interactive exercises and real-time coding practice." Claims: every `runnable_code_example` in the course carries `mock_output`, so its Run button shows authored output and runs nothing; no code runs in real time.
2. Line 128, course description: "This comprehensive course introduces you to Python programming through engaging, interactive exercises." Claims: a 45-minute course of five short lessons is not comprehensive.
3. Line 132: "Interactive Code Examples: Run Python code directly in your browser". Claims: the examples run nothing (see 1), and code that does run, runs in Docker on the server, not in the browser.
4. Line 136: "Immediate Feedback: Get instant results and AI-powered hints". Claims: the course is seeded with `is_free` and no price, so its tutor is scripted for everyone, and puzzle hints are generated from the answer in the browser; neither is AI.

### Noticed while reading, not content rules

These are not breaks of the rules above; they are listed so the keep-or-delete decision has them.

- `create_interactive_python_course.py` line 263: "elseif" is accepted as a correct answer for `elif`; it is not valid Python.
- `create_interactive_python_course.py` line 489: "×" is accepted as the multiplication operator; it is not valid Python.
- `create_interactive_python_course.py` line 424: the explanation says single or double quotes both work, but only `"Alice"` is the solution and `'Alice'` is offered as a choice that grades wrong (line 416, 420).
- `create_interactive_python_course.py` lines 472 and 566: the `mock_output` strings use `\\n`, so the shown expected output contains a literal `\n` instead of line breaks (lesson 1's examples use real line breaks).
- `create_sample_wagtail_content.py` lines 74 to 78 and 114 to 135: blog categories and learning objectives for web apps with Django and Flask, data science and machine learning, which no seeded course teaches. Not a claim by itself, but it sits with findings 8 to 14.

## Updates

### 2026-12-13

- Split from todo 039 during the backlog triage.

- 2026-12-13, later: `create_structured_content_examples` is deleted on branch `chore/old-apps-dead-code`. It wrote the old `apps.learning` Course and Lesson models, which that branch drops with their seeders (owner's ruling). Two commands are left to decide on.

### 2026-12-24

- If `create_sample_wagtail_content.py` is kept, its "Practice Variables" exercise (about line 630) also needs a fix: its blanks are in `starter_code` and it has no template, so learners can't see it, and the editor will not publish it once #239 is merged.
