---
paths:
  - "apps/blog/**"
  - "apps/api/views/wagtail.py"
  - "apps/api/urls.py"
  - "frontend/src/components/code-editor/**"
  - "frontend/src/pages/WagtailExercisePage.jsx"
  - "frontend/src/pages/StepBasedExercisePage.jsx"
---

# Wagtail pages and exercises

- **Where things are.** Every page model is in `apps/blog/models.py`, courses, lessons and exercises included. React reads them through the function views in `apps/api/views/wagtail.py`, which look pages up by slug (Django models elsewhere in the API use ids); routes are in `apps/api/urls.py`. A new page type needs a view and a route there before React can see it.
- **Exercises.** Fill-in-the-blank templates mark blanks as `{{BLANK_1}}`, `{{BLANK_2}}`, and solutions are a JSON object keyed by blank number. Hints carry `triggerTime` and `triggerAttempts`. The editor widget is `BlankWidget` in `frontend/src/components/code-editor/InteractiveCodeEditor.jsx`.
- **What React renders.** `/exercises/<slug>` (`WagtailExercisePage.jsx`) switches on `exercise_type`: `fill_blank` gets `FillInBlankExercise.jsx`; `coding` gets `EditableCodePlayground` on `starter_code` (Python only; other languages get a notice), which really runs the code but grades nothing, so it never shows as completed; `project` shows only its description and instructions; `multiple_choice` and `quiz` get `MultipleChoiceQuiz`, fed by the reply's `quiz.questions` and `quiz.progressiveHints`, which `_page_quiz` and `_step_hints` in the view build from `question_data` for those two types only (answers included: a quiz is checked in the browser, like `solutions`). No other type sends anything from `question_data`. Code steps and multi-part exercises are a `StepBasedExercisePage` at `/step-exercises/<slug>`. `RunButtonCodeEditor` (step `code` steps, a lesson's `runnable_code_example` block) is read-only: given authored output (`mock_output`) it shows that, labelled as expected output, and runs nothing; without it, it really runs Python through the execute API, and other languages get no button. It never invents output. Answers are checked in the browser, so `solutions` is public. `solution_code`, test cases marked hidden and the `solution` of a lesson's `interactive_exercise` block are not: no API response carries them, and `apps/api/tests/test_exercise_answers_hidden.py` and `test_exercise_api_routes.py` check that.
- **New exercise content.** Use the `create-exercise` skill: it holds the data rules the pages impose and a script that checks a spec and creates the page. Do not run the seed commands in `apps/blog/management/commands/` against a database with content; some delete exercises.
