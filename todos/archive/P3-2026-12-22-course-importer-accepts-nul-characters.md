---
title: "The course importer accepts NUL characters that PostgreSQL refuses"
status: done
priority: low
created: 2026-12-22
updated: 2026-12-22
labels: [backend, courses]
---

# The course importer accepts NUL characters that PostgreSQL refuses

## Summary

A NUL character (`\u0000`) in a course file passes the dry run, and PostgreSQL cannot store it, so the import would fail with a database error instead of a named problem.

## Background

Tried on 2026-12-22 on a copy of `content/courses/sample-html` with `\u0000` in the course title: `read_course` in `apps/blog/course_import/files.py` returned the title with the character in it. Only the reading was tried, not the import. Files written by hand or by the course skills are unlikely to hold one, so this is low priority.

## Acceptance Criteria

- [x] A dry run names the file and field of any string that holds a NUL character, in `course.json`, a lesson and a pool file, and exits 1
- [x] Tests in `apps/blog/course_import/tests/` cover a title, a nested card field and a `welcome` paragraph
- [x] `content/courses/html` and `content/courses/sample-html` still pass their dry runs with no change reported in how they are read

## Implementation Notes

Files: `apps/blog/course_import/files.py`, and the pool's reader if it is separate. One check over every string of the parsed JSON is simpler than one in each field's rule. It must not change `source_hash`, or every imported page would look changed.

## Scope Contract

- **Files in scope:** `apps/blog/course_import/**`
- This is input checking: it gets the `/code-review` pass

## Dependencies

None.

## Updates

### 2026-12-22

- Created from what was noticed while building the HTML course and the course opening.
- Done: `load()` in `files.py` names every NUL character and reads that file no further.
