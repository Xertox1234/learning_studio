# Exercise Tutor and AI Subscription Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gate all learner-facing AI behind trial-or-subscription, put the lesson robot tutor on both exercise pages, and remove the old AI assistant.

**Architecture:** A single `can_use_ai(user)` check in `apps/users/access.py` guards `POST /api/v1/tutor/` and is reported as `can_use_ai` by `GET /api/v1/auth/user/`. `ask_tutor` gains exercise pages through a `card_context` dispatch in `apps/api/services/tutor.py`. On the frontend, `FillBlankPuzzle` hosts `StepTutorProvider` + `StepTutorSlot` in place of `AIFloatingAssistant`, and `TutorChatState` gains a `locked` flag that swaps the chat box for a subscription note.

**Tech Stack:** Django 6.1 / DRF / Wagtail 8.1 (Python 3.13), React 19 + TypeScript 6, Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-08-exercise-tutor-design.md`

## Global Constraints

- Owner rule, verbatim: "Anything related to AI is subscription only unless they are in free trial."
- Trial = `date_joined` less than 3 days ago; `TRIAL_DAYS = 3` is a named constant in `apps/users/access.py`, not a setting.
- Subscribed = `User.subscribed_until` (nullable `DateTimeField`) is in the future. Staff (`is_staff`) always pass.
- The server is the check; the page only words it. A refused request gets HTTP 403 with `{"error": AI_LOCKED_MESSAGE}`.
- `AI_LOCKED_MESSAGE = "AI help comes with a subscription."` Copy must not promise a price or "no card needed".
- Exercise tutor questions cost no points: `card_points` is `null` for exercise pages; the chat target sets `costsPoints: false`.
- Step card keys are `step-<n>`, `<n>` the 0-based index into the steps sorted by `step_number` (stable sort, as `apps/api/views/wagtail.py:1563` does).
- `solution_code` is never sent to the model. Blank answers (`solutions`, `alternative_solutions`) are sent, as lessons send them.
- Robot motion stops after `MOVE_SECONDS` (existing); the robot node stays `aria-hidden`.
- Python is type-hinted; `makemigrations users` names the app; `manage.py` commands carry `DJANGO_SETTINGS_MODULE=learning_community.settings.development`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A user whose trial lapsed but who still has a lesson open: the next question gets 403, and the chat shows `AI_LOCKED_MESSAGE` as its error (not the generic "can't answer" fallback). Test in Task 4.
2. `subscribed_until` exactly now or in the past counts as not subscribed; `date_joined` exactly 3 days ago counts as out of trial. Tests in Task 1.
3. A step exercise whose steps are stored out of `step_number` order: `step-0` must describe the step with the lowest `step_number`. Test in Task 2.
4. `card_key` like `step-9` past the last step, `step-x`, or `step-0` on a one-question exercise → 400, not 500. Test in Task 2.
5. The locked check runs before the daily-limit reservation, so a refused user writes no `TutorExchange` row. Test in Task 2.

---

### Task 1: `can_use_ai` and `subscribed_until`

**Files:**
- Create: `apps/users/access.py`
- Modify: `apps/users/models.py` (field on `User`), `apps/users/admin.py` (add `subscribed_until` to the `UserAdmin` fieldsets block at line 42), `apps/api/auth_views.py:45-54` (payload)
- Create: `apps/users/migrations/0006_user_subscribed_until.py` (via `makemigrations users`)
- Test: `apps/users/tests/test_ai_access.py`, `apps/api/tests/test_theme_preference.py` (one more current-user assertion), or a new `apps/api/tests/test_current_user_ai.py`

**Interfaces:**
- Produces: `TRIAL_DAYS: int = 3`; `AI_LOCKED_MESSAGE: str`; `can_use_ai(user: User, now: datetime | None = None) -> bool` in `apps/users/access.py`. `GET /api/v1/auth/user/` includes `"can_use_ai": bool`.

- [ ] **Step 1: Write the failing tests** in `apps/users/tests/test_ai_access.py` (`django.test.TestCase`, fixed `now`):
  - `test_new_account_is_in_trial`: `date_joined = now - timedelta(days=2, hours=23)` → `True`
  - `test_trial_ends_after_three_days`: `date_joined = now - timedelta(days=3)` → `False`
  - `test_future_subscription_passes`: old account, `subscribed_until = now + timedelta(minutes=1)` → `True`
  - `test_lapsed_subscription_fails`: old account, `subscribed_until = now` → `False`
  - `test_staff_always_pass`: old account, `is_staff=True` → `True`
  - `test_current_user_reports_can_use_ai`: logged-in new account gets `can_use_ai is True`; set `date_joined` 10 days back → `False`
- [ ] **Step 2: Run** `.venv/bin/python manage.py test apps.users.tests.test_ai_access` (with the settings prefix). Expected: ImportError for `apps.users.access`.
- [ ] **Step 3: Implement.** Add `subscribed_until = models.DateTimeField(null=True, blank=True, help_text="AI features are on until this time. Payment code will set it; staff may set it by hand.")` to `User`. Run `makemigrations users`. Write `can_use_ai` (`now` defaults to `timezone.now()`). Add the payload key and the admin field.
- [ ] **Step 4: Run** the same test module, plus `apps.api.tests.test_theme_preference`. Expected: all pass. Also run `manage.py makemigrations --check --dry-run`. Expected: "No changes detected".
- [ ] **Step 5: Commit** `feat(users): can_use_ai — AI needs the 3-day trial or a subscription`

### Task 2: Tutor endpoint — gate and exercise pages

**Files:**
- Modify: `apps/api/views/tutor.py` (page check at line 100, gate, `_card_points`), `apps/api/services/tutor.py` (`card_context` at line 161, `answer` signature type at line 305)
- Test: `apps/api/tests/test_tutor.py`

**Interfaces:**
- Consumes: `can_use_ai`, `AI_LOCKED_MESSAGE` (Task 1).
- Produces: `TUTOR_PAGES = (LessonPage, ExercisePage, StepBasedExercisePage)` in `apps/api/views/tutor.py`. `card_context(page: LessonPage | ExercisePage | StepBasedExercisePage, card_key: str) -> str` raises `UnknownCard` for a key the page lacks.

Order in `ask_tutor`: validate body → page lookup (404) → `can_use_ai` (403) → `is_set_up` (503) → `card_context` (400) → reserve. `_card_points` returns `None` for anything that is not a `LessonPage`.

Exercise context, by page type:
- **`ExercisePage`, key `""`:** `Exercise: <title>`, then the plain description, `template_code`, `solutions`, `alternative_solutions` and `progressive_hints`. Use `_plain()` on each and skip the empty ones. Never `solution_code`.
- **`StepBasedExercisePage`, key `step-<n>`:** `Exercise: <title>`, then `Step <n+1>: <step title>` and that step's `description`, `template`, `solutions`, `alternative_solutions` and `hint`. Any other key raises `UnknownCard`.
- **Lesson pages** keep the current behaviour. The `"Lesson: "` prefix stays for them.

- [ ] **Step 1: Write the failing tests** in `test_tutor.py`. Add an `ExercisePage` (`template_code` "for {{BLANK_1}} in x:", `solutions` {"1": "item"}, `solution_code` = `SECRET_SOLUTION`) and a `StepBasedExercisePage` whose two steps are stored as `step_number` 2 then 1, under `self.course`. The tests:
  - `test_exercise_page_is_answered`: 200; the model's messages contain "for {{BLANK_1}}" and not `SECRET_SOLUTION`; `card_points` is `None`
  - `test_step_key_follows_step_number_order`: `card_key="step-0"` context contains step_number 1's title
  - `test_bad_step_keys_are_400`: `step-2`, `step-x`, `""` on the step page, and `step-0` on the single exercise all give 400; `complete` not called
  - `test_locked_user_gets_403_and_no_row`: learner `date_joined` 10 days back gives 403, `error == AI_LOCKED_MESSAGE`, `TutorExchange.objects.count() == 0`, `complete` not called
  - Existing tests: the learner was created now, so it is in trial and they keep passing unchanged. Confirm in Step 4.
- [ ] **Step 2: Run** `manage.py test apps.api.tests.test_tutor`. Expected: the new tests FAIL (404 for exercise pages, 200 for the locked user).
- [ ] **Step 3: Implement** as described above.
- [ ] **Step 4: Run** `manage.py test apps.api.tests.test_tutor apps.api.tests.test_query_performance`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(tutor): answer on exercise pages; refuse users without trial or subscription`

### Task 3: Remove the old AI assistant (backend)

**Files:**
- Modify: `apps/api/views/code_execution.py` (delete `AIAssistanceView`, line 451 to its end, plus the now-unused imports `learning_ai`, `AI_UNAVAILABLE`, `AIAssistanceRequestSerializer`), `apps/api/urls.py:77` (route), `apps/api/serializers.py:1062` (`AIAssistanceRequestSerializer`)
- Modify: `apps/learning/services.py`. Delete the methods only `AIAssistanceView` called. Keep `generate_hints_for_exercise` and `review_student_code` (called by `apps/learning/exercise_models.py:162,278`, admin action), plus `_get_backend`, `_safe_ai_call`, `AI_UNAVAILABLE`, `learning_ai`, and any method `grep -rn "learning_ai\.\|\.generate_\|\.improve_" apps` still finds outside `services.py`.
- Test: `apps/api/tests/test_code_execution_endpoints.py` (delete `AIAssistanceRequestTests` at line 221), plus a new `test_ai_assistance_route_is_gone` that asserts `NoReverseMatch` for `reverse("api:ai-assistance")`. Put it in `test_tutor.py` or the endpoints file.

- [ ] **Step 1: Write** `test_ai_assistance_route_is_gone`. **Run** it. Expected: FAIL (the route resolves).
- [ ] **Step 2: Delete** the view, route, serializer, the test class and the dead service methods.
- [ ] **Step 3: Run** `manage.py check` and `manage.py test apps.api apps.learning`. Expected: OK, all pass. Run `grep -rn "ai-assistance\|AIAssistance" apps`. Expected: nothing.
- [ ] **Step 4: Commit** `refactor: remove the old AI assistance endpoint`

### Task 4: Locked chat state (frontend)

**Files:**
- Modify: `frontend/src/components/step-player/askTutor.ts` (`TutorTarget.locked?: boolean`), `StepTutor.tsx` (carry `locked` into `TutorChatState`), `TutorChat.tsx` (`locked: boolean` in `TutorChatState`; when true, the panel shows the note in place of the textarea and send button), `StepPlayer.tsx:226` (pass `locked` from a new optional prop `aiLocked?: boolean`), `frontend/src/pages/WagtailLessonPage.jsx:571` (`aiLocked={user?.can_use_ai === false}` from `useAuth()`)
- Test: `frontend/src/components/step-player/TutorChat.test.tsx` (create or extend), `askTutor.test.ts` if present

**Interfaces:**
- Produces: `TutorTarget { pageId; cardKey; costsPoints?; locked?: boolean }`. `TutorChatState.locked: boolean`. Note text constant `AI_LOCKED_NOTE = 'AI help comes with a subscription.'`, exported from `TutorChat.tsx` and matching the server's `AI_LOCKED_MESSAGE`.

`locked` is true only when `can_use_ai === false`. An unknown value counts as unlocked, and the server still refuses. When `locked` is true, `send` never calls `askTutor`.

- [ ] **Step 1: Write the failing tests:**
  - `shows the subscription note and no message box when locked`: render `TutorChat` with an open `locked: true` state. The note text is present and `queryByRole('textbox')` is null.
  - `a 403 shows the server's words`: mock `apiRequest` to answer 403 `{error: 'AI help comes with a subscription.'}`. `askTutor` resolves to `{ok: false, error: 'AI help comes with a subscription.'}`. This should already pass, since `askTutor` passes server errors through; keep it as a regression pin.
- [ ] **Step 2: Run** `cd frontend && npx vitest run src/components/step-player --configLoader runner`. Expected: the locked test FAILS.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command, then `npm run type-check`. Expected: pass.
- [ ] **Step 5: Commit** `feat(tutor): the chat shows a subscription note when AI is locked`

### Task 5: Robot tutor on exercise pages; old assistant removed (frontend)

**Files:**
- Modify: `frontend/src/components/code-editor/FillBlankPuzzle.tsx`. Remove the `AIFloatingAssistant` / `AIErrorBoundary` imports and the JSX at lines 290-292. Add an optional prop `tutor?: TutorTarget`. When it is given, wrap the return in `<StepTutorProvider chat={tutor}>` and render `<StepTutorSlot status={status} />` in the button row beside `HintButton`. Without `tutor`, render no robot (the demo pages).
- Modify: `frontend/src/pages/WagtailExercisePage.jsx:140` (`tutor={{ pageId: exercise.id, cardKey: '', costsPoints: false, locked: user?.can_use_ai === false }}`), `frontend/src/pages/StepBasedExercisePage.jsx:261` (the same, with `cardKey: \`step-${stepIndex}\``)
- Delete: `frontend/src/components/ai/` (all four files), and the `vi.mock('../ai/AIFloatingAssistant'…)` line in `FillBlankPuzzle.test.tsx:9`
- Modify CSS only if needed. `.sp-tutor-slot` and its styles come from the step-player stylesheet; import it in `FillBlankPuzzle` if exercise pages don't load it already.
- Test: `FillBlankPuzzle.test.tsx`, `WagtailExercisePage.test.tsx`, `StepBasedExercisePage.test.tsx`

**Interfaces:**
- Consumes: `StepTutorProvider`, `StepTutorSlot` (existing, `components/step-player/StepTutor.tsx`), `TutorTarget` with `locked` (Task 4). `puzzle.status` is already a `StepStatus` subset (`answering | correct | incorrect`).

- [ ] **Step 1: Write the failing tests:**
  - `FillBlankPuzzle`, `shows the tutor when given a target`: with `tutor={{pageId: 5, cardKey: '', costsPoints: false}}`, a button that opens the tutor chat is present. Use the accessible name `TutorChat` gives its toggle. Mock `TutorAvatar` as the step-player tests do.
  - `FillBlankPuzzle`, `no tutor without a target`: that button is absent.
  - `StepBasedExercisePage`: asking on step 2 posts `card_key: 'step-1'` to `/api/v1/tutor/`.
  - `WagtailExercisePage`: the old assistant's text and button are gone. Assert the absence of the label the old component rendered (read it from `AIFloatingAssistant.jsx` before deleting).
- [ ] **Step 2: Run** `npx vitest run src/components/code-editor src/pages --configLoader runner`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement**, and delete `components/ai/`.
- [ ] **Step 4: Run** `npm test`, `npm run type-check`, `npm run lint` and `npm run build`. Expected: all pass. Run `grep -rn "AIFloatingAssistant\|components/ai" src`. Expected: nothing.
- [ ] **Step 5: Browser check.** Run the dev server against the dev backend, open a one-question exercise and a step exercise as a new account, ask the tutor once each, then set that account's `date_joined` 10 days back and confirm the note shows. Use the browser pane, not screenshots alone; read the DOM.
- [ ] **Step 6: Commit** `feat(exercises): robot tutor on exercise pages; remove the old floating AI assistant`
