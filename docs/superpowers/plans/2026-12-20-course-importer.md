# Course Importer and Live HTML Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `manage.py import_course` turns course files into a private published course outline plus draft lessons; a script proves every lesson works on a throwaway database; HTML and CSS puzzles preview live.

**Architecture:** A `apps/blog/course_import/` package: `files.py` reads and checks the files (no database writes), `importer.py` writes pages in one transaction after every check passes, thin management commands wrap it. Piece 1's lesson rules move out of `LessonPageForm.clean` into a function both the form and the importer call. The browser check is a shell script driving a throwaway PostgreSQL database, `runserver` and a Playwright spec in `frontend/tests/course-check/`.

**Tech Stack:** Django 6.1, Wagtail 8.1.1 (modelcluster, `PageViewRestriction`, revisions), PostgreSQL, React 19 + TypeScript 6, Vitest, `@playwright/test` (already a frontend dev dependency).

**Spec:** `docs/superpowers/specs/2026-12-20-course-importer-design.md`

## Global Constraints

- No new Python or npm dependency. Course files are JSON.
- The importer never deletes a page, a chapter row or a skill row, and never removes a view restriction.
- Everything the importer writes happens in one `transaction.atomic()`, and only after every file and page check has passed; one problem anywhere means nothing is written.
- A course is matched by `slug`; a lesson by its import record's source file first, then by `slug` under that course.
- The importer refuses (reports, does not touch) a lesson that is live or whose latest revision is not the one its import record names; the same for a course whose restriction is gone (public) or whose latest revision is not its record's.
- The course is published with a `PageViewRestriction` of type `groups` for the groups named `Editors` and `Moderators` (both created by Wagtail's own migrations).
- Throwaway database name: `learning_studio_coursecheck`. `publish_course_for_check` refuses unless `settings.DATABASES["default"]["NAME"]` equals it.
- Check output goes to `/Volumes/U34Bolt/learning_studio/tmp/course-check/<course>/<YYYYmmdd-HHMMSS>/`; the script refuses if `[ "$(df -P /Volumes/U34Bolt 2>/dev/null | awk 'NR==2{print $6}')" = /Volumes/U34Bolt ]` fails.
- Rich text in files: tags `p h2 h3 b i code ul ol li a`; `a` only with an `http://` or `https://` `href` and no other attribute; no attributes on other tags. Anything else is a problem, never silently stripped.
- Every `manage.py` command carries `DJANGO_SETTINGS_MODULE=learning_community.settings.development`; tests run serially with Docker running; new Python is type-hinted and passes `mypy apps/ --config-file=mypy.ini`.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- The live preview iframe keeps `sandbox=""` exactly.

## Review Focus

1. A course re-imported after a chapter was renamed or reordered in the files: chapter ids must survive and every lesson keep its chapter link (pinned in Task 4).
2. A chapter or skill present in Wagtail but missing from the files: kept and reported, never deleted by the modelcluster save (pinned in Task 4).
3. A lesson file with an error in its fifth card while four other lessons are fine: nothing at all is written, and the message names file and card (pinned in Task 5).
4. Running the importer twice with no file changes: everything "unchanged", no new revisions (pinned in Task 5).
5. `publish_course_for_check` pointed at the owner's database: refuses before reading anything (pinned in Task 7).

---

### Task 1: Lesson rules as a shared function

**Files:**
- Modify: `apps/blog/chapters.py`, `apps/blog/models.py:976-1047` (`LessonPageForm.clean`)
- Test: `apps/blog/test_chapters.py`

**Interfaces:**
- Produces: `content_problems(content: StreamValue, allowed: set[str] | None) -> list[str]` in `apps/blog/chapters.py`: skill tags checked against `allowed` (skipped when `None`, i.e. no chapter; the form passes `allowed_skills(chapter)`), every quiz's `correct_answer` within its options, and the final-quiz rule, with today's exact messages. `LessonPageForm.FINAL_QUIZ_ERROR` moves to `chapters.FINAL_QUIZ_ERROR` (keep the class attribute as an alias).

- [ ] **Step 1: Tests** in a new `ContentProblemsTests(ChapterCase)`: `test_content_problems_is_empty_for_a_good_lesson`, `test_content_problems_reports_a_foreign_skill`, `test_content_problems_reports_a_quiz_answer_out_of_range`, `test_content_problems_reports_a_lesson_not_ending_in_a_quiz`, `test_content_problems_skips_skills_when_allowed_is_none`. Each asserts the exact message today's form produces.
- [ ] **Step 2:** Run `DJANGO_SETTINGS_MODULE=learning_community.settings.development .venv/bin/python manage.py test apps.blog.test_chapters`; the new tests fail on import.
- [ ] **Step 3:** Implement `content_problems` and make `LessonPageForm.clean` call it; the chapter/course mismatch error and the order check stay in the form.
- [ ] **Step 4:** Run `apps.blog.test_chapters` and `apps.api.tests.test_course_chapters`: all pass, the form's existing tests unchanged.
- [ ] **Step 5:** Commit `refactor(lessons): lesson content rules as a shared function`.

### Task 2: Import record model

**Files:**
- Create: `apps/blog/migrations/0024_courseimportrecord.py` (via `makemigrations blog`)
- Modify: `apps/blog/models.py`
- Test: `apps/blog/course_import/tests/test_record.py` (create the package `apps/blog/course_import/` with `__init__.py` and `tests/__init__.py`)

**Interfaces:**
- Produces: `CourseImportRecord(models.Model)`: `page = OneToOneField(Page, CASCADE, related_name="import_record")`, `source = CharField(max_length=255)` (path relative to the course folder, `course.json` for the course), `source_hash = CharField(max_length=64)` (SHA-256 hex of the file bytes), `revision = ForeignKey("wagtailcore.Revision", SET_NULL, null=True)`, `chapter_keys = JSONField(default=dict)` (course only: chapter `key` → `CourseChapter` id as int), `imported_at = DateTimeField(auto_now=True)`. Not registered in admin. Method `edited_since_import(self) -> bool`: true when `self.page.latest_revision_id != self.revision_id`.

- [ ] **Step 1:** Tests `test_record_is_deleted_with_its_page` and `test_edited_since_import_compares_latest_revision` (save a revision through the record, then another by hand: true; only the recorded one: false).
- [ ] **Step 2:** Run them; they fail.
- [ ] **Step 3:** Add the model, `makemigrations blog`, check the migration only adds this table.
- [ ] **Step 4:** Tests pass; `makemigrations --check` reports no changes.
- [ ] **Step 5:** Commit `feat(import): record of what the course importer saved`.

### Task 3: Reading and checking course files

**Files:**
- Create: `apps/blog/course_import/files.py`
- Test: `apps/blog/course_import/tests/test_files.py`

**Interfaces:**
- Produces (all in `files.py`):
  - `@dataclass(frozen=True) class Problem: path: str; where: str; message: str` (`where` e.g. `"card 5 (fill_blank_code)"` or `""`), `__str__` → `"<path>: <where>: <message>"`.
  - `@dataclass class SkillSpec: slug: str; name: str; description: str`
  - `@dataclass class ChapterSpec: key: str; title: str; description: str; skills: list[SkillSpec]`
  - `@dataclass class CourseSpec: slug: str; course_code: str; title: str; short_description: str; detailed_description: str; difficulty_level: str; estimated_duration: str; is_free: bool; chapters: list[ChapterSpec]; source_hash: str`
  - `@dataclass class LessonSpec: source: str; number: int; slug: str; title: str; intro: str; chapter: str; is_chapter_quiz: bool; estimated_duration: str; cards: list[dict[str, Any]]; source_hash: str` (`cards` already in StreamField raw form `{"type": ..., "value": ...}`, JSON-text fields serialised with `json.dumps`, `concept_card.lesson` still a slug).
  - `read_course(course_dir: Path) -> tuple[CourseSpec | None, list[LessonSpec], list[Problem]]`.
- File keys use the model's field names (`detailed_description`, not the spec's `description`). A struct block card is `{"type": t, ...fields}`; a non-struct block (`text`, `heading`) is `{"type": t, "value": ...}`. The JSON-text fields are `solutions`, `alternative_solutions`, `ai_hints`, `choices`, `ai_explanations`, `distractors`.

- [ ] **Step 1:** Tests, each writing files into a `tempfile.TemporaryDirectory()`:
  - `test_reads_a_valid_course_and_orders_lessons_by_prefix` (`02-b.json` before `10-a.json` by number, `number` taken from the prefix).
  - `test_json_text_fields_are_serialised` (`solutions: {"1": "<p>"}` → `'{"1": "<p>"}'`).
  - `test_reports_every_problem_in_one_pass`: a missing `course_code`, an unknown card type, a lesson naming an unknown chapter key and a bad file name (`intro.json`, no `NN-` prefix); all four problems come back, each with its path.
  - `test_refuses_disallowed_rich_text` (`<script>`, `<p class="x">`, `<a href="javascript:x">`) with `where` naming the card.
  - `test_refuses_duplicate_chapter_keys_skill_slugs_and_lesson_slugs`.
  - `test_refuses_invalid_json_with_line_number`.
  - `test_source_hash_changes_with_the_file_bytes`.
- [ ] **Step 2:** Run `apps.blog.course_import.tests.test_files`; they fail.
- [ ] **Step 3:** Implement. Rich-text values are found from the block definitions (`LessonPage.content.field.stream_block` child blocks that are `RichTextBlock`, plus `intro` and `detailed_description`) and checked with `html.parser.HTMLParser`, never by regex.
- [ ] **Step 4:** Tests pass.
- [ ] **Step 5:** Commit `feat(import): read and check course files`.

### Task 4: Importing the course outline

**Files:**
- Create: `apps/blog/course_import/importer.py`
- Test: `apps/blog/course_import/tests/test_course_outline.py`

**Interfaces:**
- Consumes: `CourseSpec`, `Problem` (Task 3); `CourseImportRecord` (Task 2).
- Produces:
  - `@dataclass class ImportReport: database: str; created: list[str]; updated: list[str]; unchanged: list[str]; refused: list[str]; orphaned: list[str]; kept: list[str]` (human lines, e.g. `"lesson 03-images.json: live, not touched"`).
  - `class ImportProblems(Exception): problems: list[Problem]`.
  - `import_outline(spec: CourseSpec, report: ImportReport) -> CoursePage`: create under the single `LearningIndexPage` (a `Problem` if there are none or several), or update; publish via `save_revision()` then `revision.publish()`; ensure the restriction; write the course's record with `chapter_keys`. Chapter rows are matched through `chapter_keys`, skills by slug within the chapter; existing chapters and skills absent from the files are passed through unchanged so modelcluster keeps them, and each is added to `report.kept`.

- [ ] **Step 1:** Tests (a `LearningIndexPage` under root in `setUp`):
  - `test_creates_a_published_private_course` (live; `CoursePage.objects.live().public()` excludes it; restriction groups are Editors and Moderators).
  - `test_course_is_absent_from_the_course_list_api` (GET the course list endpoint as a learner; slug absent).
  - `test_reimport_keeps_chapter_and_skill_ids_after_rename_and_reorder` (create a lesson row linked to chapter 1, rename chapter 1's title and swap order in the spec, re-import: same ids, lesson's `chapter_id` unchanged).
  - `test_chapter_and_skill_missing_from_files_are_kept_and_reported`.
  - `test_refuses_a_public_course` (delete the restriction, re-import: untouched, in `report.refused`).
  - `test_refuses_a_course_edited_in_wagtail` (extra `save_revision()` after import).
  - `test_unchanged_course_saves_no_revision` (same hash).
  - `test_duplicate_course_code_is_a_problem`.
- [ ] **Step 2:** Run; they fail.
- [ ] **Step 3:** Implement `import_outline`.
- [ ] **Step 4:** Tests pass.
- [ ] **Step 5:** Commit `feat(import): course outline, published and private`.

### Task 5: Importing lessons, all or nothing

**Files:**
- Modify: `apps/blog/course_import/importer.py`
- Test: `apps/blog/course_import/tests/test_lessons.py`

**Interfaces:**
- Consumes: Task 1 `content_problems`, `order_problems`, `LessonSlot`; Task 3 `read_course`; Task 4 `import_outline`, `ImportReport`, `ImportProblems`.
- Produces: `import_course(course_dir: Path, *, dry_run: bool = False) -> ImportReport`. Order: `read_course`; resolve concept slugs to `ConceptLesson` ids (a `Problem` per unknown slug); build each lesson's `StreamValue` with `stream_block.to_python(raw)` and run `stream_block.clean()` plus `content_problems` with the allowed slugs computed from the spec's chapters (the named chapter's skills and every earlier chapter's, in the spec's order), so a first import is checked before any chapter row exists; run `order_problems` over every lesson in the files plus every other lesson already under the course; raise `ImportProblems` if anything failed. `dry_run` returns after this. Then in one transaction: `import_outline`, then each lesson: create as a draft (`live=False`) with `add_child` + `save_revision()`, or for a never-published, unedited lesson set the row fields, `save()`, then `save_revision()`; record the revision. A lesson with a record whose file is gone goes to `report.orphaned`.

- [ ] **Step 1:** Tests, each building a course folder in a temp dir:
  - `test_first_import_creates_draft_lessons_linked_to_chapters` (all `live=False`, numbers and chapters right).
  - `test_second_import_without_changes_is_all_unchanged` (revision counts identical).
  - `test_changed_lesson_updates_row_and_adds_revision` (moved chapter and new title reach the row).
  - `test_renamed_file_slug_updates_the_same_page` (record match wins over slug).
  - `test_live_lesson_is_refused` and `test_lesson_edited_in_wagtail_is_refused`.
  - `test_removed_file_is_reported_orphaned_and_kept`.
  - `test_one_bad_card_means_nothing_is_written` (five lessons, error in lesson 3 card 5: no pages, no records, problem names `03-...json` and `card 5`).
  - `test_publish_time_rules_apply_to_drafts` (a lesson not ending with a quiz is a problem).
  - `test_misplaced_skill_tag_is_a_problem` (tag from a later chapter).
  - `test_order_is_checked_across_the_whole_course` (chapter quiz not last in its chapter).
  - `test_unknown_concept_slug_is_a_problem`.
  - `test_dry_run_writes_nothing`.
- [ ] **Step 2:** Run; they fail.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Tests pass.
- [ ] **Step 5:** Commit `feat(import): draft lessons, all or nothing`.

### Task 6: The `import_course` command and the sample course

**Files:**
- Create: `apps/blog/management/commands/import_course.py`, `content/courses/README.md`, `content/courses/sample-html/course.json`, `content/courses/sample-html/lessons/01-…json` to `03-…json`, `content/courses/sample-html/check-fixtures/concepts.json`
- Test: `apps/blog/course_import/tests/test_command.py`

**Interfaces:**
- Consumes: `import_course`, `ImportReport`, `ImportProblems`.
- Produces: `manage.py import_course <dir> [--dry-run]`. Prints the database name first, then each `ImportReport` list under a heading, or every problem (`str(Problem)`), one per line, and exits with `CommandError` (status 1) when there are problems.
- Sample course: slug `sample-html`, `course_code` `SAMPLE-HTML`, two chapters, three lessons (two in chapter 1 with the quiz last, one quiz lesson in chapter 2). Across them: `text`, `heading`, `code_example`, `callout`, `quiz`, one HTML `fill_blank_code`, one HTML `multiple_choice_code`, one HTML `tap_build_code`, and a `concept_card` naming slug `sample-concept`. `check-fixtures/concepts.json` is a Django fixture for one `blog.conceptlesson` with that slug and a minimal HTML page (`<!doctype html><title>Sample</title><p>Sample concept</p>`).
- `content/courses/README.md`: the file format (keys, card shapes, JSON-text fields, rich-text tags), the owner's flow (check script, then `import_course` on the development database, then review and publish by removing the restriction), and that the importer never deletes.

- [ ] **Step 1:** Tests: `test_sample_course_imports_cleanly` (load `check-fixtures/concepts.json`, run the command on `content/courses/sample-html`, exit 0, 3 lessons created), `test_problems_exit_non_zero_and_list_each_problem`, `test_dry_run_prints_and_writes_nothing`, `test_output_names_the_database`.
- [ ] **Step 2:** Run; they fail.
- [ ] **Step 3:** Implement the command, write the sample course and README.
- [ ] **Step 4:** Tests pass; also run the command with `--dry-run` against the development database and read the output.
- [ ] **Step 5:** Commit `feat(import): import_course command and sample HTML course`.

### Task 7: Live preview on HTML and CSS puzzles

**Files:**
- Modify: `frontend/src/components/puzzle/PuzzleCard.tsx:57,126`, `frontend/src/components/puzzle/ResultPreview.tsx`
- Test: `frontend/src/components/puzzle/PuzzleCard.test.tsx`, plus the `FillBlankPuzzle` test file if one exists (else `frontend/src/components/code-editor/FillBlankPuzzle.test.tsx`)

**Interfaces:**
- `ResultPreview` gains `solved: boolean`; its bar reads `Your page` when false and `Result` when true; the iframe title follows (`Your page so far` / `Result of your HTML`). `showPreview` becomes `spec.language === 'html' || spec.language === 'css'`.

- [ ] **Step 1:** Tests: `shows the HTML preview before any answer, with gaps empty` (srcDoc contains the template text around an empty gap), `updates the preview as the learner types`, `labels the preview Result once correct`, `keeps the iframe sandbox empty`, `shows no preview for Python`, and on the exercise-page wrapper `exercise page shows the live preview for an HTML puzzle`.
- [ ] **Step 2:** `cd frontend && npx vitest run src/components/puzzle src/components/code-editor`; new tests fail.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Vitest passes; `npm run type-check` and `npm run lint` pass.
- [ ] **Step 5:** Commit `feat(puzzles): live preview for HTML and CSS`.

### Task 8: Check tooling: publish-for-check, script, Playwright

**Files:**
- Create: `apps/blog/management/commands/publish_course_for_check.py`, `scripts/check-course.sh`, `frontend/playwright.course-check.config.js`, `frontend/tests/course-check/course.spec.ts`
- Modify: `scripts/README.md`, `.claude/rules/wagtail-pages.md` (one line: new lesson content goes through `content/courses/` and `import_course`)
- Test: `apps/blog/course_import/tests/test_publish_for_check.py`

**Interfaces:**
- `COURSE_CHECK_DB = "learning_studio_coursecheck"` in `publish_course_for_check.py`. `manage.py publish_course_for_check <slug>`: first line of `handle` compares the database name and raises `CommandError` otherwise; then publishes every lesson's latest revision and deletes the course's view restrictions.
- `scripts/check-course.sh <course-dir>`: refuses without U34Bolt or `static/react/index.html`; `dropdb --if-exists` then `createdb` the check database; `migrate`; `create_wagtail_site`; `dumpdata blog.conceptlesson` from `learning_studio` loaded into the check database, then any `<course-dir>/check-fixtures/*.json`; `import_course`; `publish_course_for_check`; creates a superuser `coursecheck` with a random password passed to Playwright by environment variable only; `runserver 8010` in the background; `npx playwright test -c playwright.course-check.config.js` with `COURSE_DIR`, `COURSE_CHECK_OUT`, `COURSE_CHECK_PASSWORD`; then always (trap) stops the server and drops the database. Every `manage.py` call sets `DB_NAME=learning_studio_coursecheck` except the `dumpdata` read.
- The spec reads the course files, logs in, and per lesson: opens `/courses/<course>/lessons/<lesson>` (confirm the route in `frontend/src` routes), steps through every card, answers scored cards from the files (types fill blanks, taps choices and tokens in order, picks the quiz's `correct_answer`), waits for a concept card's iframe to load, screenshots each card as `<NN>-<lesson>-card-<k>.png`, and screenshots the chapter-complete and course-complete screens. Then as editor it opens each page's Wagtail edit view, clicks Save draft (the lessons) or Publish (the course), and fails on any error message. It writes `report.md` (pass/fail per lesson, first failure in full) into `COURSE_CHECK_OUT`.

- [ ] **Step 1:** Tests `test_refuses_on_any_other_database` (default test database name: `CommandError`, no page changed) and `test_publishes_lessons_and_removes_restriction` (override `settings.DATABASES` name in the test to `COURSE_CHECK_DB` with `override_settings`, or patch the name lookup).
- [ ] **Step 2:** Run; they fail.
- [ ] **Step 3:** Implement the command, the script, the config and the spec.
- [ ] **Step 4:** Tests pass. Then run `scripts/check-course.sh content/courses/sample-html` for real (outside the sandbox if `createdb`/`dropdb` or the port need it); it passes; read `report.md` and look at the screenshots; confirm `learning_studio_coursecheck` no longer exists afterwards.
- [ ] **Step 5:** Commit `feat(import): course check on a throwaway database`.

### Task 9: Full CI run and PR

- [ ] Backend: `mypy apps/ --config-file=mypy.ini`, `manage.py check`, `makemigrations --check`, `pre-commit run --all-files` twice, full `manage.py test`.
- [ ] Frontend: `npm run type-check`, `npm run lint`, `npx vitest run`, `npm run build`.
- [ ] One `/code-review` pass on the branch diff; fix real findings; re-run the tests they touch.
- [ ] Push and open the PR, body ending with the Claude Code line; send the owner the sample check's screenshots.
