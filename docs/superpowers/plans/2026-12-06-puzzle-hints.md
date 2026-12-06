# Puzzle Hints Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Three free hints on every puzzle, generated from the answer, with each use recorded quietly on the server.

**Architecture:** A pure `nextHint()` in the puzzle module decides what a hint does from the spec and the store's state; `usePuzzle` applies it, counts down, and fires a fire-and-forget `POST /api/v1/puzzle-hints/`. A `HintButton` sits in the lesson answer bar and beside Check on exercise pages. A new `PuzzleHintUse` model in `apps/learning` stores the records.

**Tech Stack:** React 19 + TypeScript 6, CodeMirror 6 widgets, Vitest + Testing Library; Django 6.1 + DRF, `django_ratelimit`, PostgreSQL.

**Spec:** `docs/superpowers/specs/2026-12-06-puzzle-hints-design.md`

## Global Constraints

- Three hints per puzzle; free; the third fills in every gap. Hints never change grading, points, scores or lesson completion.
- Hint content is generated from the answer; no new authoring fields.
- Button labels, exactly: `Hint · 3 left`, `Hint · 2 left`, `Show answer`. Key **H** asks for a hint when focus is not in a text field.
- Footnote copy, exactly: `Hints are free. The third shows the answer.` Shown once a hint has been used or after a wrong check.
- Hint 1 messages, exactly: text gap `Line {n}: a {k}-character answer.`; slot `Line {n} needs {k} pieces.` (`1 piece` when k = 1); nothing wrong `Everything looks right — check it.`
- No new colours: use the current `--pz-*` variables (project 2 replaces them). No purple, orange, amber, burgundy or mauve anywhere.
- New UI code is `.ts`/`.tsx`. New Python functions carry type hints.
- The recording endpoint needs login and `@ratelimit` (per user); a failure is never shown to the learner.
- Work in `/tmp/claude-501/puzzle-hints` on branch `feat/puzzle-hints` (a clone; the main checkout can't take `.claude/skills` changes in the sandbox). Push to the GitHub URL from there. Run backend commands with the main checkout's `.venv` (`/Users/williamtower/projects/learning_studio/.venv/bin/python`), `DJANGO_SETTINGS_MODULE=learning_community.settings.development`, and a throwaway `SECRET_KEY`; frontend commands need `frontend/node_modules` (symlink the main checkout's).

## Review Focus

1. **A slot gap holding some right and some wrong pieces:** hint 2 must return all of that gap's pieces to the bank before placing the first correct one, and must pick a bank token whose text matches, even when a duplicate of that text is already used elsewhere. Test in Task 2.
2. **Hint 3 when the bank's matching tokens are spread across other gaps:** the fill must reassign token ids so every slot ends with the expected texts and no token is in two slots. Test in Task 2.
3. **Pressing H while typing in a text blank:** it must type an "h", not use a hint. Test in Task 4.
4. **A puzzle that is already correct:** no hint is used, nothing is recorded, and the button is gone. Test in Task 3.
5. **Recording against a page the learner can't see** (a draft, private or wrong-type page): 404, nothing stored. Test in Task 1.

---

### Task 1: Hint records on the server

**Files:**
- Modify: `apps/learning/models.py` (append `PuzzleHintUse`)
- Create: `apps/learning/migrations/0007_puzzlehintuse.py` (via `makemigrations learning`)
- Modify: `apps/learning/admin.py` (read-only admin)
- Create: `apps/api/views/puzzle_hints.py`
- Modify: `apps/api/urls.py` (route `v1/puzzle-hints/`, name `puzzle-hints`)
- Test: `apps/api/tests/test_puzzle_hints.py`

**Interfaces:**
- Produces: `POST /api/v1/puzzle-hints/` with JSON `{"page_id": int, "puzzle_key": str, "level": 1|2|3}` → `201` empty body; `400` bad body; `401/403` signed out; `404` page missing, not live, not public, or not a `LessonPage`/`ExercisePage`/`StepBasedExercisePage`; `429` over limit.
- Model `PuzzleHintUse(user FK users.User CASCADE related_name="puzzle_hint_uses", page FK wagtailcore.Page CASCADE related_name="+", puzzle_key CharField(max_length=64, blank=True), level PositiveSmallIntegerField, created_at DateTimeField(auto_now_add))`, `Meta.indexes = [Index(fields=["user", "page"])]`, `Meta.constraints = [CheckConstraint(condition=Q(level__gte=1, level__lte=3), name="puzzle_hint_level_1_3")]`, `ordering = ["-created_at"]`.

- [ ] **Step 1: Write the failing tests** in `test_puzzle_hints.py`, building a course + lesson like `test_lesson_progress.py` and an `ExercisePage`:
  - `test_records_a_hint` — signed in, POST `{page_id: lesson.id, puzzle_key: "abc", level: 2}` → 201; one row with those values and `user`.
  - `test_signed_out_is_refused` — no login → 401 or 403; no rows.
  - `test_bad_level_is_refused` — level 0, 4, "2a", missing → 400 each; no rows.
  - `test_long_puzzle_key_is_refused` — 65 characters → 400.
  - `test_unknown_draft_or_other_page_type_is_404` — missing id, a lesson with `live=False`, and the `CoursePage` id → 404 each; no rows.
  - `test_exercise_page_is_accepted` — `ExercisePage` id, `puzzle_key: ""` → 201.
  - `test_rate_limited` — patch the rate to `2/m` (or post 61 times at the real rate) → 429 on the one over.
- [ ] **Step 2: Run, expect failures** — `.venv/bin/python manage.py test apps.api.tests.test_puzzle_hints` → errors (no model/route).
- [ ] **Step 3: Implement** the model, `makemigrations learning`, a `ModelAdmin` with every field read-only and `has_add_permission → False`, and `record_puzzle_hint(request: Request) -> Response` decorated `@api_view(["POST"])`, `@permission_classes([IsAuthenticated])`, `@ratelimit(key="user", rate="60/m", method="POST", block=True)`. Validate with a small DRF `Serializer` (`page_id` IntegerField, `puzzle_key` CharField max 64 allow_blank default "", `level` IntegerField 1–3). Resolve the page with `Page.objects.live().public().filter(pk=...).specific()` and 404 unless `isinstance(page, (LessonPage, ExercisePage, StepBasedExercisePage))`. Return `Response(status=201)`.
- [ ] **Step 4: Run, expect pass** — same command → OK. Also `manage.py makemigrations --check --dry-run` → "No changes detected".
- [ ] **Step 5: Commit** — `feat(api): record puzzle hint use`.

### Task 2: Lesson blocks carry their ids; the pure hint logic

**Files:**
- Modify: `apps/api/content_serializers/streamfield.py` (add `entry["id"] = getattr(block, "id", None)`)
- Test: `apps/api/tests/test_lesson_detail.py` (one new test)
- Modify: `frontend/src/components/puzzle/puzzleStore.ts`
- Create: `frontend/src/components/puzzle/hints.ts`
- Test: `frontend/src/components/puzzle/hints.test.ts`, `frontend/src/components/puzzle/puzzleStore.test.ts`

**Interfaces:**
- Produces (store): `fillText(id: string, value: string): void`, `fillSlot(id: string, tokenIds: readonly number[]): void` (both clear marks; `fillSlot` returns any tokens the slot held to the bank and keeps `history` consistent), `setHinted(id: string | null): void`, and `PuzzleState.hinted: string | null` (cleared to `null` by every other state change).
- Produces (logic):
  ```ts
  export type HintLevel = 1 | 2 | 3
  export interface Hint { level: HintLevel; targetId: string | null; message: string; apply: (store: PuzzleStore) => void }
  export function nextHint(spec: PuzzleSpec, store: PuzzleStore, used: number): Hint | null  // null when used >= 3
  export function isGapRight(spec: PuzzleSpec, store: PuzzleStore, id: string): boolean
  ```
  The target is the first blank in `spec.blanks` order for which `isGapRight` is false; `targetId` is `null` when every gap is right (levels 1–2 then use the "Everything looks right" message and `apply` only clears `hinted`). The line number is the 1-based template line that holds `{{id}}`.

- [ ] **Step 1: Backend test** `test_blocks_carry_their_ids` — every entry in `content` has a non-empty string `id`. Run `manage.py test apps.api.tests.test_lesson_detail` → FAIL; add the line; → PASS.
- [ ] **Step 2: Write failing store tests** — `fillSlot` on a slot holding tokens [a, b] with [c] leaves [c], a and b unplaced, `history` without a/b; `fillText` clears marks; `setHinted('BLANK_1')` then `setText` → `hinted === null`; `reset()` → `hinted === null`.
- [ ] **Step 3: Write failing `hints.test.ts`** with a two-line template (`x = {{BLANK_1}}\nprint({{SLOT_1}})`, `BLANK_1` accepts `"5"`/`"five"`, `SLOT_1` expects `["a", "b"]` with bank tokens `a, b, a, z`):
  - level 1 on an empty puzzle → `targetId 'BLANK_1'`, message `Line 1: a 1-character answer.`; `apply` sets `hinted` to `BLANK_1` and changes no answer.
  - with `BLANK_1` right, level 1 → `SLOT_1`, `Line 2 needs 2 pieces.`
  - level 2 on text → text becomes `"5"`'s first character `"5"`; on a text gap holding `"zz"` → `"5"`.
  - level 2 on a slot holding `[z, b]` → slot holds exactly one token whose text is `a`; `z` and `b` are back in the bank. (Review Focus 1)
  - level 3 → every gap right (`isGapRight` true for all), then `grade(spec, store)` gives all `correct`. With one `a` already placed in another slot of a second puzzle, level 3 still ends with no token in two slots. (Review Focus 2)
  - every gap right, unchecked → level 1 has `targetId null` and message `Everything looks right — check it.`
  - `used = 3` → `null`.
- [ ] **Step 4: Run, expect failures** — `cd frontend && npx vitest run src/components/puzzle/hints.test.ts src/components/puzzle/puzzleStore.test.ts`.
- [ ] **Step 5: Implement** the store methods and `hints.ts`. `isGapRight` reuses `grade.ts`'s comparison for one blank (export a `gradeBlank(spec, store, id): Mark` from `grade.ts` rather than duplicating it). Text answers use `expected.accepted[0]`.
- [ ] **Step 6: Run, expect pass**; also run the whole `src/components/puzzle` folder.
- [ ] **Step 7: Commit** — `feat(puzzle): generate hints from the answer`.

### Task 3: `usePuzzle` hints, the gap ring and recording

**Files:**
- Modify: `frontend/src/components/puzzle/usePuzzle.ts`
- Create: `frontend/src/components/puzzle/recordHint.ts`
- Modify: `frontend/src/components/puzzle/blankFields.ts` (ring class `pz-hinted` when `state.hinted === def.id`)
- Modify: `frontend/src/components/puzzle/puzzle.css` (`.pz-hinted`: 2px outline in `--pz-ring`, offset 2px)
- Modify: `frontend/src/components/puzzle/index.ts` (export `nextHint`, `HintLevel`, `HintTarget`)
- Test: `frontend/src/components/puzzle/usePuzzle.test.tsx` (new), `PuzzleCode.test.tsx` (ring)

**Interfaces:**
- Consumes: `nextHint`, store `hinted` (Task 2); `POST /api/v1/puzzle-hints/` (Task 1).
- Produces:
  ```ts
  export interface HintTarget { pageId: number; puzzleKey: string }
  export function usePuzzle(input: PuzzleSpec, target?: HintTarget): Puzzle
  // Puzzle gains:
  hintsLeft: number            // 3, 2, 1, 0
  hintMessage: string          // the last hint's message, '' before any
  hint: () => void             // no-op when status === 'correct' or hintsLeft === 0
  ```
  `recordHint(target: HintTarget, level: HintLevel): void` posts through `api.post('/puzzle-hints/', { page_id, puzzle_key, level })` from `utils/api` and swallows any rejection. No call when `target` is undefined.

- [ ] **Step 1: Failing tests** (`renderHook`, `vi.mock('../../utils/api')`):
  - three `hint()` calls → `hintsLeft` 2, 1, 0; `api.post` called with levels 1, 2, 3 and the target's ids; a fourth call changes nothing and posts nothing.
  - `api.post` rejecting → no throw, `hintsLeft` still drops.
  - after `check()` returns all-correct, `hint()` → `hintsLeft` unchanged, no post. (Review Focus 4)
  - `store.reset()` after one hint → `hintsLeft` still 2.
  - a new spec (different content) → `hintsLeft` back to 3.
  - `PuzzleCode.test.tsx`: after hint 1, the target field's element has class `pz-hinted`; after typing, it doesn't.
- [ ] **Step 2: Run, expect failures** — `npx vitest run src/components/puzzle`.
- [ ] **Step 3: Implement.** Keep the used-count in the same state object as the store so it resets exactly when the store is rebuilt.
- [ ] **Step 4: Run, expect pass.**
- [ ] **Step 5: Commit** — `feat(puzzle): use and record hints from usePuzzle`.

### Task 4: The hint button, in lessons

**Files:**
- Create: `frontend/src/components/puzzle/HintButton.tsx`
- Modify: `frontend/src/components/puzzle/index.ts`
- Modify: `frontend/src/components/step-player/StepFooter.tsx` (optional `aside?: ReactNode` rendered left of the primary button; optional `note?: ReactNode` under the verdict)
- Modify: `frontend/src/components/step-player/PuzzleStep.tsx`, `StepPlayer.tsx` (new props `pageId?: number`; pass `{ pageId, puzzleKey: card.block.id ?? '' }`), `frontend/src/components/step-player/lessonCards.ts` (no change if `LessonBlock.id` already flows)
- Modify: `frontend/src/pages/WagtailLessonPage.jsx` (pass `pageId={lesson.id}`)
- Modify: `frontend/src/components/step-player/step-player.css` (button and note styles from existing variables)
- Test: `frontend/src/components/puzzle/HintButton.test.tsx`, `frontend/src/components/step-player/StepPlayer.test.tsx`

**Interfaces:**
- Consumes: `Puzzle.hint`, `hintsLeft`, `hintMessage`, `status` (Task 3).
- Produces: `HintButton({ puzzle }: { puzzle: Puzzle }): JSX.Element | null` — a pill `<button type="button">` labelled per Global Constraints; returns `null` when `status === 'correct'` or `hintsLeft === 0`. It installs a `keydown` listener on `window` for `h`/`H` (no modifiers, not `defaultPrevented`, target not a text field — reuse `PuzzleCard`'s `isTyping`, moved to `puzzle/isTyping.ts` and exported) and removes it on unmount.

- [ ] **Step 1: Failing tests:**
  - `HintButton`: labels go `Hint · 3 left` → `Hint · 2 left` → `Show answer` → gone; pressing H on `document.body` uses a hint; H typed into a text blank inserts "h" and leaves the label at `Hint · 3 left` (Review Focus 3); Ctrl+H does nothing.
  - `StepPlayer`: a lesson puzzle card shows the hint button in the footer; after one hint the live region contains the hint message and the note `Hints are free. The third shows the answer.`; after hint 3, Check is enabled and pressing it shows `Correct`; `api.post` received `page_id` from the `pageId` prop and the block's id.
- [ ] **Step 2: Run, expect failures** — `npx vitest run src/components/puzzle src/components/step-player`.
- [ ] **Step 3: Implement.** The hint message goes in `StepFooter`'s existing `role="status"` region while `status === 'answering'`; the verdict text replaces it after a check.
- [ ] **Step 4: Run, expect pass**; plus `npm run type-check`.
- [ ] **Step 5: Commit** — `feat(lessons): hint button in the answer bar`.

### Task 5: Hints on exercise pages; the old panel shrinks

**Files:**
- Modify: `frontend/src/components/code-editor/FillBlankPuzzle.tsx` (drop `ProgressiveHintPanel` and `wrongAttempts`; new prop `hintTarget?: HintTarget`; render `HintButton` beside Check and the hint message/note in the existing `role="status"` div)
- Modify: `frontend/src/pages/WagtailExercisePage.jsx` (`hintTarget={{ pageId: exercise.id, puzzleKey: '' }}`)
- Modify: `frontend/src/pages/StepBasedExercisePage.jsx` (`hintTarget={{ pageId: exercise.id, puzzleKey: \`step-${stepIndex}\` }}`)
- Modify: `frontend/src/components/code-editor/ProgressiveHintPanel.jsx` → rename to `AuthorHints.tsx`; update `MultipleChoiceQuiz.jsx` and `StepBasedExercisePage.jsx` code steps; delete the export line in `code-editor/index.js`
- Test: `frontend/src/components/code-editor/AuthorHints.test.tsx` (replaces `ProgressiveHintPanel.test.jsx`), `frontend/src/pages/WagtailExercisePage.test.tsx`, `frontend/src/pages/StepBasedExercisePage.test.tsx`

**Interfaces:**
- Consumes: `HintButton`, `HintTarget`, `usePuzzle(spec, target)` (Tasks 3–4).
- Produces: `AuthorHints({ hints }: { hints: { title?: string; content: string; plain?: boolean }[] }): JSX.Element | null` — a `Show a hint` button that reveals the author's hints one at a time in order, `plain` hints as text and the rest through `sanitizeRich`; no timers, no levels bar, neutral `--pz-*`/Tailwind slate colours only.

- [ ] **Step 1: Failing tests:**
  - `AuthorHints`: the two existing sanitising tests, ported (plain text kept verbatim; `<script>` removed); hints appear one per click; the button goes after the last; `grep -E "purple|orange|amber"` over the file finds nothing (assert in the test by reading no class containing those words from the rendered DOM).
  - `WagtailExercisePage`: hint button present; after hint 3 Check passes; `api.post` got `{ page_id: <exercise id>, puzzle_key: '' , level }`.
  - `StepBasedExercisePage`: a fill-blank step posts `puzzle_key: 'step-0'`.
- [ ] **Step 2: Run, expect failures** — `npx vitest run src/components/code-editor src/pages`.
- [ ] **Step 3: Implement** (`git mv` the panel, then rewrite it).
- [ ] **Step 4: Run, expect pass.** Then `rg -n "ProgressiveHintPanel" frontend/src` → no matches.
- [ ] **Step 5: Commit** — `feat(exercises): generated hints; author hints without timers`.

### Task 6: Whole-branch checks, docs, PR

**Files:**
- Modify: `CLAUDE.md` ("Exercises" bullet: hints are generated from the answer on puzzles; `progressive_hints` now only feed `AuthorHints` on code steps and quizzes; `triggerTime`/`triggerAttempts` are ignored)

- [ ] **Step 1:** `cd frontend && npm run type-check && npm run lint && npm test -- --run && npm run build` → all pass.
- [ ] **Step 2:** `.venv/bin/python manage.py test apps.api apps.learning` and `manage.py makemigrations --check --dry-run` (Docker running for `security.E002`) → OK; `pre-commit run --files <changed files>` → pass.
- [ ] **Step 3:** Update the CLAUDE.md bullet; commit `docs: hints are generated on puzzles`.
- [ ] **Step 4:** One `/code-review` pass on the branch diff; fix real findings; re-run the touched tests.
- [ ] **Step 5:** Push `feat/puzzle-hints` and open the PR against `main`, listing what ran.
