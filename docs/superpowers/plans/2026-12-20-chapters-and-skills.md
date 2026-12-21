# Chapters and Skills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Courses get ordered chapters with skills; lessons belong to a chapter and can be its quiz; quiz and puzzle cards carry a skill tag; the course and lesson pages show chapters, "Next up" and chapter/course end screens.

**Architecture:** Chapters and skills are cluster children of `CoursePage` (`CourseChapter` → `CourseSkill`), edited in the course editor. `LessonPage` gets a `chapter` foreign key and an `is_chapter_quiz` flag; lessons stay direct children of the course, so no lookup changes. The rules (lesson order, quiz placement, skill tags) live as pure functions in `apps/blog/chapters.py`, called by the lesson and course forms. The two API views gain chapter fields; two new React components render them.

**Tech Stack:** Django 6.1, Wagtail 8.1.1 (modelcluster, InlinePanel, StreamField), DRF, React 19 + TypeScript 6, Vitest, Playwright (Python) for the browser check.

**Spec:** `docs/superpowers/specs/2026-12-20-chapters-and-skills-design.md` (read it first; this plan argues from it).

## Global Constraints

- Every chapter is open: no locking, no pass marks, no "you failed" wording anywhere.
- A course with no chapters keeps working: its lessons list in order, ungrouped.
- Skill tags are slugs (`CharBlock`, `required=False`) on exactly the four `SCORED_CARD` blocks: `quiz`, `fill_blank_code`, `multiple_choice_code`, `tap_build_code`.
- Editor rules are deferred for drafts (`self.is_deferred_validation`), like the existing final-quiz rule.
- Exercise pages get no chapter and no skill tags. The `create-exercise` skill is unchanged.
- `CoursePage.syllabus` is removed.
- Lesson lists everywhere are live, public `LessonPage`s in `lesson_number`, then `path`, order.
- Migrations: `makemigrations blog` only; the missing-migration check must pass.
- New Python carries type hints (`mypy apps/ --config-file=mypy.ini` clean). New UI is `.tsx`.
- Every `manage.py` command needs `DJANGO_SETTINGS_MODULE=learning_community.settings.development`; Docker must be running for `manage.py test`. Run tests serially (no `--parallel`).
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Before the PR: `pre-commit run --all-files` twice, mypy, backend tests, `npm run type-check && npm run lint && npm test && npm run build` in `frontend/`, and one `/code-review` pass on the diff.

## Review Focus

1. **A lesson moved to another course** keeps a `chapter` that belongs to its old course. Expected: both API views ignore a chapter whose `page_id` isn't this course (the lesson shows as chapterless). Test in Task 4 and Task 5.
2. **A chapter deleted from the course** while a lesson is still `is_chapter_quiz=True`. Expected: the lesson shows as a plain chapterless lesson (`chapter: null` in both views, so no end screen fires). Test in Task 4.
3. **A chapter with no live lessons yet** (pipeline drafts). Expected: the chapter is listed with `lessons: []` and `quiz_lesson: null`, and it never becomes `is_last`. Test in Task 4.
4. **Draft lessons** are excluded from `lessons`, `chapters[].lessons`, `next_lesson` and from the order rule's view of the course. Tests in Task 3 and Task 4.
5. **A learner who finished every lesson**: `next_lesson` is null and the main button reads "Review course" and goes to the first lesson. Tests in Task 4 and Task 6.

---

## File Structure

- Create `apps/blog/chapters.py`: the pure rule functions (order, skill tags, allowed skills) and the course-form class. One responsibility: chapter rules.
- Create `apps/blog/test_chapters.py`: model, form and rule tests.
- Modify `apps/blog/models.py`: `CourseChapter`, `CourseSkill`, `LessonPage.chapter`, `LessonPage.is_chapter_quiz`, the `skill` field on four blocks, remove `syllabus`, panels, `LessonPageForm` additions, `CoursePage.base_form_class`.
- Create `apps/blog/migrations/00NN_chapters_and_skills.py` (generated).
- Modify `apps/api/views/wagtail.py`: `course_detail`, `lesson_detail`.
- Create `apps/api/tests/test_course_chapters.py`: API tests for both views.
- Modify `apps/api/tests/test_lesson_detail.py`: its query count.
- Create `frontend/src/components/course/CourseLessons.tsx` and `CourseLessons.test.tsx`: the lessons section of the course page.
- Create `frontend/src/components/lesson/ChapterComplete.tsx` and `ChapterComplete.test.tsx`: the chapter-complete screen.
- Modify `frontend/src/pages/WagtailCourseDetailPage.jsx`, `frontend/src/pages/WagtailLessonPage.jsx`, `frontend/src/utils/schema.js`, and their tests.

Work happens in a new worktree on branch `feat/chapters-and-skills` cut from `main` (after PR #195 is merged, or from `main` regardless: the plan and spec are only docs).

---

### Task 1: Spike the nested skills panel

Decides between the two skill storages the spec allows. Throwaway: nothing from this task is committed.

**Files:** scratch only (a temporary edit to `apps/blog/models.py` and a throwaway migration, both reverted).

- [ ] **Step 1:** Add `CourseChapter(Orderable, ClusterableModel)` with `page = ParentalKey("blog.CoursePage", related_name="chapters")` and `title`, plus `CourseSkill(Orderable)` with `chapter = ParentalKey(CourseChapter, related_name="skills")` and `slug`/`name`. `CourseChapter.panels = [FieldPanel("title"), InlinePanel("skills")]`, and add `InlinePanel("chapters")` to the course's content panels. Run `makemigrations blog` and `migrate` against the development database.
- [ ] **Step 2:** Run the dev server, open a course in Wagtail admin and, in the browser, check:
  - adding two chapters with two skills each, then saving;
  - reordering skills inside a chapter, then saving;
  - deleting one skill and one chapter, then saving;
  - publishing, then reopening the editor and checking every change stuck.
- [ ] **Step 3:** Record the result in the PR description later, as "Nested InlinePanel: works" or "fails: <what>". Then revert the models edit, run `migrate blog <previous migration>`, and delete the throwaway migration file.
- [ ] **Step 4:** If it failed, Task 2 uses the fallback: `CourseChapter.skills` is a StreamField of `StructBlock([("slug", CharBlock(max_length=60)), ("name", CharBlock(max_length=80)), ("description", CharBlock(required=False))])`, and `skills_of(chapter)` (Task 2) reads it. Every later task goes through `skills_of`, so nothing else changes.

### Task 2: Models, migration and the course form

**Files:**
- Modify: `apps/blog/models.py`
- Create: `apps/blog/chapters.py`, `apps/blog/test_chapters.py`
- Create: the generated migration

**Interfaces:**
- Produces:
  - `CourseChapter`: fields `page` (ParentalKey to CoursePage, `related_name="chapters"`), `title: CharField(max_length=120)`, `description: TextField(blank=True)`, `sort_order` (from `Orderable`). `__str__` returns the title.
  - `CourseSkill` (if the spike passed): `chapter` (ParentalKey, `related_name="skills"`), `slug: SlugField(max_length=60)`, `name: CharField(max_length=80)`, `description: CharField(max_length=200, blank=True)`, `sort_order`.
  - `LessonPage.chapter: ForeignKey(CourseChapter, null=True, blank=True, on_delete=SET_NULL, related_name="lessons")` and `LessonPage.is_chapter_quiz: BooleanField(default=False)`.
  - In `apps/blog/chapters.py`:
    - `SkillInfo = NamedTuple("SkillInfo", [("slug", str), ("name", str)])`
    - `skills_of(chapter: CourseChapter) -> list[SkillInfo]`, in order.
    - `class CoursePageForm(WagtailAdminPageForm)`, set as `CoursePage.base_form_class`.

- [ ] **Step 1: Write the failing tests** in `apps/blog/test_chapters.py`. Build a course with `root.add_child(instance=CoursePage(...))`, copying the setup in `apps/blog/tests.py` `FinalQuizRuleTests.setUp`.
  - `test_chapters_keep_their_order`: create chapters "B" (sort_order 1) and "A" (sort_order 0); `[c.title for c in course.chapters.all()] == ["A", "B"]`.
  - `test_skills_of_lists_a_chapters_skills_in_order`: `skills_of(chapter) == [SkillInfo("write-a-link", "Write a link"), SkillInfo("link-text", "Write link text")]`.
  - `test_deleting_a_chapter_leaves_its_lessons_chapterless`: after `chapter.delete()`, `lesson.refresh_from_db(); lesson.chapter is None`.
  - `test_course_form_refuses_a_skill_slug_used_twice`: course form data with two chapters both holding skill slug `write-a-link`; `form.is_valid()` is False and the error contains `Skill "write-a-link" is used more than once`.
  - `test_the_quiz_block_carries_a_skill`: a LessonPage saved with a quiz block whose value includes `"skill": "write-a-link"` reads back `page.content[0].value["skill"] == "write-a-link"`; repeat for `fill_blank_code`, `multiple_choice_code` and `tap_build_code`, using the minimal valid values from `apps/api/tests/test_puzzle_blocks.py`.
  - `test_course_has_no_syllabus`: `not hasattr(CoursePage, "syllabus")`.

  Build the course form the way `FinalQuizRuleTests.form` builds the lesson form: `CoursePage.get_edit_handler().get_form_class()` with `nested_form_data` and `inline_formset` from `wagtail.test.utils.form_data`. Nested skills need `inline_formset` inside the chapter's dict.

- [ ] **Step 2:** Run `.venv/bin/python manage.py test apps.blog.test_chapters`. Expected: import errors or FAIL.
- [ ] **Step 3: Implement.**
  - Add the models and fields above.
  - Add `("skill", blocks.CharBlock(required=False, max_length=60, help_text="The skill this card tests: a skill slug from this lesson's chapter or an earlier one"))` as the last field of the four scored blocks.
  - Panels:
    - `CoursePage`: `InlinePanel("chapters", heading="Chapters", label="Chapter")` where `FieldPanel("syllabus")` was. Remove `syllabus` and that panel.
    - `CourseChapter`: `FieldPanel("title")`, `FieldPanel("description")`, `InlinePanel("skills", label="Skill")`.
    - `LessonPage`: `FieldPanel("chapter")` and `FieldPanel("is_chapter_quiz")` next to `lesson_number`, with help text "Lessons in a chapter must be numbered one after another, with the chapter quiz last. A chapter added to the course shows here once the course is saved."
  - `CoursePageForm.clean` walks the chapters formset (`self.formsets["chapters"]`) and each chapter form's nested `skills` formset, skipping forms marked for deletion. It collects slugs and reports duplicates on the course with `self.add_error(None, f'Skill "{slug}" is used more than once in this course.')`. The chapter-order check is added in Task 3.
  - Then run `makemigrations blog --name chapters_and_skills` and `migrate`.
- [ ] **Step 4:** Run `manage.py test apps.blog.test_chapters apps.blog.tests apps.api.tests.test_course_detail`. Expected: all pass. A test or view still reading `syllabus` fails here; remove that reference. The `course_detail` key goes in Task 4, so delete the line now with a `# chapters replace this in course_detail` note only if a test forces it.
- [ ] **Step 5:** Run `manage.py makemigrations --check --dry-run`. Expected: "No changes detected".
- [ ] **Step 6: Commit** (`feat(courses): chapters and skills on the course`).

### Task 3: Lesson editor rules

**Files:**
- Modify: `apps/blog/chapters.py`, `apps/blog/models.py` (`LessonPageForm`, `CoursePageForm`)
- Test: `apps/blog/test_chapters.py`

**Interfaces:**
- Consumes: Task 2's models and `skills_of`.
- Produces (in `apps/blog/chapters.py`):
  - `LessonSlot = NamedTuple("LessonSlot", [("title", str), ("number", int), ("chapter_id", int | None), ("is_quiz", bool)])`
  - `order_problems(lessons: list[LessonSlot], chapter_order: list[int]) -> list[str]`
  - `allowed_skills(chapter: CourseChapter) -> set[str]`: the slugs of this chapter and every chapter before it in the same course.
  - `skill_problems(content: StreamValue, allowed: set[str]) -> list[str]`

`order_problems` algorithm, which the signature doesn't fix:
1. Sort `lessons` by `number`, then drop those with `chapter_id is None`.
2. Walk them. A chapter id that appears again after a different chapter's run gives `"{title}: lessons of a chapter must be numbered one after another."`.
3. The sequence of distinct chapter runs must follow `chapter_order`. A run whose chapter comes before the previous run's chapter gives `"{title}: its chapter comes earlier in the course than the lessons before it."`.
4. A chapter's lesson with `is_quiz` that isn't the last of its run gives `"{title}: the chapter quiz must be its chapter's last lesson."`.
5. Two quiz lessons in one chapter give `"{title}: this chapter already has a quiz lesson."`.
6. `is_quiz` with `chapter_id is None` gives `"{title}: a chapter quiz needs a chapter."`.

`skill_problems` numbers the scored cards the way the final-quiz rule numbers quizzes: "Card 3 (quiz)". It reports `"Card 3 (quiz) has no skill."` or `"Card 3 (quiz): "{slug}" isn't a skill of this chapter or an earlier one."`. It skips blocks not in `SCORED_CARD`, which is imported from `apps/api/services/lesson_points.py`. If that import would be circular, move `SCORED_CARD` into `apps/blog/chapters.py` and import it from there in `lesson_points.py`.

- [ ] **Step 1: Write the failing tests.**
  - `order_problems` unit tests, each one assertion on the returned list:
    - `test_order_accepts_consecutive_chapters_with_quiz_last`
    - `test_order_accepts_chapterless_lessons_anywhere`
    - `test_order_refuses_a_split_chapter`
    - `test_order_refuses_chapters_out_of_course_order`
    - `test_order_refuses_a_quiz_that_is_not_last`
    - `test_order_refuses_two_quizzes_in_a_chapter`
    - `test_order_refuses_a_quiz_without_a_chapter`
  - Lesson form tests, built like `FinalQuizRuleTests.form`, with `chapter` and `is_chapter_quiz` added to the data:
    - `test_publishing_needs_a_skill_on_every_scored_card`: the error contains `Card 2 (quiz) has no skill.`
    - `test_publishing_refuses_a_skill_from_a_later_chapter`
    - `test_a_chapter_quiz_may_test_an_earlier_chapters_skill`: valid.
    - `test_a_lesson_without_a_chapter_needs_no_skills`: valid.
    - `test_the_chapter_list_offers_only_this_courses_chapters`: `form.fields["chapter"].queryset` excludes another course's chapter.
    - `test_a_chapter_from_another_course_is_refused`: posting the other course's chapter id is invalid.
    - `test_a_draft_skips_the_chapter_rules`: draft with untagged cards and a split chapter is valid.
    - `test_draft_lessons_do_not_count_for_the_order_rule`: a draft lesson 2 in chapter B between live lessons 1 and 3 of chapter A does not make lesson 3's form invalid (Review Focus 4).
    - `test_publishing_refuses_a_split_chapter_against_live_lessons`: a live lesson 1 in chapter A, a live lesson 2 in chapter B, and the form for lesson 3 in chapter A is invalid.
  - Course form test `test_reordering_chapters_is_refused_when_it_breaks_live_lessons`: two chapters with live lessons 1 (A) and 2 (B). Submitting the course with B ordered before A is invalid, and the error names lesson 1 or 2.
- [ ] **Step 2:** Run `manage.py test apps.blog.test_chapters`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - `LessonPageForm.__init__`: limit `self.fields["chapter"].queryset` to `CourseChapter.objects.filter(page=course)`. The course is `self.parent_page` for a new page, else `self.instance.get_parent()`.
  - `LessonPageForm.clean`: when not deferred and a chapter is set, run `skill_problems(content, allowed_skills(chapter))` into the same `content` error list as the quiz rule. Then run `order_problems` over the course's other live lessons, read with `.exclude(pk=self.instance.pk)`, plus this lesson's slot from the cleaned data, and add the result to `self.add_error(None, ...)`. A chapter whose `page_id` isn't the course adds `self.add_error("chapter", "Pick a chapter of this lesson's own course.")`.
  - `CoursePageForm.clean`: read the submitted chapter order from the formset's ordering. Chapters that are new in this submission have no id yet, so skip them; existing ones are listed in the submitted order. Run `order_problems` over the course's live lessons, if the instance has a pk.
- [ ] **Step 4:** Run `manage.py test apps.blog`. Expected: all pass, the old final-quiz tests included.
- [ ] **Step 5: Commit** (`feat(courses): editor rules for chapters and skill tags`).

### Task 4: Course detail API

**Files:**
- Modify: `apps/api/views/wagtail.py` (`course_detail`)
- Test: create `apps/api/tests/test_course_chapters.py`

**Interfaces:**
- Consumes: Task 2's models and `skills_of`.
- Produces: the response keys `lessons`, `chapters` and `next_lesson`, exactly as below. Tasks 6 and 7 read them.

```json
"lessons": [{"slug": "s", "title": "t", "lesson_number": 1, "completed": false}],
"chapters": [{"id": 3, "title": "Links", "description": "",
              "skills": [{"slug": "write-a-link", "name": "Write a link"}],
              "lessons": ["s"], "quiz_lesson": "s" , "quiz_done": false}],
"next_lesson": "s"
```

- For anonymous visitors, `completed` and `quiz_done` are `false` and `next_lesson` is `null`.
- A lesson whose `chapter.page_id != course.id`, or whose chapter is null, is in no chapter's list.
- `quiz_lesson` is the slug of a live lesson in that chapter with `is_chapter_quiz`, else `null`.
- `syllabus` is removed from the response.

- [ ] **Step 1: Write the failing tests** (setUp copies `CourseDetailLessonCountTests`). Build two chapters, skills, and lessons 1–2 in chapter A (2 is the quiz), 3 in chapter B, 4 chapterless, 5 a draft in B.
  - `test_visitor_gets_lessons_and_chapters`: `[l["slug"] for l in data["lessons"]] == ["l1","l2","l3","l4"]`, chapter A's `lessons == ["l1","l2"]` and `quiz_lesson == "l2"`, chapter B's `lessons == ["l3"]` and `quiz_lesson is None`, and `next_lesson is None`.
  - `test_learner_gets_completed_marks_and_next_lesson`: with `WagtailLessonProgress` for l1 and l2, `completed` is true for l1 and l2, chapter A has `quiz_done` true, and `next_lesson == "l3"`.
  - `test_next_lesson_is_null_when_everything_is_done`
  - `test_a_chapter_with_no_live_lessons_is_listed_empty`
  - `test_a_lesson_whose_chapter_belongs_to_another_course_is_chapterless` (Review Focus 1)
  - `test_a_quiz_flag_without_a_chapter_is_ignored` (Review Focus 2)
  - `test_a_course_without_chapters_lists_its_lessons`: `chapters == []` and the lessons are in order.
  - `test_query_count_does_not_grow_with_chapters`: count the queries for a learner with 1 chapter and 2 lessons, then for 3 chapters and 6 lessons. The two counts are equal (use `CaptureQueriesContext` twice).
- [ ] **Step 2:** Run `manage.py test apps.api.tests.test_course_chapters`. Expected: FAIL.
- [ ] **Step 3: Implement.** Three queries:
  - the lessons: `LessonPage.objects.live().public().child_of(course).only("id","title","slug","lesson_number","chapter_id","is_chapter_quiz","path").order_by("lesson_number","path")`;
  - the chapters, with `course.chapters.all()` prefetching `skills` (one more query);
  - for a signed-in learner, one `WagtailLessonProgress.objects.filter(user=..., lesson_id__in=ids).values_list("lesson_id", flat=True)`.

  Build the payload in a helper `_course_chapters(course, lessons, done_ids) -> tuple[list[dict], list[dict], str | None]` placed next to `_lesson_link`.
- [ ] **Step 4:** Run `manage.py test apps.api.tests.test_course_chapters apps.api.tests.test_course_detail apps.api.tests.test_query_performance`. Expected: PASS. If an existing query-count test for `course_detail` changes, update its number and its comment to name the new queries.
- [ ] **Step 5: Commit** (`feat(api): chapters, lessons and next lesson on the course`).

### Task 5: Lesson detail API

**Files:**
- Modify: `apps/api/views/wagtail.py` (`lesson_detail`), `apps/api/tests/test_lesson_detail.py`
- Test: `apps/api/tests/test_course_chapters.py`

**Interfaces:**
- Produces: `"chapter": {"title": str, "number": int, "is_quiz": bool, "is_last": bool, "skills": [{"slug": str, "name": str}]} | null`.
  - `number` is the chapter's 1-based position among the course's chapters.
  - `is_quiz` is `lesson.is_chapter_quiz`.
  - `is_last` is true only if `is_quiz` is true and the chapter is the last one, in chapter order, that has a live quiz lesson.
  - `skills` is an addition to the spec's shape: the chapter-complete screen lists them.
  - `null` when the lesson has no chapter or its chapter belongs to another course.

- [ ] **Step 1: Write the failing tests** in `test_course_chapters.py` (class `LessonChapterTests`):
  - `test_a_lesson_names_its_chapter`: number 2, title "Forms".
  - `test_the_last_chapters_quiz_is_last`: `is_last` true.
  - `test_an_earlier_chapters_quiz_is_not_last`.
  - `test_is_last_skips_a_final_chapter_without_a_quiz`: three chapters, the third has no quiz lesson, so the second chapter's quiz is `is_last`.
  - `test_a_chapterless_lesson_has_no_chapter`.
  - `test_a_chapter_from_another_course_is_ignored` (Review Focus 1).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The lesson-list query already loads `chapter_id` and `is_chapter_quiz`: remove neither from it, since `defer` leaves them loaded.
  - Add one query for `course.chapters.all()` with `prefetch_related("skills")`. That makes two queries in all.
  - Work out `number` and `is_last` from the chapters and the lesson list in Python.
- [ ] **Step 4:** In `test_lesson_detail.py` `test_query_count`, change `assertNumQueries(5)` to 7 and extend the comment: "…, the course's chapters and their skills". Run `manage.py test apps.api.tests.test_lesson_detail apps.api.tests.test_course_chapters`. Expected: PASS.
- [ ] **Step 5: Commit** (`feat(api): the lesson's chapter`).

### Task 6: Course page

**Files:**
- Create: `frontend/src/components/course/CourseLessons.tsx`, `CourseLessons.test.tsx`
- Modify: `frontend/src/pages/WagtailCourseDetailPage.jsx` (replace the syllabus section at about lines 412–440; the main button at about lines 566–575), `frontend/src/utils/schema.js`, `frontend/src/pages/WagtailCourseDetailBanner.test.tsx` if its fixture needs `lessons`/`chapters`

**Interfaces:**
- Consumes: Task 4's keys.
- Produces: `export default function CourseLessons(props: { courseSlug: string; lessons: CourseLesson[]; chapters: CourseChapter[]; nextLesson: string | null }): JSX.Element`, with exported types `CourseLesson` and `CourseChapter` matching Task 4's JSON. It links lessons to `/courses/${courseSlug}/lessons/${slug}`; check `frontend/src/App` routes for the exact lesson path.

- [ ] **Step 1: Write the failing tests** (`CourseLessons.test.tsx`, React Testing Library):
  - `groups lessons under numbered chapters`: headings "Chapter 1: Links" and "Chapter 2: Forms", and each chapter's skill names are visible.
  - `lists chapterless lessons under Other lessons`.
  - `lists lessons in order with no chapters`: no "Chapter" heading.
  - `marks completed lessons and Next up`: the completed lesson has accessible text "Done", and the next one has "Next up".
  - `shows a done chapter quiz`: the text "Chapter quiz done".
  - `never shows lock or failure wording`: `queryByText(/locked|failed/i)` is null.
  - In the page test (`WagtailCourseDetailBanner.test.tsx` or a new `WagtailCourseDetailPage.test.tsx`), the main button for an enrolled learner:
    - reads "Start course" with no progress;
    - reads "Continue" and links to `next_lesson` mid-course;
    - reads "Review course" and links to the first lesson when `next_lesson` is null and lessons exist.
- [ ] **Step 2:** Run `cd frontend && npx vitest run src/components/course src/pages/WagtailCourseDetail`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `CourseLessons` uses the redesign's tokens: read DESIGN.md and an existing course-page section for the classes in use, and give it the project's crafting-ui/Impeccable pass.
  - In the page, swap the syllabus section for `<CourseLessons …/>`.
  - Change the button as in the spec: the exercise target is kept only when `lessons` is empty.
  - In `schema.js`, build `syllabusSections` from `course.chapters` when present, else from `course.lessons`.
- [ ] **Step 4:** Run `npx vitest run`, `npm run type-check` and `npm run lint`. Expected: all pass.
- [ ] **Step 5: Commit** (`feat(course-page): lessons grouped by chapter with Next up`).

### Task 7: Lesson page chapter label and end screens

**Files:**
- Create: `frontend/src/components/lesson/ChapterComplete.tsx`, `ChapterComplete.test.tsx`
- Modify: `frontend/src/pages/WagtailLessonPage.jsx` (`handleLessonFinished` at about line 364; the `ConfettiCelebration` at about line 617), `frontend/src/pages/WagtailLessonPage.test.tsx`

**Interfaces:**
- Consumes: Task 5's `chapter`; `navigation.next` from the existing response.
- Produces: `ChapterComplete(props: { open: boolean; chapterNumber: number; chapterTitle: string; skills: { name: string }[]; nextHref: string | null; onClose: () => void }): JSX.Element | null`. It's a dialog (`role="dialog"`, focus moved in, Escape closes). It reads "Chapter {n} complete: {title}", lists the skills under "Skills practised", and its primary button is "Next chapter" → `nextHref` (hidden when null).

- [ ] **Step 1: Write the failing tests.**
  - `ChapterComplete.test.tsx`:
    - `names the chapter and its skills`;
    - `links Next chapter to the next lesson`;
    - `hides Next chapter when there is none`;
    - `closes on Escape`.
  - `WagtailLessonPage.test.tsx`:
    - `shows the chapter label`: the text "Chapter 2 · Forms" appears above the title;
    - `finishing a chapter quiz opens the chapter screen`;
    - `finishing the last chapter quiz shows course complete`: the title is "Course Complete!" and the message names the course title from `lesson.course.title`, not "Interactive Python Fundamentals";
    - `a lesson titled Final Assessment in a course without chapters shows no end screen`.

  Drive "finishing" the same way the existing test reaches `handleLessonFinished`.
- [ ] **Step 2:** Run `npx vitest run src/components/lesson src/pages/WagtailLessonPage`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Delete the regex.
  - In `handleLessonFinished`:
    - when `lesson.chapter?.is_quiz && lesson.chapter.is_last`, show the course screen;
    - when it's a quiz but not the last, open `ChapterComplete` with `nextHref` from `navigation.next`;
    - otherwise show nothing.
  - Render the label `Chapter {number} · {title}` above the lesson title when `lesson.chapter` is set.
  - Replace the course-complete message's hard-coded course name with the lesson's course title.
- [ ] **Step 4:** Run `npx vitest run`, `npm run type-check`, `npm run lint` and `npm run build`. Expected: all pass.
- [ ] **Step 5: Commit** (`feat(lessons): chapter label and chapter-complete screen`).

### Task 8: Browser check, full checks and PR

**Files:** none committed, except fixes found here.

- [ ] **Step 1:** In a throwaway database (`createdb learning_studio_chapters`, `DB_NAME=learning_studio_chapters`, then `migrate`), create a two-chapter test course with a `manage.py shell` script kept in the session scratchpad. The course has:
  - chapter A with two lessons, the second its quiz;
  - chapter B with one lesson and a quiz lesson;
  - every scored card tagged;
  - everything published through `LessonPage.get_edit_handler().get_form_class()` so the editor rules run.
- [ ] **Step 2:** Run `npm run build`, then `runserver` against that database. With Python Playwright, sign in as the test user, open the course page and check the grouping and "Next up". Step through lesson A1 and the A quiz: the chapter screen appears with A's skills. Then step through B, checking that course complete appears. Enter React through `/dashboard` and `pushState`, per memory "Browser-check React under Django". Save screenshots to `/Volumes/U34Bolt/learning_studio/tmp/chapters-check/` (check the drive is mounted first) and send the course page, chapter screen and course screen to the owner.
- [ ] **Step 3:** Open the test course and one lesson in Wagtail admin and save each unchanged. Expected: no errors.
- [ ] **Step 4:** Run main's CI steps:
  - `pre-commit run --all-files` twice;
  - `.venv/bin/mypy apps/ --config-file=mypy.ini`;
  - `manage.py check`;
  - `manage.py makemigrations --check --dry-run`;
  - `manage.py test` (serial);
  - in `frontend/`: `npm run type-check && npm run lint && npm test && npm run build`.

  Expected: all clean.
- [ ] **Step 5:** Run one `/code-review` pass on the branch diff, fix the real findings, and re-run the tests they touch.
- [ ] **Step 6:** Push `feat/chapters-and-skills`, then open a PR with the spike result, the checks run and the screenshots. Bind it to the session. Drop the throwaway database once the owner has seen the screenshots, after asking.
