# Course importer and live HTML preview: design

Status: draft for the owner's approval, 2026-12-20. Part of piece 2 of
`2026-12-20-course-system-roadmap.md`.

## Intent

The course-building pipeline (roadmap piece 2) writes courses as files in the
repo and hands them to the site. This design covers the part every later step
lands through: an importer that turns course files into Wagtail pages the owner
can check, and a browser run that proves each lesson works before the owner
looks. It also makes the puzzle preview live, because the first course through
the pipeline is HTML (owner's choice, 2026-12-20), and its lessons are built on
scenarios where a small code change visibly fixes a page.

Piece 2 is split in three, built in this order (owner agreed, 2026-12-20):

1. **This design:** the importer, the browser check, the live HTML preview.
2. The writing and reviewing skills (research, outline, lessons, question
   pool, reviewer roles with their research sheets, `/build-course`).
3. The concept-card suggestion step.

## Goals

- `manage.py import_course content/courses/<course>/` creates or updates a
  course and its lessons from files, refusing anything the Wagtail editor
  would refuse.
- Re-running it after the files change updates the drafts, never duplicates
  them, and never overwrites the owner's own work.
- A check script plays every lesson as a learner (every card, every puzzle
  and quiz answered correctly, concept cards loaded) and opens every page in
  the Wagtail editor and saves it unchanged, with screenshots for the owner.
- HTML and CSS puzzles show their page live while the learner works, so the
  broken page is visible before the fix.

## Non-goals and anti-goals

- No AI here: this piece writes no content. It ships with a small sample
  course used as its test fixture, not the real HTML course.
- The importer never deletes a page, a chapter row or a skill row, and never
  makes anything visible to learners.
- It never writes to production; it acts on the database the Django settings
  name, as `create-exercise` does. A production import is a later piece the
  owner runs.
- No new checking of learners' work: the preview shows; the existing answer
  check decides (owner's choice A, 2026-12-20).

## Decisions the owner made (2026-12-20)

- **Approach:** a management command plus a Playwright check script (Approach
  1). Rejected: extending the `create-exercise` script (it makes exercise
  pages, lives outside the app's tests, and would grow untested app logic) and
  entering content through the Wagtail admin with Playwright (slow, breaks
  when the admin layout changes).
- **Files are the source until published.** A re-import saves a changed
  lesson as a new revision of its draft. It refuses to touch a lesson that is
  live, or that has a revision newer than the one the importer last saved
  (someone edited it in Wagtail), and lists those instead. Copying a Wagtail
  edit back into the files is done on request, by hand or by an agent.
- **The course outline is published, private.** Chapter and skill rows exist
  only once a course is published (they are modelcluster children of
  `CoursePage`), and lessons link to chapter rows. So the importer publishes
  the course page (title, descriptions, chapters, skills) with a Wagtail view
  restriction to the editors' group. Every learner query uses
  `.live().public()`, so learners never see it. The owner launches the course
  by removing the restriction. The same rule as lessons applies to the course
  page: the importer refuses to touch it once it is public or edited in
  Wagtail since the last import.
- **Live preview on the existing puzzles,** not a new card type, not free
  editing.

## Constraints from the code

- Courses sit under the `LearningIndexPage`; a `CoursePage` takes
  `LessonPage` children. Lessons carry `lesson_number`, `chapter` (FK to
  `CourseChapter`, `SET_NULL`) and `is_chapter_quiz`.
- Piece 1's rules live in `apps/blog/chapters.py` (`skill_problems`,
  `order_problems`, `allowed_skills`, `CoursePageForm`) and `LessonPageForm`
  in `apps/blog/models.py` (a published lesson ends with a quiz whose answer
  is one of its options; skill tags belong to the lesson's chapter or an
  earlier one; chapter order). The importer must run these same checks plus
  each StreamField block's own `clean()`.
- **Chapter rows must keep their ids.** Saving a course whose chapters are
  rebuilt without their primary keys makes modelcluster delete the old rows,
  and every lesson's `chapter` becomes null. Re-imports must match chapters
  and skills to existing rows by a stable key from the files.
- The three puzzle blocks hold their JSON as text (`solutions`, `choices`,
  `distractors`, `alternative_solutions`, `ai_hints`, `ai_explanations`).
- `lesson_detail` serves only a live lesson of a live, public course. Drafts
  in a private course cannot be opened in the React app. The learner check
  therefore runs on a throwaway database (below).
- Saving a page in the Wagtail editor creates a revision, which the
  importer's "edited in Wagtail" rule would then see. The editor check also
  runs on the throwaway database.
- `ResultPreview.tsx` already renders HTML and CSS puzzles in an iframe with
  an empty `sandbox` (no scripts, forms or navigation), via `fillTemplate`.
  `PuzzleCard` shows it only once the answer is correct.

## The design

### Course files

`content/courses/<course-slug>/`:

- `course.json`: `slug`, `course_code` (required by `CoursePage`, unique,
  at most 20 characters), `title`, `short_description`, `description`
  (rich text), `difficulty_level`, `estimated_duration`, `is_free`, and
  `chapters`: an ordered list of `{key, title, description, skills: [{slug,
  name, description}]}`. `key` is a stable id for the chapter that never
  changes once imported; the title may.
- `lessons/NN-<lesson-slug>.json`, one per lesson, ordered by the `NN`
  prefix, which becomes `lesson_number`: `slug`, `title`, `chapter` (a
  chapter `key`), `is_chapter_quiz`, `estimated_duration` and `cards`, an
  ordered list matching the `LessonPage.content` block types. Each card is
  `{"type": "<block name>", ...fields}`. Fields the block stores as JSON text
  are written as real JSON in the file, and the importer serialises them.
- Rich text is HTML restricted to the tags Wagtail's rich-text features
  allow here (`p`, `h2`, `h3`, `b`, `i`, `code`, `ul`, `ol`, `li`, `a` with an
  external `href`). Anything else is an error, not silently stripped.
- A `concept_card` names its concept lesson by slug; the importer refuses one
  that does not exist. Concept lessons are not imported: their built HTML is
  not kept in git but uploaded in Wagtail (`content/concepts/README.md`), and
  the owner approves each one (roadmap, step 4).
- *(Builder check, my call)* Fields of `CoursePage` the file does not name
  (`instructor`, `skill_level`, `prerequisites`, `learning_objectives`,
  `course_image`, categories, tags, `price`) are left at their defaults on
  create and untouched on re-import, so the owner can fill them in Wagtail.
  A course is matched by `slug`; a `course_code` already used by another
  course is an error.

The format is JSON because it needs no new Python dependency (no YAML or
Markdown library is installed), it matches `create-exercise`, and agents write
it reliably. The owner reviews lessons in the browser and Wagtail, not in
these files.

### `manage.py import_course <dir> [--dry-run]`

1. Read and check every file. Report every problem in one pass with file and
   card position, then stop, writing nothing, if any problem was found.
   `--dry-run` stops here either way.
2. Create or update the course: create it as a child of the
   `LearningIndexPage` (refuse if there is none, or more than one), publish
   it, and add a view restriction for the editors' group. On re-import,
   match chapters by `key` and skills by `slug` within their chapter to the
   existing rows, so their ids survive. A chapter or skill missing from the
   files is reported and kept, never deleted.
3. Create or update each lesson as a draft under the course, by slug, with
   its chapter linked.
4. Run piece 1's checks and the blocks' `clean()` on every page before
   saving any page. *(Builder check, my call)* The publish-time rules (a
   lesson ends with a quiz whose answer is one of its options) are applied
   to drafts too, so a lesson that could never be published fails at
   import, not later. The chapter-order check runs across all the course's
   lessons together, the ones in the files and any others already under the
   course. One failing page means nothing is written. The whole
   import runs in one transaction.
5. Print what it created, updated, left unchanged (files match the last
   import) and refused (live, public, or edited in Wagtail), and the database
   it wrote to.

To recognise "edited in Wagtail", a small model records, per imported page,
the source file path, a hash of the source file, and the id of the revision
the importer saved. A page whose latest revision is not that one has been
edited by a person. A lesson whose file hash matches the record is
"unchanged" and skipped.

*(Builder check, my calls:)*

- **Chapter keys** are held by the import record of the course (a mapping
  from chapter `key` to chapter id), not as a new column on piece 1's
  `CourseChapter`. A chapter added in Wagtail has no key and is left alone.
- **A draft re-import updates the page row as well as its revision.** A
  lesson that has never been published has nothing live to protect, so
  `title`, `slug`, `lesson_number`, `chapter` and `is_chapter_quiz` are set
  on the row and the content is saved as a new revision. Otherwise the row's
  chapter link and number go stale while only the revision changes.
- **Removed and renamed lessons.** A lesson is matched by its file's import
  record first, then by slug. A file whose slug changed therefore updates
  the same page. A page with an import record whose file no longer exists is
  reported as orphaned and kept; the owner deletes it in Wagtail if wanted.

### Browser check: `scripts/check-course.sh <dir>`

Runs everything on a throwaway database, never the owner's:

1. Create a fresh database, migrate, create the site, copy in from the
   development database (read only) the concept lessons the course's cards
   name, then import the course. *(Builder check, my call.)* A concept
   lesson missing from the development database fails the check before it
   starts. The sample course uses a small stub concept lesson the script
   creates itself, so the tests need nothing uploaded.
2. Publish every lesson and remove the course's restriction. This is done by
   a command that refuses to run unless the database is the throwaway one, so
   it can never publish anything in the owner's database.
3. Playwright, as a logged-in learner: open each lesson, step through every
   card, answer every puzzle and quiz with the answers from the files,
   confirm each concept card's frame loads, reach the end screen. One
   screenshot per card, plus the chapter-complete and course-complete
   screens.
4. Playwright, as an editor: open every page in the Wagtail editor and save
   it unchanged. Any validation error fails the check.
5. Drop the database. Screenshots and a short report (pass or fail per
   lesson, first failure in full) go to
   `/Volumes/U34Bolt/learning_studio/tmp/course-check/<course>/<time>/`.
   The script refuses to run if U34Bolt is not mounted.

The owner's flow is: run the check; if it passes, run `import_course` on the
development database; look through the drafts and the screenshots; publish.

### Live HTML and CSS preview

In `PuzzleCard`, the preview for an HTML or CSS puzzle shows from the start,
not only once the answer is correct. It shows the template with the learner's
current answers filled in and empty gaps left empty, and updates as they type
or tap. The iframe keeps its empty `sandbox`. It is labelled for what it shows
("Your page" while solving, "Result" once correct). *(Builder check, my
calls)* A half-written page renders as it is: browsers are forgiving with
unfinished HTML, and a page that looks broken until it is fixed is the
point. CSS puzzles keep styling the fixed sample page they style today.
`FillBlankPuzzle` on exercise pages draws `PuzzleCard` too, so exercise
pages get the live preview; the builder confirms that and tests both. This applies to lessons
and exercise pages alike, since both use `PuzzleCard`.

### The sample course

`content/courses/sample-html/`: one course, two chapters, three lessons.
Together they use every card type the importer supports, including one HTML
puzzle of each kind with a preview, a concept card, and a chapter quiz per
chapter. It is the importer's test fixture and the check script's first run.
It is never imported into the owner's database by the tests.

## Tests

- The importer: file errors are reported with positions; a bad page means
  nothing is written; a re-import keeps chapter and skill ids and lesson
  links; refusals for live, public and edited-in-Wagtail pages; a removed
  chapter is kept and reported; an unknown concept slug is refused; the
  course is private and invisible to the course list API.
- Piece 1's rules are enforced through the importer (a misplaced skill tag,
  a lesson not ending in a quiz once published).
- The publish-for-check command refuses on any database other than the
  throwaway one.
- `PuzzleCard`: an HTML puzzle shows its preview before any answer, with
  gaps empty, and updates on input; Python puzzles show none.

## Left to the builder

- The name and fields of the import record model, and the editors' group the
  restriction uses (an existing one if there is one).
- How the throwaway database is named and recognised.
- How Playwright gets the answers (reading the course files directly is
  fine).
- The exact wording of the importer's report and the preview's labels.
