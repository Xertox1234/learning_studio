---
title: "A lesson that got its film or voice after its import is refused as edited"
status: backlog
priority: medium
created: 2027-01-02
updated: 2027-01-02
labels: [backend, course-import]
---

# A lesson that got its film or voice after its import is refused as edited

## Summary

`manage.py import_course` refuses every lesson of the HTML course as "edited in Wagtail since the last import", although nobody edited them: scripts attached each lesson's intro film, voice and recap film after the import and published it, which made newer revisions. A changed lesson file can therefore not be imported without deleting the page or changing the import record by hand.

## Background

Found on 2027-01-02, when chapter 3's reshaped lessons were to be imported into the development database. `CourseImportRecord.edited_since_import()` in `apps/blog/models.py` is true when the page's latest revision is not the one the import saved. All 29 lessons of `content/courses/html` have one to three newer revisions with no user, each changing only `intro_video`, `voice` or `recap_video` (and the stored content's block ids). A comparison showed every page and its latest revision to be the same as its file on `main` in every card's words and skill, the title, the intro, the minutes, the number, the chapter, both films and the voice.

The importer refuses a live lesson, so a film or voice made after a lesson went live could only be attached by a script. No command in `apps/blog/management/commands/` does it, and none brings the import record up to date.

It was left because changing the importer's guard ("never overwrites your work", `content/courses/README.md`) is not part of a course chapter's work.

## Acceptance Criteria

- [ ] There is one supported way to attach a film or a voice to an imported lesson that is already live, and after it `edited_since_import()` is false for that lesson
- [ ] A lesson whose latest revision differs from its import's only in ways the lesson file also states is not reported as "edited in Wagtail since the last import" by `manage.py import_course --dry-run`
- [ ] A lesson whose latest revision has words, a card or a field that its file does not state is still refused, with a test in `apps/blog/tests/` for a hand edit made in Wagtail
- [ ] For the 29 lessons of `content/courses/html` in the development database, the dry run on `main` reports none as edited
- [ ] `.claude/skills/build-course/owner-edits.md` and `content/courses/README.md` say what happens to a lesson in this state

## Implementation Notes

The guard is `_refusal()` and `_plan_lessons()` in `apps/blog/course_import/importer.py`; the record is `CourseImportRecord` in `apps/blog/models.py`. `printed_cards()` in the importer and `lesson_cards()` in `apps/blog/lesson_voices.py` already give a hash of what a card prints, for a file and for a page, and leave out a card's `skill`, which has to be compared as well. Read `.claude/rules/wagtail-pages.md` first. The course page has the same check and was really edited in Wagtail on 2026-12-24: leave its refusal as it is. The change gets the review pass.

## Scope Contract

- **Files in scope:** `apps/blog/course_import/importer.py`, `apps/blog/models.py` (the record only), a new command in `apps/blog/management/commands/` if one is needed, their tests, `.claude/skills/build-course/owner-edits.md`, `content/courses/README.md`
- A lesson that a person edited in Wagtail is never overwritten

## Dependencies

None.

## Updates

### 2027-01-02

- Created.
