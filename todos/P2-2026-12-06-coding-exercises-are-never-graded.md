---
title: "Coding exercises run code but are never graded"
status: blocked
priority: medium
created: 2026-12-06
updated: 2026-12-13
labels: [exercises, code-execution, frontend, api, product-gap]
legacy_id: "033"
blocked_reason: "Owner decides where exercise completion is stored (step 5)"
human_led: true
---

# Coding exercises run code but are never graded

## Checked 2026-12-13

Still true, and blocked on one decision. Not for a sweep: it is a feature that touches code execution.

- `.claude/rules/wagtail-pages.md` still says a `coding` exercise "grades nothing", and the only submit route is still `v1/exercises/<int:exercise_id>/submit/` for the old model.
- **Owner decision needed (step 5):** does a completed Wagtail exercise get stored on the server, for every exercise type, or does coding only match what fill-in-the-blank and quizzes do now (React state, lost on reload)? Lessons already store points and position; exercise pages do not.
- Once that is settled this is `ready`: plan, tests first, review pass.

## Problem Statement

A `coding` exercise at `/exercises/<slug>` shows a code editor with a "Run" button and nothing else. The learner can run their code and read the output, but there is no "Submit", nothing checks the answer, and the exercise can never show as completed. Fill-in-the-blank exercises and quizzes are graded (in the browser); free-form coding is the one type that is not.

**Category**: Product gap
**Severity**: Medium (P2). Nothing is broken or unsafe, and `.claude/rules/wagtail-pages.md` already records the behaviour ("really runs the code but grades nothing, so it never shows as completed"). But a course cannot use a coding exercise as a step a learner has to pass.

Seen on 2026-12-06 while testing "Run" in a browser: the buttons on the page were "Run", "Output" and "Settings".

## What exists today

- **The page.** `frontend/src/pages/WagtailExercisePage.jsx` gives a `coding` exercise `EditableCodePlayground`, which has no submit control. The page's `handleExerciseSubmit` is passed only to the fill-in-the-blank editor.
- **Authored tests that nothing runs.** `ExercisePage.test_cases` (`apps/blog/models.py`) holds test cases with `input`, `expected_output`, `description` and `is_hidden`. `exercise_detail` in `apps/api/views/wagtail.py` sends the visible ones to the browser and keeps the hidden ones back. No code runs any of them.
- **A submit endpoint for a different model.** `POST /api/v1/exercises/<int:exercise_id>/submit/` (`submit_exercise_code` in `apps/api/views/code_execution.py`) runs code in Docker against test cases and records a `Submission` and `StudentProgress`. It looks up `apps.learning.models.Exercise` by id, the older Django model, not the Wagtail `ExercisePage` that React shows by slug. Its only caller is the `/exercise-demo` page (`submitExercise` in `frontend/src/utils/api.js`), and the development database has no rows of that model.

So the pieces are: tests on the Wagtail page, a grader wired to the old model, and a page with no button.

## Proposed Solution

Grade on the server, because hidden test cases and `solution_code` must not reach the browser (`apps/api/tests/test_exercise_answers_hidden.py` checks that they do not).

1. Add a submit route that takes the exercise slug and finds the live `ExercisePage`, for `coding` exercises only.
2. Run the learner's code in Docker once per test case, visible and hidden, feeding `input` on standard input and comparing the trimmed output with `expected_output`. Reuse the executor service and the time and memory limits that `execute_code` uses; no new execution path.
3. Reply with pass or fail for each test. For a hidden test send only its description and whether it passed, never its input or expected output.
4. Add a "Submit" button beside "Run" on the coding page, show the per-test results, and mark the exercise completed when every test passes.
5. Decide where completion is stored. `Submission` and `StudentProgress` point at the old `Exercise` model, and on this page "completed" for fill-in-the-blank and quizzes is only React state (`setCompleted` in `WagtailExercisePage.jsx`) that a reload forgets. So saving completion for Wagtail exercises is a question for every type, not just this one. Settle before writing code whether this todo stores it or only matches what the other types do now.

An exercise with no test cases should show no "Submit" button rather than pass everything.

## Rules that apply

- Code execution changes get a `/code-review` pass however small (`CLAUDE.md`).
- Login and rate limits as in `.claude/rules/code-execution.md`; an executor outage answers 503; tests mock the executor.
- No non-Docker fallback.

## Acceptance Criteria

- [ ] A `coding` exercise with test cases shows "Submit"; one without does not.
- [ ] A correct solution passes every test and the exercise shows as completed (and stays so after a reload, if step 5 decides to store it).
- [ ] A wrong solution shows which tests failed, with expected and actual output for visible tests only.
- [ ] No response carries a hidden test's input or expected output, or `solution_code` (extend `test_exercise_answers_hidden.py`).
- [ ] Anonymous requests are refused, the rate limit applies, and an executor outage answers 503.
- [ ] `.claude/rules/wagtail-pages.md` is updated: the "grades nothing" sentence goes.
- [ ] Backend tests, `mypy`, `pre-commit run --all-files`, and the frontend type-check, lint, tests and build pass.

## Updates

### 2026-12-13

- Branch `chore/old-apps-dead-code` removes `POST /api/v1/exercises/<int:exercise_id>/submit/`, the `/exercise-demo` page that called it, and the old `Exercise`, `Submission` and `StudentProgress` models, rows included (owner's ruling). "What exists today" above describes the code before that.
- Kept for this todo: `CodeExecutionService.execute_with_test_cases` (`apps/api/services/code_execution_service.py`) still runs code against a list of test cases and scores it, a traceback on stderr counting as a fail, with `PASSING_SCORE` beside it. Steps 1 to 3 can build on it.
- Step 5 is now simpler: there is no old progress model to reuse, so storing completion means a new model keyed to the Wagtail page, like `LessonScore`.
