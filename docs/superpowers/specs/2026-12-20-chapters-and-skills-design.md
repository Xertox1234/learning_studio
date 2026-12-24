# Chapters and skills: design

Status: draft for the owner's approval, 2026-12-20. Piece 1 of
`2026-12-20-course-system-roadmap.md`.

## Intent

Courses get chapters. Each chapter has a short list of skills, and every quiz
question and puzzle is tagged with the skill it tests. Each chapter ends with a
chapter quiz. This is the data shape the course-building pipeline (piece 2)
writes and the tracking and catch-up work (piece 3) reads, so it has to be
right before either is built. On its own it gives learners a course page
grouped into chapters and a clear "next up".

## Decisions

Owner, 2026-12-20:

- **Every chapter is open.** Nothing is locked. The course page marks the
  suggested next lesson and which chapter quizzes are done; it does not stop a
  learner from going anywhere. (The other option, unlocking chapters in order
  behind a pass mark, was turned down: it punishes learners who already know
  some of the material, which the roadmap's anti-goals rule out.)
- **Chapters are stored on the course, not as pages.** The course page holds
  an ordered list of chapters; each lesson names its chapter. Lessons stay
  direct children of their course.

## Approaches considered

1. **Chapters on the course (chosen).** An ordered child model of
   `CoursePage`, edited in the course's own editor; `LessonPage` gets a
   chapter field. Lesson addresses, the slug-based API views and every
   `child_of(course)` / `get_parent()` lookup stay as they are. The cost:
   chapters don't appear as folders in Wagtail's page tree.
2. **Chapter pages** (course → chapter → lesson). Wagtail's tree would order
   and draft chapters for free, but about nine backend lookups assume a lesson
   sits directly under its course (progress, completion, position, points,
   both tutors, the course exercise list), and lesson addresses would change
   or need special handling.
3. **Reuse the course's `syllabus` StreamField.** Turned down: its lessons are
   typed text, not links to lesson pages, so a chapter and its lessons could
   drift apart.

## Goals

- A course can have chapters, in order, each with a title, a one-paragraph
  description and a short list of skills.
- A lesson can belong to one chapter of its own course, and can be marked as
  that chapter's quiz.
- Every quiz and puzzle card in a lesson that belongs to a chapter names the
  skill it tests.
- The editor refuses to publish what breaks these rules, the same way it
  refuses a lesson that doesn't end with a quiz today. Piece 2's creation
  script will run this same form validation; today's `create-exercise`
  script does not, and isn't changed to here.
- The course page shows lessons grouped by chapter, the suggested next
  lesson, and which chapter quizzes are done.
- Finishing a chapter quiz shows a chapter-complete screen; finishing the last
  chapter's quiz shows the existing course-complete screen. This replaces the
  title match `/Final Assessment|Quiz/` in `WagtailLessonPage.jsx`.

## Non-goals

- No quiz scores yet. Quizzes and puzzles are graded in the browser and the
  server records only points ("finished, with this much help"), not right or
  wrong answers (`apps/api/services/lesson_points.py`). Recording answers per
  skill belongs to piece 3, which needs it anyway; until then the course page
  shows a chapter quiz as done or not done.
- No mastery estimates, catch-up lessons or spaced review (piece 3).
- No pipeline, course source files or creation script (piece 2).
- No chapter projects (piece 4).
- The unused `LearningObjective` snippet and the per-lesson objectives list
  are left alone; skills do not replace them in this piece.

## Anti-goals

- Nothing locked, no pass marks, no "you failed" wording. A chapter quiz is
  practice with a result, not a gate.
- A course with no chapters must keep working: its lessons list in order,
  ungrouped.

## The design

### Data

- **`CourseChapter`** (`Orderable`, `ClusterableModel`), `ParentalKey` to
  `CoursePage` with `related_name="chapters"`. Fields: `title` (required),
  `description` (plain text, optional). Edited with an `InlinePanel` on the
  course's Content tab, where the syllabus was.
- **Skills**, owned by a chapter. Each has a `slug` (unique within the
  course), a short `name` ("Write a link") and an optional one-line
  description. Stored as a child model `CourseSkill` (`Orderable`,
  `ParentalKey` to `CourseChapter`, `related_name="skills"`) with a nested
  `InlinePanel`, so piece 3 can key per-learner rows to a stable id. If the
  nested `InlinePanel` doesn't work in Wagtail 8.1.1's editor, fall back to a
  `skills` StreamField on the chapter (a StructBlock of slug, name,
  description), and piece 3 keys on course plus slug. Builder's spike decides;
  see "Left to the builder".
- **`LessonPage.chapter`**: `ForeignKey(CourseChapter, null=True,
  blank=True, on_delete=SET_NULL, related_name="lessons")`. Lesson order stays
  `lesson_number`; a chapter only groups lessons, it does not reorder them.
- **`LessonPage.is_chapter_quiz`**: `BooleanField(default=False)`.
- **Skill tag on cards**: a `skill` field (the skill's slug, `CharBlock`,
  `required=False`) added to the four scored blocks in `SCORED_CARD`: `quiz`,
  `fill_blank_code`, `multiple_choice_code`, `tap_build_code`. A slug rather
  than a chooser because the pipeline writes slugs from its source files and
  a snippet chooser would list every course's skills.
- **`CoursePage.syllabus` is removed** (data migration drops it; the only
  course in development is a test course). Its section on the course page and
  its use in `frontend/src/utils/schema.js` switch to chapters.

### Editor rules

Added to `LessonPageForm.clean`, deferred for drafts like the existing quiz
rule (publishing is when they bite):

- The chapter, if set, belongs to this lesson's own course. The chapter
  dropdown lists only this course's chapters.
- `is_chapter_quiz` needs a chapter, and a chapter has at most one quiz
  lesson.
- In a lesson with a chapter, every scored card has a `skill`, and that slug
  is a skill of this chapter or an earlier chapter in the same course (a
  chapter quiz may revisit earlier skills). Each error names the card, the way
  the quiz rule names "Quiz 2".

- A chapter's lessons are consecutive in `lesson_number`, chapters follow
  the course's chapter order, and the chapter quiz lesson is its chapter's
  last lesson. (Builder's check, my call: grouping that disagrees with lesson
  order would make "Next up", the lesson page's previous/next links and the
  chapter-complete screen contradict each other.) Lessons without a chapter
  may sit anywhere.

On the course form: skill slugs are unique across the course's chapters, and
reordering chapters is refused if it would break the order rule above for
published lessons; the error names the lessons.

Removing a chapter leaves its lessons without a chapter (`SET_NULL`); the
course page then lists them under "Other lessons" until they are given a new
one.

### API

`course_detail` (`apps/api/views/wagtail.py`) sends no lesson list today,
only `lesson_count`, and the course page shows the typed syllabus and an
exercises list. It gains a flat lesson list, used by both the grouped and
the ungrouped view, plus the chapters:

```json
"lessons": [
  {"slug": "what-is-a-link", "title": "What is a link?", "lesson_number": 4,
   "completed": true}
],
"chapters": [
  {
    "id": 3,
    "title": "Links",
    "description": "…",
    "skills": [{"slug": "write-a-link", "name": "Write a link"}],
    "lessons": ["what-is-a-link", "link-text", "links-quiz"],
    "quiz_lesson": "links-quiz",
    "quiz_done": false
  }
],
"next_lesson": "link-text"
```

`lessons` holds live, public `LessonPage`s in `lesson_number` order;
`chapters[].lessons` are slugs into it. `completed`,
`quiz_done` and `next_lesson` are per learner (from `WagtailLessonProgress`)
and absent or null for anonymous visitors. `next_lesson` is the first lesson
in course order the learner hasn't completed. The query-count tests in
`.claude/rules/api.md` cover the new fields: chapters, skills and lessons
are fetched with `prefetch_related`, not per chapter.

`lesson_detail` gains `chapter: {"title", "number", "is_quiz", "is_last"}`
(or null), so the lesson page can label itself "Chapter 2 · Links" and pick
the right end screen. `is_last` is true for the last chapter's quiz, once
every chapter has a published quiz (changed by the owner on 2026-12-23,
because lessons can be published one at a time; before, it was the last
chapter that had a quiz). Skill tags are not sent to the browser yet; piece 3
adds them when it records answers.

### Learner pages

- **Course page**: a lessons section replaces the syllabus section. When the
  course has chapters, lessons are grouped under numbered chapter headings
  with the description and the skill names; lessons without a chapter
  follow under "Other lessons". With no chapters, the lessons list in order,
  ungrouped. Completed lessons are marked; the suggested next lesson is
  marked "Next up". A chapter whose quiz is done shows it as done. The
  exercises section stays as it is, below the lessons.
- **Main button** (my call): for an enrolled learner it goes to
  `next_lesson` ("Start course" before any lesson is done, "Continue"
  after); once every lesson is done it says "Review course" and goes to the
  first lesson. A course with no lessons keeps today's exercise target.
  Anonymous and not-enrolled visitors see the enrol button as today.
- **Lesson page**: the chapter label above the title. Finishing a chapter
  quiz shows a chapter-complete screen (the chapter's skills, and a button to
  the next chapter's first lesson); finishing the last chapter's quiz shows
  the course-complete screen. The title regex is deleted; a course with no
  chapters no longer shows a course-complete screen. (Builder's call; no real
  course relies on it.)
- New UI follows the redesign's tokens and the `crafting-ui` / Impeccable
  pass the project uses for learner screens.

### Tests

- Models and form: each editor rule accepts the valid case and refuses the
  broken one with a message naming the card; drafts skip the rules.
- API: the new fields, per-learner `quiz_done` / `next_lesson`, anonymous
  visitors, a course without chapters, and query counts that don't grow with
  the number of chapters or lessons.
- Frontend (Vitest): grouped course page, the no-chapter fallback, the "Next
  up" mark, the chapter label and both end screens.
- One Playwright run as a learner through a small two-chapter test course,
  with screenshots for the owner.

## Constraints

- Migrations named per app (`makemigrations blog`); the missing-migration
  check in CI must pass.
- Exercise pages (`ExercisePage`, `StepBasedExercisePage`) get no chapter
  and no skill tags in this piece (my call): skills live on lesson cards,
  which is what piece 2 writes. The `create-exercise` skill only creates
  exercise pages, so it is unchanged.
- Main's CI steps before merging, including `mypy` and two
  `pre-commit run --all-files` runs; one `/code-review` pass on the diff.

## Left to the builder

- **Nested skills panel**: spike a nested `InlinePanel` (course → chapter →
  skill) in Wagtail 8.1.1's page editor before building on it; if adding,
  reordering or deleting a skill inside a chapter misbehaves, use the
  StreamField fallback above.
- **Drafts and chapter rows**: chapters live as rows only once the course is
  saved or published; a chapter added in an unpublished course edit isn't in
  a lesson's dropdown yet. Check this and say so in the field's help text if
  it holds.
- The exact wording and look of the chapter-complete screen, within the
  anti-goals above.
