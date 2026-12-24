# Course Opening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new learner is welcomed to a course, shown how lessons work, told what each chapter covers, and can see their progress on the Dashboard.

**Architecture:** The welcome is data on the course page, written in `course.json`, checked by the importer and drawn by one full-screen React page. The server decides whether a learner is due it. The tour belongs to the app: its state is on the learner's profile and its pop-ups are drawn by the step player over its own controls. The Dashboard reads one new endpoint.

**Tech Stack:** Django 6.1, Wagtail 8.1.1, DRF, PostgreSQL; React 19, TypeScript 6, Tailwind 4, Vitest; Playwright for the course check.

**Spec:** `docs/superpowers/specs/2026-12-22-course-opening-design.md`. Drawings: https://claude.ai/artifact/1kE6EGHA3BPFnQunwP3tEc

## Global Constraints

- The wording is a draft the owner will revise. App-owned learner text lives in one constants file per feature (`dashboardCopy.ts`, `welcomeCopy.ts`, `tourCopy.ts`), and tests read those constants or use roles; no test spells out a sentence.
- Do not touch `content/courses/html/` or pull request 202. The HTML course's words wait for the owner's yes to the exact text.
- No character, course or world name in app code, skills or agents. `sample-html` uses its own bakery.
- Never show a percentage, a grade or "X of Y points" for a free course.
- New UI is `.ts`/`.tsx` in `frontend/src/`, styled with the existing tokens, right in all three themes, usable at 320px, by keyboard and by screen reader, and still under reduced motion.
- HTML goes through `sanitize_rich_text(expand_db_html(...))` on the server and `sanitizeHTML(..., { mode: 'rich' })` in React.
- Python is type-hinted; `mypy` stays clean. Every endpoint returns only the signed-in learner's own data, counts only live, public pages, and re-raises `Http404`.
- `manage.py` commands take `DJANGO_SETTINGS_MODULE=learning_community.settings.development`, main's `.venv/bin/python`, and in this worktree a throwaway `SECRET_KEY` in the environment, never written down. Never open or copy `.env`. Docker must be running.
- Commits end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Never commit `.impeccable/config.json`, `frontend/.vitest/` or `.superpowers/`.

## Review Focus

1. A learner presses Skip, leaves on lesson 1's first card (never saved) and returns next day: lesson 1 opens, not the welcome. (Task 4)
2. A lesson reopened straight onto a question the tour has not explained: the question pop-up shows, the opening three do not, and focus is in the pop-up. (Task 8)
3. Enrolling fails when "Start lesson 1" is pressed: the lesson still opens. (Task 5)
4. A course whose lessons are all done, all unpublished, or absent: the Dashboard has a sensible button and no "0 of 0" bar. (Tasks 1, 2)
5. A control taller than a phone screen, or scrolled out of view: the pop-up is still wholly on screen. (Task 8)

## Before Task 1

Add this worktree to the session's folders, so tests and builds can write here, then run `npm ci` in `frontend/`. Record a clean baseline: backend tests, `npm test`, `npm run type-check`.

## Files

| File | Responsibility |
|---|---|
| `apps/api/views/my_courses.py` (new) | The Dashboard endpoint |
| `apps/blog/welcome.py` (new) | Who is due the welcome; the welcome as JSON |
| `apps/blog/course_import/files.py`, `importer.py` | Read, check and store `welcome` |
| `frontend/src/pages/DashboardPage.tsx` (replaces `.jsx`) | The Dashboard |
| `frontend/src/components/dashboard/CourseProgress.tsx`, `dashboardCopy.ts` (new) | One course's panel; its words |
| `frontend/src/pages/CourseWelcomePage.tsx` (new) | The welcome's screens and buttons |
| `frontend/src/components/welcome/WelcomeScreen.tsx`, `welcomeTypes.ts`, `welcomeCopy.ts` (new) | One screen; types; words |
| `frontend/src/components/tutor/portraits.ts` (new) | Character id to still picture, moved out of `TutorAvatar.tsx` |
| `frontend/src/components/lesson/ChapterIntro.tsx` (new) | "In this chapter" |
| `frontend/src/components/tour/` (new) | `LessonTour.tsx`, `tourCopy.ts`, `placePopup.ts`, `useLessonTour.ts` |

---

### Task 1: The Dashboard endpoint

**Files:**
- Create: `apps/api/views/my_courses.py`, `apps/api/tests/test_my_courses.py`
- Modify: `apps/api/urls.py`, `apps/api/tests/test_query_performance.py`

**Interfaces:**
- Produces: `GET /api/v1/learning/my-courses/`, view `my_courses(request: Request) -> Response`, signed-in only, URL name `my-courses`:

```json
{"courses": [{
  "slug": "html", "title": "HTML", "is_free": true,
  "lessons_done": 3, "lesson_count": 8,
  "points": {"earned": 90, "possible": 90},
  "next_lesson": {"slug": "lists", "title": "Lists"},
  "chapters": [{"number": 1, "title": "Text", "lessons_done": 3, "lesson_count": 8, "quiz_done": false}],
  "skills": ["Paragraphs"]
}]}
```

`is_free` is `course.tutor_is_free`. `next_lesson` is the first unfinished lesson by `lesson_number, path`, or null. `points` sums `LessonScore` over the lessons counted. `skills` are the names from chapters whose quiz is done, in order. A chapter's `number` is its place in the course, as in `_lesson_chapter`.

- [ ] **Step 1: Write the failing tests** in `test_my_courses.py`, using `make_course` and `make_lesson` from `test_course_chapters.py`:
  - `test_visitor_is_refused`: 401 (or the status `lesson_progress` gives a visitor).
  - `test_counts_lessons_points_and_chapters`: two chapters, one with its quiz finished; every field above is asserted.
  - `test_only_my_own_progress`: another learner's progress and scores change nothing.
  - `test_unpublished_and_private_lessons_count_nowhere`: neither count, points nor next lesson includes one.
  - `test_left_course_is_absent_and_returns_with_its_progress`: delete the enrolment, then enrol again.
  - `test_unpublished_or_private_course_is_absent`.
  - `test_all_done_has_no_next_lesson` and `test_course_with_no_lessons`: `next_lesson is None`, counts 0.
  - `test_latest_activity_first`: a newer `WagtailLessonPosition.updated_at` puts its course above one with a newer enrolment.
  - In `test_query_performance.py`, `test_my_courses_query_count_does_not_grow`: the count with 1 course equals the count with 4, each with 2 chapters and 4 lessons.
- [ ] **Step 2: Run them; expect 404s and an import error.** `manage.py test apps.api.tests.test_my_courses apps.api.tests.test_query_performance`
- [ ] **Step 3: Implement.** One query per kind of thing across all courses: enrolments, live public courses, their lessons (match children by path prefix and depth, with one `Q` per course, content fields deferred), chapters with skills, progress, scores, positions. Do not call `child_of`, `_course_chapters` or `update_progress` per course. Activity is the later of `enrollment.last_activity` and the learner's newest position in the course.
- [ ] **Step 4: Run them again, and `mypy`; expect a pass.**
- [ ] **Step 5: Commit** `feat(api): a learner's own courses and progress`

### Task 2: The Dashboard page, and points in free courses

**Files:**
- Create: `frontend/src/pages/DashboardPage.tsx`, `DashboardPage.test.tsx`, `frontend/src/components/dashboard/CourseProgress.tsx`, `dashboardCopy.ts`
- Delete: `frontend/src/pages/DashboardPage.jsx`
- Modify: `frontend/src/pages/WagtailLessonPage.jsx` (two points lines), `WagtailLessonPage.test.tsx`

**Interfaces:**
- Consumes: Task 1's JSON.
- Produces: `CourseProgress({ course }: { course: MyCourse })`, type `MyCourse` exported from it; `pointsText(points: { earned: number; possible: number }, isFree: boolean): string` in `frontend/src/utils/points.ts`, giving `"90 points"` or `"84 of 90 points"`.

- [ ] **Step 1: Write the failing tests:**
  - `pointsText` for free and paid, and `"1 point"`.
  - Dashboard: a course shows its title, "3 of 8", a `progressbar` with `aria-valuenow=3` and `aria-valuemax=8`, and a Continue link to `/courses/html/lessons/lists`.
  - All lessons done: the button reviews the course and goes to `/courses/html`. No lessons: no bar, a link to `/courses/html`.
  - Four or more chapters: three show, a button with `aria-expanded` shows the rest.
  - No courses: a greeting and a link to `/courses`. The request fails: an error with a "Try again" button that refetches. Loading: `role="status"`.
  - "Explore courses" is always there.
  - Lesson page: with `course_is_free: true` the finished screen says `pointsText(POINTS, true)`; without it the current wording stays.
- [ ] **Step 2: Run; expect failures.** `npm test -- DashboardPage WagtailLessonPage points`
- [ ] **Step 3: Implement** to the Dashboard drawing. The three chapters shown when folded are the one holding the next lesson and its neighbours.
- [ ] **Step 4: Run tests, `npm run type-check`, `npm run lint`; expect a pass.**
- [ ] **Step 5: Commit** `feat(dashboard): show each course's progress`

### Task 3: A welcome in `course.json`

**Files:**
- Modify: `apps/blog/models.py` (`CoursePage`), `apps/blog/course_import/files.py`, `importer.py`, `content/courses/sample-html/course.json`, `content/courses/README.md`, `.claude/skills/course-outline/SKILL.md`
- Create: `apps/blog/migrations/0025_course_welcome.py`
- Test: `apps/blog/course_import/tests/test_files.py`, `test_course_outline.py`

**Interfaces:**
- Produces: `CoursePage.welcome: JSONField(default=list, blank=True)`, shown in Wagtail as `FieldPanel("welcome", read_only=True)`; `CourseSpec.welcome: list[dict[str, Any]]`; `WagtailCourseEnrollment.welcomed: BooleanField(default=False)` in the same migration.
- A screen, which can draw all five drawings:

| Key | Required | Meaning |
|---|---|---|
| `title` | yes | Plain text, at most 80 characters |
| `text` | no | List of plain paragraphs above the extra |
| one of `pictures`, `example`, `chapters`, `points`, `people` | no | The extra; two in one screen is a problem |
| `more_text` | no | List of plain paragraphs below the extra |

`pictures`: 1 to 6 character ids. `example`: `{"before": plain text, "after": rich text, "label": plain text}`, where `label` says in words what the picture shows. `chapters`: `true`. `points`: 1 to 4 of `{"title", "text"}`. `people`: 1 to 6 of `{"name", "picture", "line"}`. Character ids are the values of `UserProfile.TUTOR_CHOICES`. A paragraph is at most 400 characters, a course at most 8 screens, and every screen needs `text`, `more_text` or an extra.

- [ ] **Step 1: Write the failing tests:** a course with every extra reads and stores unchanged; no `welcome` stores `[]`; and one problem, naming `welcome screen N`, for each of: not a list, a screen that is not an object, no title, an unknown key, two extras, an unknown picture id, `chapters: false`, an empty screen, a paragraph too long, nine screens, forbidden HTML in `example.after`. Re-importing after only `welcome` changed updates the course and keeps it private; one with `welcome` removed stores `[]`. `sample-html` passes the dry run with its welcome.
- [ ] **Step 2: Run; expect failures.** `manage.py test apps.blog.course_import`
- [ ] **Step 3: Implement** `_read_welcome(fields: Fields, errors: FileProblems) -> list[dict[str, Any]]` with the existing `Fields` helpers, and set the field in `_set_fields`. Give `sample-html` three screens about its bakery: one with `example`, one with `chapters`, one with `points`. Document the table above in the README. In the outline skill, add "The welcome" as a part of `outline.md` after the chapters (what the course is, what they will make, what it covers, how it works, who is in it), list it among what section 5 shows the owner, and say it goes into `course.json` word for word after the yes. The skill edit needs a write outside the sandbox.
- [ ] **Step 4: Run tests, `makemigrations --check`, `mypy`; expect a pass.**
- [ ] **Step 5: Commit** `feat(courses): a welcome in course.json`

### Task 4: Who is due the welcome

**Files:**
- Create: `apps/blog/welcome.py`, `apps/api/tests/test_course_welcome.py`
- Modify: `apps/api/views/wagtail.py` (`course_detail`, `lesson_detail`, `wagtail_course_enroll`)

**Interfaces:**
- Consumes: `CoursePage.welcome`, `WagtailCourseEnrollment.welcomed`.
- Produces: `welcome_json(course: CoursePage) -> list[dict[str, Any]]` (with `example.after` sanitised) and `welcome_due(user: Any, course: CoursePage, lesson_ids: list[int]) -> bool`. `course_detail` gains `welcome` and `welcome_due`. `lesson_detail` gains `welcome_due`, true only for the course's first live lesson. `POST .../enroll/` accepts `{"welcomed": true}`, which sets the flag on a new or existing enrolment and is never unset by a request without it.

A learner is due it when the course has a welcome and they are signed in, not `welcomed`, and have no finished lesson and no saved position among `lesson_ids`.

- [ ] **Step 1: Write the failing tests:** due for a new learner on the course and on lesson 1, not on lesson 2; not due for a visitor (200, `false`), for a course without a welcome, after one finished lesson, with a saved position in any lesson, or once welcomed; **still not due with a later clock and no position saved** (Review Focus 1); another learner's progress does not matter; enrolling without the body stays due; `welcomed: "yes"` is a 400; `<script>` in a stored `example.after` does not come back; for a course without a welcome both views make the same number of queries as before.
- [ ] **Step 2: Run; expect failures.** `manage.py test apps.api.tests.test_course_welcome`
- [ ] **Step 3: Implement.** Return early before any query when `course.welcome` is empty or the user is anonymous. The 400 is decided outside the view's broad `except`.
- [ ] **Step 4: Run these, `test_course_detail`, `test_course_chapters`, `test_lesson_detail`, `test_query_performance` and `mypy`; expect a pass.**
- [ ] **Step 5: Commit** `feat(api): say when a learner is due a course's welcome`

### Task 5: The welcome page and the ways into it

**Files:**
- Create: `frontend/src/pages/CourseWelcomePage.tsx`, `CourseWelcomePage.test.tsx`, `frontend/src/components/welcome/*`, `frontend/src/components/tutor/portraits.ts`
- Modify: `frontend/src/App.jsx`, `contexts/AuthContext.jsx` (`isPublicPath`) and its test, `pages/WagtailCourseDetailPage.jsx` and test, `pages/WagtailLessonPage.jsx` and test, `components/tutor/TutorAvatar.tsx`, `apps/frontend/tests.py`

**Interfaces:**
- Consumes: Task 4's fields.
- Produces: route `/courses/:courseSlug/welcome` inside `ProtectedRoute`, outside `Layout`; `PORTRAITS: Record<Character, string>`; `WelcomeScreen({ screen, chapters }: { screen: WelcomeScreenData; chapters: { title: string }[] })`.

- [ ] **Step 1: Write the failing tests:**
  - Each extra draws: pictures as decoration (`alt=""`), `example` as one `role="img"` named by its `label` whose link cannot be focused, `chapters` as an ordered list of the course's own titles, `points` as headings, `people` with names. An unknown picture id draws no image and does not throw.
  - Next, Back and the step dots work; Back is absent on the first screen; a new screen moves focus to its heading; the last button reads "Start lesson 1" (the first lesson's number).
  - Skip and Start both post `{ welcomed: true }` to `/enroll/`, then open the first lesson, replacing the history entry. **When the post fails, the lesson still opens** and does not return to the welcome (pass `state: { fromWelcome: true }`).
  - A course with no welcome, or no lessons, goes to the course page. A 404 shows an error with a link to the courses.
  - Course page: after enrolling with `welcome_due`, the browser goes to the welcome and `alert` is not called; without a welcome it behaves as before. "Start course" goes to the welcome when due. "How this course works" shows only to signed-in learners of a course with a welcome.
  - Lesson page: `welcome_due: true` replaces the page with the welcome; with `fromWelcome` it does not.
  - `isPublicPath('/courses/x/welcome')` is false, with and without the trailing slash.
  - Django serves the React app at `/courses/first-steps/welcome`, beside the existing lesson test.
- [ ] **Step 2: Run; expect failures.**
- [ ] **Step 3: Implement** to the five welcome drawings. Refetch nothing on the lesson page: the server already knows.
- [ ] **Step 4: Run the touched tests on both sides, type-check and lint; expect a pass.**
- [ ] **Step 5: Commit** `feat(courses): welcome a learner before the first lesson`

### Task 6: In this chapter

**Files:**
- Create: `frontend/src/components/lesson/ChapterIntro.tsx`
- Modify: `apps/api/views/wagtail.py` (`_lesson_chapter`), `apps/api/tests/test_course_chapters.py`, `frontend/src/components/step-player/StepPlayer.tsx` and test, `frontend/src/pages/WagtailLessonPage.jsx` and test

**Interfaces:**
- Produces: the lesson's `chapter` gains `description: string` and `is_first: bool` (the first live lesson of its chapter). `StepPlayer` gains `chapterIntro?: ReactNode`, a card before `opening` whose button says "Continue".

- [ ] **Step 1: Write the failing tests:** `is_first` is true for each chapter's first live lesson only, also when an earlier one is unpublished. In the player, with both cards the count reads "Card 1 of N+2"; a saved index 3 opens lesson card 3 and `onIndexChange` still counts the lesson's own cards; without `chapterIntro` nothing changes. The page shows the chapter card for `is_first`, not otherwise, and leaves out "You will learn" when there are no skills.
- [ ] **Step 2: Run; expect failures.**
- [ ] **Step 3: Implement.** `lead` becomes the number of cards before the lesson's own; check every use of `lead` and `index === 0`.
- [ ] **Step 4: Run all step-player and lesson-page tests, type-check, lint; expect a pass.**
- [ ] **Step 5: Commit** `feat(lessons): open each chapter with what it covers`

### Task 7: Remembering the tour

**Files:**
- Modify: `apps/users/models.py`, `apps/api/auth_views.py`, `apps/api/urls.py`
- Create: `apps/users/migrations/0016_userprofile_lesson_tour_seen.py`, `0017_mark_lesson_tour_seen.py`, `apps/api/tests/test_lesson_tour.py`

**Interfaces:**
- Produces: `UserProfile.TOUR_PARTS = ("opening", "question", "puzzle")`, `UserProfile.lesson_tour_seen: JSONField(default=list, blank=True)`; `lesson_tour_seen` in every reply that carries `_profile_choices` (current user, login, register); `PATCH /api/v1/auth/lesson-tour/` with `{"seen": [...]}`, which replaces the list and answers `{"lesson_tour_seen": [...]}` in `TOUR_PARTS` order, each once.

- [ ] **Step 1: Write the failing tests,** after `test_tutor_preference.py`: default `[]`; set, replace and clear; duplicates and order are tidied; a visitor is refused; 400 for a non-list, an unknown part, a non-string part and a non-object body; theme and tutor are untouched; another learner is untouched. Migration: a learner with a finished lesson, with or without a profile row, ends with all three parts; one without stays `[]`.
- [ ] **Step 2: Run; expect failures.**
- [ ] **Step 3: Implement.** 0017 depends on `("blog", "0024_courseimportrecord")` for `WagtailLessonProgress`; its reverse does nothing. Widen `_profile_choices` to `dict[str, Any]`.
- [ ] **Step 4: Run these, the theme and tutor tests, `migrate` from zero on the test database, `makemigrations --check` and `mypy`; expect a pass.**
- [ ] **Step 5: Commit** `feat(users): remember which parts of the lesson tour were seen`

### Task 8: The tour

**Files:**
- Create: `frontend/src/components/tour/LessonTour.tsx`, `tour.css`, `tourCopy.ts`, `placePopup.ts`, `useLessonTour.ts` and tests for each but the copy
- Modify: `StepPlayer.tsx`, `QuizStep.tsx`, `PuzzleStep.tsx`, `StepTutor.tsx` (anchors only), `WagtailLessonPage.jsx`, `DashboardPage.tsx`, and their tests

**Interfaces:**
- Consumes: `user.lesson_tour_seen`, `PATCH /auth/lesson-tour/`.
- Produces:
  - `type TourPart = 'opening' | 'question' | 'puzzle'`
  - `useLessonTour(): { seen: TourPart[] | null; markSeen(parts: TourPart[]): void; restart(): void }`, modelled on `useTutorCharacter`: updates the signed-in user at once, saves quietly, and a failed save lasts the visit. `seen` is null, meaning no tour, when nobody is signed in or the field is missing.
  - `StepPlayer` prop `tour?: { seen: TourPart[]; onSeen: (parts: TourPart[]) => void }`.
  - `placePopup(anchor: Rect, popup: Size, viewport: Size): { top: number; left: number; side: 'above' | 'below' | 'over' }`, always wholly inside the viewport with an 8px margin.
  - Anchors: `data-tour="dots" | "leave" | "tutor" | "answers" | "gaps"`.

Which part is due: `opening` on the lesson's own opening card (not the chapter card), `question` on a quiz card, `puzzle` on a puzzle card; nothing on other cards. Puzzle words follow the block type: `tap_build_code` pieces, `multiple_choice_code` choices, `fill_blank_code` typed. Tutor words follow `tutorMode`.

- [ ] **Step 1: Write the failing tests:**
  - `placePopup`: below when it fits, above when not, `over` when the anchor fills the screen, and inside a 320x568 viewport for an anchor half off each edge.
  - The opening card shows the three stops in order with "1 of 3"; the last reports `['opening']`. Escape ends the part and reports it. "Skip the tour" reports all three parts. The last stop of a part has no Skip when nothing is left to skip.
  - A stop whose anchor is missing is left out and the count follows; with no anchor at all nothing shows and nothing is reported.
  - **A lesson opened at a quiz card with nothing seen shows only the question pop-up, and focus is inside it,** though the player focuses its stage on each card change; also when the card is reached by pressing Continue.
  - It is a `dialog` with `aria-modal`, named by its title; Tab stays inside; closing returns focus to the lesson; Enter in the pop-up does not press the player's own button.
  - Seen parts never show; `tour` left out shows nothing; exercise pages are unchanged.
  - Dashboard: "Show the lesson tour again" calls `restart()` and says so in a `role="status"`. It is absent when `seen` is null or empty.
- [ ] **Step 2: Run; expect failures.**
- [ ] **Step 3: Implement** with `useModalFocus`, to the five tour drawings. Scroll the anchor into view first, without animation under reduced motion, and place again on resize and scroll. Draw above the tutor chat's `z-index: 20`.
- [ ] **Step 4: Run all frontend tests, type-check, lint; expect a pass.**
- [ ] **Step 5: Commit** `feat(lessons): a first-run tour of the lesson screen`

### Task 9: The course check walks it all, and the whole branch is verified

**Files:**
- Modify: `frontend/tests/course-check/course.spec.ts`, `content/courses/README.md` (what the check covers), `CLAUDE.md` only if a line in it is now untrue

- [ ] **Step 1: Teach the check the new screens.** Its learner is new, so before the first lesson it opens lesson 1, expects the welcome when `course.json` has one, and walks every screen, saving a shot of each, to "Start lesson 1". The card count allows for the chapter card on a chapter's first lesson. It walks each pop-up the first time and fails if one is seen twice. At the end it opens the Dashboard and expects every lesson done. It must not bypass any of this by setting state.
- [ ] **Step 2: Build, then run the checks one at a time** (they share a port and a database), with `PYTHON` set to main's interpreter: `scripts/check-course.sh content/courses/sample-html`, the same with `--pool`, then the real chapter 1 from `/Users/williamtower/projects/learning_studio-course-importer/content/courses/html`, which has no welcome yet and so also proves a course without one. Expected: each exits 0. Look at the shots.
- [ ] **Step 3: Look at it** at 320, 390 and 1280px in all three themes: the welcome, every pop-up, the chapter card, the Dashboard with none, one and several courses. Compare with the drawings. Run the `wcag-accessibility-auditor` agent on the new components and fix what is real.
- [ ] **Step 4: Run CI's steps:** backend tests, `manage.py check`, `makemigrations --check`, `mypy`, `npm test`, `npm run type-check`, `npm run lint`, `npm run build`, and `pre-commit run --all-files` twice.
- [ ] **Step 5: One `/code-review` pass** on the branch's diff; fix the real findings and re-run the tests they touch.
- [ ] **Step 6: Commit, push and open the pull request.** Merging waits for the owner.
