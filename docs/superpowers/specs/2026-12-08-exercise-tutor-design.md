# Robot tutor on exercise pages, AI behind the subscription

Approved by the owner on 2026-12-08.

## Why

Learners who get stuck on an exercise should be able to ask the same robot tutor that helps in lessons. The owner's rule for all AI features is **"Anything related to AI is subscription only unless they are in free trial."** Today nothing enforces that rule. The lesson tutor answers any logged-in user, and exercises carry an older AI helper that nobody gates.

## Goals

1. **One server-side check, `can_use_ai(user)`.** It is true for any of these:
   - **On the trial:** `date_joined` is less than 3 days ago (the trial facts the owner gave on 2026-12-07).
   - **Subscribed:** a new nullable `User.subscribed_until` datetime lies in the future. For now staff set it in the admin; payment code will set it later.
   - **Staff:** `is_staff` is true.

   Every endpoint that calls an AI model refuses a user without access. After this job that is only `POST /api/v1/tutor/`.
2. **The page knows the answer up front.** The current-user payload carries `can_use_ai`. Without access, the robot still shows, and a short note sits where the chat box would be, saying AI help comes with a subscription. A direct API call gets a refusal (403) worded the same way.
3. **The tutor reads exercises.** `ask_tutor` accepts `ExercisePage` and `StepBasedExercisePage` as well as `LessonPage`.
   - **One-question exercise:** `card_key` is `''`, and the context is the whole exercise.
   - **Exercise in steps:** `card_key` is `step-<n>`, the same key the puzzle hints use. `<n>` is the 0-based index into the steps sorted by `step_number`, as the API sends them. The context is that step.

   As in lessons, the model is given the blanks' answers, so it can judge how close the learner is, and its system prompt forbids repeating them. A full written solution (`solution_code`) is never sent, just as a lesson's `interactive_exercise.solution` is held back. Saved chats already point at `wagtailcore.Page`, so this needs no migration.
4. **The robot on both exercise pages,** placed beside the Run and Hint buttons in `FillBlankPuzzle`. It reuses `StepTutorProvider` and `StepTutorSlot`. It reacts to pass and fail, using the same cues as lesson footers, and stops moving after `MOVE_SECONDS`.
5. **The old AI assistant is removed completely** (the owner asked for this on 2026-12-08):
   - **Frontend:** `frontend/src/components/ai/` (`AIFloatingAssistant`, `AIErrorBoundary`, `index.js` and the test), and its use in `FillBlankPuzzle`.
   - **Backend:** `AIAssistanceView`, the `v1/ai-assistance/` route, and its tests.
   - **`apps/learning/services.py`:** the methods only that view used are removed. The methods the Wagtail admin and the `exercise_models.py` admin actions use stay. Those are staff-only, and staff always pass the check.

## Non-goals

- Payment code, and the trial and subscription screens.
- Real exercise scoring. A tutor question costs no points on exercises (`costsPoints: false`), because exercise points are only a number shown on the page today. My call: when exercise scoring exists, the lesson rule (2 of 10 per question) can be added.
- The Wagtail admin's own AI editor features. They are staff-only.

## Anti-goals

- A gate that exists only in the page. The server is the check; the page only words it.
- Two AI systems on exercise pages.
- Sending a full written solution to the model, or a reply that gives the answer (the existing prompt rules and the flag for long code blocks apply unchanged).

## Approaches

- **Reuse the lesson robot. Chosen.** `StepTutorProvider` and `StepTutorSlot` already separate "owns the robot and the chat" from "where it stands". One tutor, one gate, one set of tests.
- **Keep the old floating helper and gate it.** Rejected: two AI systems with two providers doing one job, and the owner asked for it to be removed.
- **Build a new exercise tutor.** Rejected: it repeats the lesson tutor.

## Left to the builder

- **The exact wording** of the subscription note and the 403 error. Keep it plain, and promise no price and no "no card needed" (see the trial facts).
- **How the exercise context is worded.** It covers the title, the description, the template with its blanks, the blanks' answers and the visible hints, and never `solution_code`.
- **Where `can_use_ai` lives:** probably a small module such as `apps/users/access.py`, called by the tutor view and the user serializer.
- **The trial length** is a named constant (3 days), not a setting.
