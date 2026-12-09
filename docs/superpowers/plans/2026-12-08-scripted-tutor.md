# Scripted Tutor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Learners on free courses, and learners whose trial is over with no subscription, get a tutor that
answers from pre-written hints at no cost. Lapsed learners also see an upgrade notice and get one email.

**Architecture:** One server function, `tutor_mode(user, page)`, decides `"ai"` or `"scripted"` from the page's
course (`CoursePage.is_free`) and `can_use_ai(user)`. `ask_tutor` answers scripted questions from the card's
own hints without calling the model, storing them as `TutorExchange` rows flagged `scripted`. Page payloads carry
`course_is_free`, so the React tutor shows the right labels before the first question. A daily management
command sends the access emails.

**Tech Stack:** Django 6.1, Wagtail 8.1, DRF, PostgreSQL; React 19, TypeScript, Vitest; Impeccable (shape,
critique, audit, clarify, polish) and the Claude Design canvas for the three on-screen parts.

**Spec:** `docs/superpowers/specs/2026-12-08-scripted-tutor-design.md`

## Global Constraints

- Backend commands in this clone: `$TMPDIR/mt.sh <manage.py args>` (settings prefix and throwaway SECRET_KEY
  set; uses the main checkout's `.venv`). Docker must be running for `check` and `test`.
- Vitest in this clone: `npx vitest run --configLoader runner <files>` from `frontend/`.
- `makemigrations` always names the app. CI runs `makemigrations --check`.
- Lint as CI does, migrations excluded: isort 5.13.2 `--profile=black --line-length=100`, black 25.1.0
  `--line-length=100`, flake8 (`$TMPDIR/fmtvenv` has black and isort). mypy over all of `apps/`, tests included.
- New Python functions carry type hints.
- Copy rules: never name a price, never say "no card needed". Banned colours: purple, orange, amber,
  burgundy, mauve; use the existing `--t-*` role tokens only (no hard-coded colours; the CI colour guard checks).
- Exact strings (tests pin them):
  - `SCRIPTED_PAID_END = "That's all the help I have for this one. The AI tutor can go further — it comes with a subscription."`
  - `SCRIPTED_FREE_END = "That's all the hints I have for this one. Have another read of the card and try again."`
  - `PUZZLE_POINTER = "Press Hint on the card, or H on your keyboard. It gives up to three hints, and the last one shows the answer."`
  - `UPGRADE_NOTE = "Your free AI help has ended. Subscribe to get the AI tutor back."`
  - Email subjects: `"Your free AI help ends tomorrow"` and `"Your free AI help has ended"`; bodies as in
    Task 5 (owner-approved 2026-12-08, word for word).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Rulings made while planning (spec details the code forced)

1. **Lesson puzzles mostly have no stored hints.** Their hints are generated in the browser from the answer
   (owner's rule, `puzzle-hints` work). A `fill_blank_code` card gives its optional per-blank `ai_hints`
   (JSON `{"1": "...", "2": "..."}`, in blank-number order), then `PUZZLE_POINTER`; `multiple_choice_code`
   and `tap_build_code` give `PUZZLE_POINTER`; `interactive_exercise` gives its `hints`; quizzes and reading
   cards have none and get the closing line straight away. **Owner accepted this 2026-12-08** ("Acceptable as
   described"): no new authoring field.
2. **Exercise hints:** `progressive_hints` (`title: content`), then the `hints` StreamField's `hint_text`, in
   that order. A step: its `hint`, then its `progressive_hints`.
3. **The upgrade banner lives in two places.** Lessons are full-screen with no site layout, and the site layout
   can't know whether an exercise belongs to a free course. So: a dismissible strip in `Layout` on every
   page except `/exercises/*` and `/step-exercises/*`, and the same note inside the tutor panel wherever
   the tutor is scripted because access ended (never on free courses).
4. **`course_is_free` is a top-level payload field**, computed from the nearest `CoursePage` ancestor. The
   exercise views' existing `course` object guesses the grandparent, which is wrong for an exercise placed
   directly under a course, so it is not used for this.
5. **Scripted rows** are `TutorExchange` rows with `scripted=True`, created already answered (reply filled)
   inside the same user lock that counts the daily limit, `model=""`, cost 0. They count toward the daily
   limit, never toward lesson points, and the model never sees them in its history.
6. **The hint position restarts.** Nothing reloads old chats, so `already` counts scripted rows on the card
   within `HISTORY_WINDOW` (12 hours) only; a learner back the next day starts from the first hint again.
7. **Existing courses stay as they are** (owner, 2026-12-08: "Leave them as they are"): no data migration;
   only the default changes. Every existing course stays free, so its tutor is scripted for everyone until
   the owner unticks it.
8. **A paid course with no price shows no price.** Course cards and the detail page print `$` + price
   whenever `is_free` is off, which would show a bare "$" once new courses default to not-free. Show the
   price only when one is set, and no "Purchase required" text without a price.

## Review Focus

1. A lapsed learner on a **paid lesson card that is in an unfinished lesson** asks: no points come off, and the
   cost note doesn't show (`questions_by_card` must skip scripted rows). Pinned in Task 3.
2. A learner who **subscribes after scripted replies** on a card gets AI answers whose history holds none of
   the scripted lines. Pinned in Task 3.
3. A **free-course page while OpenRouter isn't configured** still answers (scripted must not hit the
   `is_set_up` 503). Pinned in Task 3.
4. The **email command run twice** sends nothing the second time, and a **failed send** leaves the learner
   for tomorrow. Pinned in Task 5.
5. A **page with no course above it** (an orphan exercise) is treated as paid, and a staff user is always AI.
   Pinned in Task 1.

---

### Task 1: Free courses and the tutor mode

**Files:**
- Modify: `apps/blog/models.py` (`CoursePage.is_free`: `default=False`, help_text "Free courses are open to
  everyone; their tutor answers from hints, never AI.")
- Create: migration via `$TMPDIR/mt.sh makemigrations blog`
- Modify: `apps/users/access.py`
- Test: `apps/users/tests/test_ai_access.py`

**Interfaces:**
- Produces: `course_of(page: Page) -> CoursePage | None` (nearest `CoursePage` ancestor, via
  `CoursePage.objects.ancestor_of(page).last()`), `TutorMode = Literal["ai", "scripted"]`,
  `tutor_mode(user: User, page: Page, now: datetime | None = None) -> TutorMode`,
  `is_free_course_page(page: Page) -> bool`.

- [ ] **Step 1: Write the failing tests** in `test_ai_access.py`, class `TutorModeTests` (build a
  `LearningIndexPage` → `CoursePage` → `LessonPage` tree with the helpers `apps/api/tests/test_tutor.py` uses;
  an `ExercisePage` directly under the course; one under the lesson):
  - `test_new_course_is_not_free`: `CoursePage(...)` unsaved → `is_free is False`.
  - `test_free_course_is_scripted_for_everyone`: course `is_free=True`; trial user, subscribed user and staff
    → `tutor_mode(...) == "scripted"` on the lesson and on both exercises.
  - `test_paid_course_follows_access`: trial user → `"ai"`; user joined 4 days ago, no subscription →
    `"scripted"`; same user with `subscribed_until` tomorrow → `"ai"`; staff → `"ai"`.
  - `test_page_without_course_counts_as_paid`: `course_of(exercise_under_index) is None` and a lapsed user
    gets `"scripted"`, a trial user `"ai"`.
- [ ] **Step 2: Run** `$TMPDIR/mt.sh test apps.users.tests.test_ai_access` — Expected: errors on the missing
  names, and `test_new_course_is_not_free` fails.
- [ ] **Step 3: Implement** the default change, the migration, and the three functions in `access.py`.
  `tutor_mode`: free course → `"scripted"`; else `"ai" if can_use_ai(user, now) else "scripted"`.
- [ ] **Step 4: Run** the same tests — Expected: PASS. `$TMPDIR/mt.sh makemigrations --check --dry-run` —
  Expected: "No changes detected".
- [ ] **Step 5: Commit** `feat(access): free courses and the tutor mode`.

### Task 2: Scripted replies

**Files:**
- Create: `apps/api/services/scripted_tutor.py`
- Test: `apps/api/tests/test_scripted_tutor.py`

**Interfaces:**
- Consumes: `tutor.UnknownCard`, `tutor.STEP_KEY`, `tutor._plain` from `apps/api/services/tutor.py` (import
  `_plain`; do not copy it). The step ordering must match `tutor._step_context` (sort by `step_number`); lift it
  into `tutor._sorted_steps(page) -> list[Any]` and use it in both.
- Produces: the four copy constants (Global Constraints), `scripted_hints(page: TutorPage, card_key: str) ->
  list[str]` (raises `UnknownCard` exactly where `card_context` does) and
  `scripted_reply(page: TutorPage, card_key: str, already: int, free_course: bool) -> str`
  (`hints[already]` if in range, else the closing line for `free_course`).

- [ ] **Step 1: Write the failing tests** (`ScriptedHintsTests`, fixture pages like `test_tutor.py`'s):
  - exercise with `progressive_hints=[{"title":"Start","content":"Use print"},{"content":"Quote the text"}]`
    and one `hints` block `hint_text="<p>Look at line 2</p>"` → `["Start: Use print", "Quote the text",
    "Look at line 2"]`.
  - step-exercise, steps stored out of order (`step_number` 2 then 1); `step-0` is step_number 1, whose
    `hint="Think loops"` and `progressive_hints='[{"content":"Use range"}]'` → `["Think loops", "Use range"]`.
  - lesson `interactive_exercise` block with `hints=["One","Two"]` → `["One","Two"]`; `fill_blank_code`
    block with `ai_hints='{"2": "Second", "1": "First"}'` → `["First", "Second", PUZZLE_POINTER]`, without
    `ai_hints` (or with bad JSON) → `[PUZZLE_POINTER]`; `tap_build_code` → `[PUZZLE_POINTER]`; a `quiz` block → `[]`; a reading card (`paragraph` id) → `[]`; key `""` →
    `[]`.
  - `scripted_hints(lesson, "nope")` and `scripted_hints(exercise, "step-0")` raise `UnknownCard`.
  - `scripted_reply(..., already=0, ...)` is the first hint; `already=len(hints)` gives `SCRIPTED_PAID_END`
    with `free_course=False` and `SCRIPTED_FREE_END` with `True`; a card with no hints gives the closing
    line at `already=0`.
- [ ] **Step 2: Run** `$TMPDIR/mt.sh test apps.api.tests.test_scripted_tutor` — Expected: ImportError.
- [ ] **Step 3: Implement** `scripted_tutor.py`. Hints are plain text (`_plain` strips tags), blanks dropped.
- [ ] **Step 4: Run** it plus `apps.api.tests.test_tutor` — Expected: PASS (the `_sorted_steps` lift
  changes nothing there).
- [ ] **Step 5: Commit** `feat(tutor): scripted replies from a card's own hints`.

### Task 3: The tutor endpoint answers in both modes

**Files:**
- Modify: `apps/learning/models.py` (`TutorExchange.scripted = models.BooleanField(default=False)`, comment
  "Answered from the card's hints, not the model: free and never shown to it.")
- Create: migration via `$TMPDIR/mt.sh makemigrations learning`
- Modify: `apps/api/views/tutor.py`, `apps/api/services/lesson_points.py` (`questions_by_card` filters
  `scripted=False`)
- Test: `apps/api/tests/test_tutor.py`

**Interfaces:**
- Consumes: `tutor_mode`, `course_of` (Task 1); `scripted_reply` (Task 2).
- Produces: every 200 response from `POST /api/v1/tutor/` carries `"mode": "ai" | "scripted"`. A scripted
  200 is `{"say", "emotion": "happy" (hint) | "neutral" (closing line), "gesture": "point" | "none",
  "remaining", "card_points": None, "mode": "scripted"}`. The 403 `AI_LOCKED_MESSAGE` response is gone;
  remove `AI_LOCKED_MESSAGE` from `access.py` once nothing imports it.

Order in `ask_tutor`: page (404) → `tutor.card_context` (400 for an unknown card, both modes) →
`tutor_mode` → scripted: reserve (429) → save as answered → respond; ai: `is_set_up` (503) → as today.

- [ ] **Step 1: Write the failing tests** in `test_tutor.py` (replace the locked-user 403 tests):
  - `test_lapsed_user_gets_scripted_hint`: lesson `interactive_exercise` with hints `["One","Two"]`, lapsed
    user asks twice → replies `"One"` then `"Two"`, `mode == "scripted"`, the model client is never called
    (patch `tutor.answer` and assert not called), two rows `scripted=True`, `status=answered`, `cost_usd=0`.
  - `test_scripted_costs_no_points`: same, on a scoring card of an unfinished lesson → `card_points is None`
    and `lesson_points.questions_by_card(user, page) == {}`.
  - `test_free_course_scripted_without_openrouter`: course `is_free=True`, `is_set_up` patched to False,
    trial user → 200, `mode == "scripted"`, third ask (hints exhausted) gives `SCRIPTED_FREE_END`.
  - `test_scripted_counts_toward_daily_limit`: `TUTOR_DAILY_LIMIT=1` override, second scripted ask → 429.
  - `test_unknown_card_is_400_when_scripted`.
  - `test_hint_position_restarts_after_12_hours`: one scripted row on the card backdated 13 hours → the next
    ask gets `"One"` again.
  - `test_ai_history_skips_scripted_rows`: scripted row on the card, then the user subscribes and asks →
    the `history` passed to the patched `tutor.answer` is empty; response `mode == "ai"`.
- [ ] **Step 2: Run** `$TMPDIR/mt.sh test apps.api.tests.test_tutor` — Expected: the new tests FAIL (403 or
  missing field).
- [ ] **Step 3: Implement** the field, migration, view branch, `_history` filter. Scripted path: one
  `transaction.atomic()` with the same `select_for_update` user lock as `_reserve` — check the daily limit,
  count `already` (this learner's `scripted=True` rows on this page and card created within
  `HISTORY_WINDOW`), compute the reply, create the row already answered. Factor the lock-and-count out of
  `_reserve` so both paths share it. Add `scripted` to `TutorExchangeAdmin.list_filter`. Then the (`scripted=False`), the
  `questions_by_card` filter, and `"mode": "ai"` on the AI response.
- [ ] **Step 4: Run** `apps.api.tests.test_tutor`, `apps.api.tests.test_lesson_points` (if present; else the
  module that tests `lesson_points`), `apps.users.tests.test_ai_access` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(tutor): scripted answers for free courses and lapsed learners`.

### Task 4: Pages say whether their course is free

**Files:**
- Modify: `apps/api/views/wagtail.py` (`lesson_detail`, `exercise_detail`, `step_exercise_detail`)
- Test: `apps/api/tests/test_wagtail_views.py` (or the module that already tests these three views; grep for
  `lesson_detail`)

**Interfaces:**
- Consumes: `is_free_course_page(page)` (Task 1).
- Produces: each payload gains top-level `"course_is_free": bool`.

- [ ] **Step 1: Write the failing tests:** for each view, a free course → `course_is_free is True`, a paid one
  → `False`; and an exercise placed directly under a free course → `True`.
- [ ] **Step 2: Run** — Expected: KeyError / FAIL.
- [ ] **Step 3: Implement.** `lesson_detail` already holds `course`: use `course.is_free` there (no extra query).
- [ ] **Step 4: Run** the module and `apps.api.tests.test_query_performance` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(api): lesson and exercise pages say if their course is free`.

### Task 5: The access emails

**Files:**
- Modify: `apps/users/models.py` (`ai_access_emailed_at = models.DateTimeField(null=True, blank=True,
  help_text="When the 'your free AI help ends' email went out. Set by send_ai_access_emails.")`),
  `apps/users/admin.py` (read-only in the Subscription fieldset)
- Create: migration via `$TMPDIR/mt.sh makemigrations users`;
  `apps/users/management/__init__.py`, `apps/users/management/commands/__init__.py`,
  `apps/users/management/commands/send_ai_access_emails.py`
- Test: `apps/users/tests/test_ai_access_emails.py`

**Interfaces:**
- Consumes: `TRIAL_DAYS`, `can_use_ai` (Task 1 file).
- Produces: `manage.py send_ai_access_emails [--dry-run]`. Candidates: active, not staff, non-blank email,
  `ai_access_emailed_at` null, `subscribed_until` null (anyone who ever subscribed is left out: a lapsed
  subscriber's AI wasn't "free"), and the trial ended or ends within 24 hours. Ends within 24h → subject "Your free AI help ends tomorrow"; trial over → "Your free AI help
  has ended". One `send_mail` per learner; set `ai_access_emailed_at` only after it succeeds; a failure is
  logged and the run goes on. `--dry-run` prints the two counts and sends nothing. Output line:
  `Sent N "ends tomorrow" and M "has ended" emails.`

Bodies, owner-approved word for word (greeting uses `first_name`, else `username`):
```
Hi {name},

Your free AI help on Python Learning Studio ends tomorrow. After that, the tutor on paid courses answers with the card's hints instead of AI.

The free beginner courses always use the hint tutor. AI help comes back with a subscription.
```
```
Hi {name},

Your free AI help on Python Learning Studio has ended. On paid courses, the tutor now answers with the card's hints instead of AI.

The free beginner courses always use the hint tutor. AI help comes back with a subscription.
```

- [ ] **Step 1: Write the failing tests** (use `mail.outbox`, `freezegun` if installed, else pass `now` via
  `date_joined` arithmetic):
  - joined 2.5 days ago → one "ends tomorrow" email, field set; joined 1 day ago → nothing.
  - joined 10 days ago → one "has ended" email; subscribed, lapsed subscriber (`subscribed_until`
    last week), staff, inactive, blank email → nothing.
  - running twice → second run sends nothing.
  - `send_mail` patched to raise for one user → the other still gets theirs; the failed one's field stays null.
  - `--dry-run` → no mail, no field set. Bodies contain no `$`, no "price", no "no card".
- [ ] **Step 2: Run** `$TMPDIR/mt.sh test apps.users.tests.test_ai_access_emails` — Expected: FAIL.
- [ ] **Step 3: Implement** the field, migration, admin and command.
- [ ] **Step 4: Run** it and `makemigrations --check --dry-run` — Expected: PASS, "No changes detected".
- [ ] **Step 5: Commit** `feat(users): emails when free AI help is ending or has ended`.

### Task 6: Shape and draw the three on-screen parts (STOP for the owner's approval)

Owner's ruling 2026-12-08: use Impeccable to cut median-AI design choices — shape first, canvas boards,
review after the build. Skip `bolder`, `colorize`, `typeset`, `overdrive`, `init`, and never `impeccable login`;
run the CLI with `DO_NOT_TRACK=1`.

**Files:**
- Modify: `docs/superpowers/specs/2026-12-08-scripted-tutor-design.md` (new section "Look", the approved brief)
- Canvas: artifact `75ffd74d-9d62-47e7-b3b1-7bc1916071a1` (read its `SKILL.md`, `list_files` first; publish
  with `publish_files` mode `patch` on the live version)

**Interfaces:**
- Consumes: copy constants (Global Constraints); `DESIGN.md` at the repo root (Lit Instruments, themes
  midnight/frost/graphite = Blue/Light/Dark, the phone type scale); the live tutor panel
  (`frontend/src/components/step-player/TutorChat.tsx`, `step-player.css`) and `Layout`.
- Produces: the brief that Tasks 7 and 8 build to — for each part: placement, tokens used (existing `--t-*`
  roles only), type sizes, states, phone vs desktop, focus/keyboard behaviour.

The three parts: (a) the tutor panel in scripted mode (the "Hints" label, how it reads as not-AI, the
in-panel `UPGRADE_NOTE`, the closing lines); (b) the site upgrade banner with Dismiss; (c) a course card and
course detail with `is_free` off and no price.

- [ ] **Step 1:** Run `DO_NOT_TRACK=1 ~/.claude/skills/impeccable/scripts/impeccable context --target
  frontend/src/components/step-player/TutorChat.tsx` and follow `reference/shape.md` for the three parts.
- [ ] **Step 2:** Write the brief into the spec's "Look" section.
- [ ] **Step 3:** Draw boards on the canvas: `ScriptedTutor` + `ScriptedTutorPhone` (lesson card with the
  hints panel open: a hint reply, a closing line, the upgrade note), `UpgradeBanner` + `UpgradeBannerPhone`
  (Courses page with the strip, and with a no-price course card). Blue theme; reuse the published boards'
  CSS (lesson: `Blue.dc.html`/`Phone.dc.html`; site frame: `Courses.dc.html`/`CoursesPhone.dc.html`).
  Measure board heights, don't guess. Contrast ≥ 4.5:1 for text.
- [ ] **Step 4:** Commit the spec change; publish the boards; send the owner screenshots of the four
  boards. **STOP until the owner approves.** Their changes go into the brief and boards before Task 7.

### Task 7: The React tutor shows the mode

**Files:**
- Modify: `frontend/src/components/step-player/askTutor.ts`, `TutorChat.tsx`, `StepTutor.tsx`,
  `StepPlayer.tsx`, `step-player.css`, `frontend/src/pages/WagtailLessonPage.jsx`,
  `WagtailExercisePage.jsx`, `StepBasedExercisePage.jsx`
- Create: `frontend/src/components/step-player/tutorMode.ts`
- Test: the matching `*.test.ts(x)` files beside each

**Interfaces:**
- Consumes: the approved brief (Task 6); payload `course_is_free`; current user `can_use_ai`; response `mode`.
- Produces:
  - `tutorMode.ts`: `export const UPGRADE_NOTE` (Global Constraints) and
    `tutorAccess(courseIsFree: boolean | undefined, canUseAi: boolean | undefined): { mode: 'ai' | 'scripted';
    upgrade: boolean }` — free → `{scripted, upgrade: false}`; `canUseAi === false` → `{scripted, upgrade: true}`;
    otherwise `{ai, false}` (unknown is not locked).
  - `TutorTarget`: drop `locked`; add `mode?: 'ai' | 'scripted'`, `upgrade?: boolean` and
    `courseIsFree?: boolean`. When an answer comes back scripted while the target said ai (the trial ended
    mid-session), the chat switches to scripted and sets `upgrade = courseIsFree !== true`.
  - `TutorAnswer` ok variant: add `mode: 'ai' | 'scripted'` (`data.mode === 'scripted'` → scripted, else ai).
    Drop the failure variant's `locked` and the 403 branch (a 403 with words shows its words).
  - `StepPlayer`: replace prop `aiLocked` with `tutorMode?: 'ai' | 'scripted'` and `aiUpgrade?: boolean`.
  - `TutorChatState`: drop `locked`; add `mode` and `upgrade`. Remove `AI_LOCKED_NOTE`, `.sp-chat-locked`
    and the focus-to-Close effect.

- [ ] **Step 1: Write the failing tests:**
  - `tutorMode.test.ts`: the three cases above, and `(undefined, undefined)` → ai.
  - `askTutor.test.ts`: `mode: 'scripted'` in the body → answer `mode === 'scripted'`; missing → `'ai'`.
  - `TutorChat.test.tsx`: scripted → the form is present, no points-cost note, heading/label reads "Hints";
    `upgrade` → `UPGRADE_NOTE` visible inside the panel; ai → no note.
  - `StepTutor` (in its test file): target `mode: 'ai'`, `courseIsFree: false` and an answer with
    `mode: 'scripted'` → the chat switches to scripted (no cost note after) and shows `UPGRADE_NOTE`; `costsPoints` true with scripted → no cost note.
  - Page tests (`WagtailLessonPage`, `WagtailExercisePage`, `StepBasedExercisePage`): `course_is_free: true`
    with `can_use_ai: true` → the tutor target has `mode: 'scripted'`, `upgrade: false`; paid +
    `can_use_ai: false` → `mode: 'scripted'`, `upgrade: true`. Delete the old locked-note tests.
- [ ] **Step 2: Run** `npx vitest run --configLoader runner src/components/step-player src/pages` —
  Expected: the new tests FAIL.
- [ ] **Step 3: Implement** to the approved brief (placement, tokens, sizes, states). Existing `--t-*` role
  tokens only, no new colours.
- [ ] **Step 4: Run** the same command, then `npm run type-check` and `npm run lint` — Expected: all PASS.
- [ ] **Step 5: Commit** `feat(tutor-ui): scripted tutor and the in-panel upgrade note`.

### Task 8: The upgrade banner

**Files:**
- Create: `frontend/src/components/common/UpgradeBanner.tsx` (+ `.test.tsx`)
- Modify: `frontend/src/components/common/Layout.*` (render it above `<main>`)
- Modify: `frontend/src/pages/WagtailCoursesPage.jsx` (~line 445), `WagtailCourseDetailPage.jsx` (~503, ~540):
  price only when `course.price` is set; no "Purchase required" without a price (Ruling 8). Tests beside them.

**Interfaces:**
- Consumes: the approved brief (Task 6); `UPGRADE_NOTE` from `tutorMode.ts`; `useAuth()` user.
- Produces: `UpgradeBanner` — renders `role="status"` with `UPGRADE_NOTE` and a Dismiss button (accessible name
  "Dismiss", 44px target) when `user?.can_use_ai === false`, the path doesn't start with `/exercises/` or
  `/step-exercises/`, and sessionStorage `upgrade-banner-dismissed` isn't `"1"`. Dismiss sets it and hides.

- [ ] **Step 1: Write the failing tests:** course card and detail page with `is_free: false, price: null`
  show no "$" and no "Purchase required"; with `price: "19.00"` they show it. Banner: shown for a lapsed user on `/courses`; hidden for `can_use_ai: true`,
  for a guest, on `/exercises/x` and `/step-exercises/x`; Dismiss hides it and it stays hidden on re-render.
- [ ] **Step 2: Run** `npx vitest run --configLoader runner src/components/common/UpgradeBanner.test.tsx` —
  Expected: FAIL.
- [ ] **Step 3: Implement** to the approved brief, with role tokens only.
- [ ] **Step 4: Run** it, `npm test`, `npm run type-check`, `npm run lint`, `npm run build` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): upgrade banner for learners whose AI help ended`.

### Task 9: Impeccable review of the built parts

**Files:** whatever the findings touch, within Tasks 7–8's files.

- [ ] **Step 1:** With the dev server running (`.claude/launch.json` / `npm run dev`, backend on 8000, a copy
  database — never migrate the shared dev DB), run `/impeccable critique` and then `/impeccable audit` on a
  lesson with the scripted tutor open and on `/courses` with the banner, at 1440 wide and 390×844, Blue
  theme, plus one Light check. Use `impeccable shot` for the captures.
- [ ] **Step 2:** `/impeccable clarify` on unpinned microcopy only ("Hints", "Dismiss", empty states). The
  owner-approved strings in Global Constraints and Task 5 are not changed.
- [ ] **Step 3:** Fix every P0 and P1 finding, and P2s that contradict the approved brief; list the rest for
  the owner. Each fix keeps its component test green (add a test where a finding is behaviour, not looks).
- [ ] **Step 4:** `/impeccable polish` on the same targets; re-run `npm test`, `npm run type-check`,
  `npm run lint`.
- [ ] **Step 5:** Compare against the approved boards; send the owner before/after screenshots.
- [ ] **Step 6: Commit** `fix(ui): impeccable review of the scripted tutor and banner`.

### Task 10: Docs and the full check

**Files:**
- Modify: `CLAUDE.md` ("What the code will not tell you": one bullet on free courses and tutor modes — "A
  course's `is_free` box makes its tutor scripted for everyone; elsewhere AI needs the trial or a subscription
  (`apps/users/access.py`). Two commands should run daily on the server: `prune_tutor_chats` and
  `send_ai_access_emails`.")

- [ ] **Step 1:** Edit `CLAUDE.md`.
- [ ] **Step 2: Run main's CI steps:** `$TMPDIR/mt.sh check`; `makemigrations --check --dry-run`;
  `$TMPDIR/mt.sh test` (whole suite); mypy over `apps/`; isort/black/flake8 as in Global Constraints; in
  `frontend/`: `npm run type-check`, `npm run lint`, `npx vitest run --configLoader runner`, `npm run build` —
  Expected: all pass.
- [ ] **Step 3: Commit** `docs: free courses, tutor modes and the daily commands`.
