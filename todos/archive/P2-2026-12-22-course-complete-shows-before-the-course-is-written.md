---
title: "\"Course Complete!\" shows while later chapters have no lessons"
status: done
priority: medium
created: 2026-12-22
updated: 2026-12-23
labels: [backend, api, courses]
blocked_reason: "The owner decides whether a course may be published before all its chapters are written, and what its last written chapter then shows"
human_led: true
---

# "Course Complete!" shows while later chapters have no lessons

## Summary

After the chapter 1 quiz of the HTML course the app says "Course Complete!" and offers a certificate, although eight more chapters are listed and not yet written. Decide what a learner should see there, then build it.

## Background

`_lesson_chapter` in `apps/api/views/wagtail.py` sets `is_last` on the quiz of the last chapter that has a live quiz. On 2026-12-20 the owner chose to keep that rule, for a course whose final chapter has lessons but no quiz. The case here is different: the chapters after it have no live lessons at all. It cannot be seen by learners today, because the course is private and its lessons are drafts. It matters as soon as a course is published chapter by chapter.

## Acceptance Criteria

- [x] The owner's decision is written in this todo: either a course is never published before all its chapters are, and nothing changes, or the last written chapter shows the ordinary chapter screen while later chapters are empty
- [ ] If the behaviour changes: `apps/api/tests/test_course_chapters.py` pins that a chapter quiz is not `is_last` while a later chapter has no live lessons, and that the owner's earlier rule for a final chapter with lessons and no quiz still holds

- [x] Added 2026-12-23: "Course Complete!" shows only after the last chapter's quiz, once every chapter has a published quiz, and tests pin it
- [x] Added 2026-12-23: until then, a learner with every published lesson done reads "You have finished every lesson so far. More are on the way." on the Dashboard

## Implementation Notes

Files: `apps/api/views/wagtail.py` (`_lesson_chapter`), `apps/api/tests/test_course_chapters.py`, and `frontend/src/pages/WagtailLessonPage.jsx` (`handleLessonFinished`), which only reads the flag. Read `.claude/rules/api.md` first: the query count is tested. The Dashboard says "You have finished every lesson." in the same situation, so look at whether the two agree.

## Scope Contract

- **Files in scope:** `apps/api/views/wagtail.py`, `apps/api/tests/test_course_chapters.py`
- Learner-facing words need the owner's approval

## Dependencies

None.

## Updates

### 2026-12-22

- Created from what was noticed while building the HTML course and the course opening.

### 2026-12-23

- The owner decided: lessons can be published one at a time as they are finished, before their chapter or the course is complete. They approved the rule and the Dashboard sentence in the two added criteria.
- This replaces the owner's 2026-12-20 rule for a final chapter with lessons and no quiz: the app cannot tell it from a chapter whose quiz is not written yet, so such a course now never shows "Course Complete!".
- Criterion 2 not met: its first half is met, and its last part, keeping the earlier rule, was replaced by the owner's decision above.
- The browser course check (`frontend/tests/course-check/course.spec.ts`) had its own copy of the old rule and changed with it.
