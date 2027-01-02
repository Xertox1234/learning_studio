---
title: "Three cards of the HTML links chapter read badly"
status: backlog
priority: low
created: 2027-01-02
updated: 2027-01-02
labels: [content, html-course]
human_led: true
blocked_reason: "Rewording a lesson card silences its recorded tutor lines until they are recorded again, which costs ElevenLabs credits: the owner decides"
---

# Three cards of the HTML links chapter read badly

## Summary

Two lesson cards and one pool item in chapter 3 of the HTML course have wording that a learner may stumble on. They were seen in the screenshots of the browser check on 2027-01-02 and left, because that day's work was not allowed to reword a card.

## Background

1. **Lesson 18, the quiz "A link asks for the part named bike-kit. Which heading does it find?"** (`content/courses/html/lessons/18-which-part-do-you-mean.json`). The three lines of code are part of the question's sentence, so they show in bold, run together, and break at "lamp-" / "kit". Its explanation ends "Use a name only once on a page. If two parts share one, a link goes to the first.", which is about nothing on the card. Picture: `/Volumes/U34Bolt/learning_studio/keep/course-check-2027-01-02/18-which-part-do-you-mean-card-5.png`.
2. **Lesson 19, the typed card with `href`, `#jobs` and `id`** (`content/courses/html/lessons/19-straight-to-the-soup.json`). The explanation for the second gap is "# and the name, because the part is on this page.", a sentence with no verb that starts with a sign. Picture: `/Volumes/U34Bolt/learning_studio/keep/course-check-2027-01-02/19-straight-to-the-soup-card-7.png`.
3. **The pool item "Links should find this part of a museum's page by the name late-opening"** (`content/courses/html/pool/links.json`). Its explanation ends "The page still shows only the heading." beside a page that shows the heading and the paragraph "On Thursdays only." It means that the `id` does not show. Picture: `/Volumes/U34Bolt/learning_studio/keep/course-check-2027-01-02/03-pool-links-card-9.png`.

A tutor's recorded line belongs to the exact words printed on its card (`apps/blog/lesson_voices.py`), so changing a lesson card's question or explanation silences both tutors' lines for it until they are recorded again. A pool item has no recorded lines.

## Acceptance Criteria

- [ ] The owner has said which of the three to change, and has seen the cost of recording again for each lesson card
- [ ] Each changed card has had a single look by `question-reviewer`, saved under `content/courses/html/work/chapters/links/reviews/`
- [ ] `manage.py check_voices` names no line that was not expected to need recording
- [ ] `manage.py import_course content/courses/html --dry-run` and `manage.py course_counts content/courses/html --chapter links` pass

## Implementation Notes

Follow `.claude/skills/build-course/owner-edits.md`: the note goes in `content/courses/html/work/chapters/links/owner-notes.md` first, and a row in the look's `changes.md` before the edit. For the lesson 18 card, a quiz question may hold code only as text; the importer's rules are in `apps/blog/course_import/files.py`.

## Scope Contract

- **Files in scope:** `content/courses/html/lessons/18-which-part-do-you-mean.json`, `content/courses/html/lessons/19-straight-to-the-soup.json`, `content/courses/html/pool/links.json`, the two tutors' voice files for those lessons, `content/courses/html/work/chapters/links/`
- No course files on `main`: the work is done on a course branch

## Dependencies

None.

## Updates

### 2027-01-02

- Created.
