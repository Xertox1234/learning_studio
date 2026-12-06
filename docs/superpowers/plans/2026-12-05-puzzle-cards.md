# Puzzle Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the four old blank editors with one CodeMirror puzzle module (inline type-in blanks, tap-to-build slots), show lessons one card at a time, and move the exercise pages onto the same module.

**Architecture:** A framework-light core in `frontend/src/components/puzzle/`: a pure answer store, a grader and parsers that turn each content shape into one `PuzzleSpec`, plus CodeMirror widgets whose `eq()` compares only the blank id. Two thin wrappers use it: a step player for lessons and a drop-in replacement for `FillInBlankExercise` on exercise pages. The backend gains one lesson block, `tap_build_code`.

**Tech Stack:** React 19, TypeScript 6 (strict), CodeMirror 6 (`@codemirror/view`, `state`, `language`, the six `lang-*` packages already installed), Vitest + jsdom, Django 6.1 / Wagtail 8.1 StreamField.

**Spec:** the decisions in the "Decisions" section below, and the prototype in PR #50 (`frontend/src/prototype/puzzle/`), which the user tried and approved on 2026-12-05. The prototype is the reference implementation for the store, widgets and CSS; production code starts from it, not from the old editors.

## Decisions (the spec)

- Engine: CodeMirror 6 with widgets. Widget `eq()` compares the blank id only. Answers live in one external store; React reads it with `useSyncExternalStore`.
- Grading everywhere: the trimmed answer must equal the solution or one of `alternative_solutions` exactly. Case matters. The exercise page's any-quoted-string rule goes.
- `{{CHOICE_N}}` renders as a one-token tap-to-fill slot, fed by the block's existing `choices`. No dropdowns.
- Tap-to-build: tokens come from the solution plus distractors, shown in a seeded shuffle. Used tokens stay in place, dimmed. Remove takes back the token placed last; Reset clears all.
- Fields sit inside the code line and must not change its height.
- After a correct answer: HTML and CSS show a sandboxed preview (`<iframe sandbox="">`); Python and other languages show the author's explanation. No code runs in lessons.
- Narrow screens: lines never wrap; the code block scrolls sideways; code is 16px below 640px wide.
- Lessons become a step player: one card at a time, a segmented progress bar, a Check / Continue footer, and a completion screen.
- Our own look, built on the site tokens in `src/styles/index.css`. Nothing copied from the reference app.

## Global Constraints

- New UI is `.ts` / `.tsx` under `frontend/src/`; edits to existing `.jsx` files are maintenance only.
- Never pass unsanitised content to `dangerouslySetInnerHTML`; rich text goes through `sanitizeHTML` from `frontend/src/utils/sanitize.js`. The preview iframe gets `sandbox=""` (no tokens), so no script in it can run.
- The data contract stays: `{{BLANK_N}}` and `{{CHOICE_N}}`, and solutions keyed by the bare number (`{"1": "name"}`). The new `{{SLOT_N}}` placeholder exists only in the new `tap_build_code` block.
- Code execution stays exactly as it is on exercise pages (`executeCode`, Docker, login required). No new execution path.
- `manage.py` commands need `DJANGO_SETTINGS_MODULE=learning_community.settings.development`; backend tests need PostgreSQL and a running Docker daemon.
- Each milestone below is one PR to `main` and must pass the frontend CI (`npm run type-check`, `npm run lint`, `npm test`, `npm run build`) and, where Python changes, the backend CI (`manage.py check`, `makemigrations --check`, `manage.py test`).
- Do not rebuild `static/react` until Milestone 4.

## Review Focus

1. **A placeholder with no solution** (`{{BLANK_3}}` but `solutions` has only `"1"` and `"2"`): the card shows "This puzzle can't be shown: BLANK_3 has no answer." instead of crashing the lesson. Test in Task 2.
2. **Numeric or non-string solutions** (`{"1": 5}`): treated as the string `"5"`, so typing `5` is correct. Test in Task 2.
3. **The same answer in two CHOICE blanks** (both solutions are `def`): the bank holds two `def` tokens, so both slots can be filled. Test in Task 2.
4. **Windows line endings and tabs in the template** (`\r\n`, `\t`): `\r\n` becomes `\n`; tabs stay as typed and render at CodeMirror's tab size, and line numbers match the author's lines. Test in Task 2.
5. **A lesson with no interactive blocks, or no blocks at all**: the step player shows the reading cards and then the completion screen; an empty lesson shows "This lesson has no content yet." Test in Task 6.

---

## File Structure

```
frontend/src/components/puzzle/          (new, production)
  types.ts            PuzzleSpec, BlankDef, Token, Mark, ParseResult
  puzzleStore.ts      answer state (from the prototype + history + lock)
  grade.ts            grade(spec, state) -> marks
  parse.ts            block / exercise data -> ParseResult
  blankFields.ts      CodeMirror widgets (from the prototype)
  PuzzleCode.tsx      read-only editor; language + theme in Compartments
  usePuzzle.ts        store + status + check for one spec
  PuzzleCard.tsx      code panel, Remove/Reset, TokenBank, preview
  TokenBank.tsx
  ResultPreview.tsx   sandboxed iframe for html/css
  puzzle.css
  index.ts
  *.test.ts(x)
frontend/src/components/step-player/     (new)
  lessonCards.ts      StreamField blocks -> cards
  StepPlayer.tsx      header, progress, card, footer, keys, completion
  StepFooter.tsx
  QuizStep.tsx        the lesson `quiz` block as a card
  PuzzleStep.tsx      PuzzleCard + StepFooter
  step-player.css
frontend/src/components/code-editor/
  FillBlankPuzzle.tsx (new) replaces FillInBlankExercise.jsx on exercise pages
apps/blog/models.py                       + tap_build_code block
apps/api/content_serializers/streamfield.py + tap_build_code branch
apps/api/tests/test_puzzle_blocks.py      (new)
```

---

## Milestone 1 — Core puzzle module (PR 1)

### Task 1: Types, store and grader

**Files:**
- Create: `frontend/src/components/puzzle/types.ts`, `puzzleStore.ts`, `grade.ts`
- Test: `frontend/src/components/puzzle/puzzleStore.test.ts`, `grade.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type PuzzleLanguage = 'python' | 'javascript' | 'html' | 'css' | 'java' | 'cpp'
  export type BlankKind = 'text' | 'slot'
  export interface BlankDef { id: string; kind: BlankKind; size: number; position: number }
  export interface Token { id: number; text: string }
  export type Mark = 'correct' | 'incorrect'
  export type Expected = { kind: 'text'; accepted: string[] } | { kind: 'slot'; tokens: string[] }
  export interface PuzzleSpec {
    language: PuzzleLanguage
    template: string                       // placeholders as {{BLANK_n}} / {{SLOT_n}} / {{CHOICE_n}}
    blanks: BlankDef[]                     // in template order; id is "BLANK_1" etc.
    tokens: Token[]                        // already shuffled
    expected: Record<string, Expected>     // keyed by blank id
    explanation: string                    // plain text, may contain `code` spans
  }
  export type ParseResult = { ok: true; spec: PuzzleSpec } | { ok: false; error: string }
  ```
  `PuzzleStore` keeps the prototype's public API (`getSnapshot`, `subscribe`, `setText`, `place`, `removeAt`, `removeLast`, `reset`, `setMarks`, `isComplete`, `isLocked`, `usedTokenIds`, `tokenText`, `answerText`) and adds `constructor(spec: PuzzleSpec)`.
  `grade(spec: PuzzleSpec, store: PuzzleStore): Record<string, Mark>`.

- [ ] **Step 1: Write the failing tests.** Port the behaviour the prototype was checked against in the browser into `puzzleStore.test.ts`:
  - `place` fills the first slot with room; returns `false` when every slot is full or the token is used.
  - `removeLast` takes back the most recent token even after an earlier chip was removed and refilled (place A,B in a 2-slot puzzle; `removeAt` slot 1; place C; `removeLast` removes C).
  - Every edit clears the marks; once `setMarks` makes every mark correct, `setText`, `place`, `removeAt` and `reset` change nothing.
  - `isComplete` is false while a text blank is only whitespace.
  
  In `grade.test.ts`:
  - `'  name '` against `accepted: ['name']` → `correct`; `'Name'` → `incorrect` (case matters).
  - An alternative is accepted: `accepted: ['name', 'n']`, answer `'n'` → `correct`.
  - A slot holding tokens `['i', ' in ', 'range(2)']` against `tokens: ['i', ' in ', 'range(3)']` → `incorrect`; the right three → `correct`.
  - Two tokens with the same text are interchangeable: a slot expecting `['def']` is correct with either `def` token.
- [ ] **Step 2: Run them to see them fail.** `cd frontend && npx vitest run src/components/puzzle` → FAIL, modules not found.
- [ ] **Step 3: Implement.** Copy `frontend/src/prototype/puzzle/puzzleStore.ts` and make the constructor take a `PuzzleSpec`. Move `grade` from `PuzzlePrototypePage.tsx` into `grade.ts`, reading `spec.expected`; slots compare token text in order, so duplicate tokens are interchangeable.
- [ ] **Step 4: Run the tests to see them pass.** Same command → PASS.
- [ ] **Step 5: Commit.** `git commit -m "Add puzzle store and grader"`

### Task 2: Parsers for every content shape

**Files:**
- Create: `frontend/src/components/puzzle/parse.ts`
- Test: `frontend/src/components/puzzle/parse.test.ts`

**Interfaces:**
- Consumes: types from Task 1.
- Produces:
  ```ts
  fromFillBlankBlock(v: { language?: string; template: string; solutions: Record<string, unknown>;
    alternative_solutions?: Record<string, unknown>; ai_hints?: Record<string, unknown> }): ParseResult
  fromMultipleChoiceBlock(v: { language?: string; template: string; choices: Record<string, unknown>;
    solutions: Record<string, unknown>; ai_explanations?: Record<string, unknown> }): ParseResult
  fromTapBuildBlock(v: { language?: string; template: string; solutions: Record<string, unknown>;
    distractors?: unknown; explanation?: string }): ParseResult
  fromExercise(e: { template?: string; template_code?: string; solutions?: Record<string, unknown>;
    alternativeSolutions?: Record<string, unknown>; programming_language?: string }): ParseResult
  ```
  The value shapes are what `serialize_streamfield` and the exercise detail view already send (`apps/api/content_serializers/streamfield.py`, `apps/api/views/wagtail.py` around line 1133).

Rules the parsers apply:
- `\r\n` → `\n`. An unknown or missing language → `'python'`.
- A blank's solution is `solutions[n]` where `n` is the number in the placeholder. Values are converted with `String()`; for a slot, an array of strings.
- Text blank size (minimum width in ch) = `max(4, longest accepted answer)`.
- CHOICE: the bank holds one token per distinct option text across every CHOICE blank, plus an extra copy for each additional blank whose solution has the same text. A solution missing from its blank's options is an error.
- Tap-build: tokens = every slot's solution tokens + `distractors`; a token that is blank after trimming is an error.
- The shuffle is seeded by a hash of the template (mulberry32 or the prototype's LCG), so a puzzle always shows the same order.
- `explanation`: for fill-blank, the `ai_hints` values joined with a space in blank order; for multiple choice, the `ai_explanations` values the same way; for tap-build, `explanation`; for exercises, `''`.
- A template with no placeholder → `{ ok: false, error: 'This puzzle has no blanks.' }`. A placeholder with no solution → `{ ok: false, error: "This puzzle can't be shown: BLANK_3 has no answer." }` (with that blank's id).

- [ ] **Step 1: Write the failing tests** in `parse.test.ts`, one per rule above, plus the four Review Focus cases 1–4. Use the prototype's sample cards (`frontend/src/prototype/puzzle/cards.ts`) as fixtures, rewritten into the block shapes.
- [ ] **Step 2: Run them to see them fail.** `npx vitest run src/components/puzzle/parse.test.ts` → FAIL.
- [ ] **Step 3: Implement the four functions** in `parse.ts`, sharing one `buildSpec(template, language, expected, extraTokens, explanation)` helper.
- [ ] **Step 4: Run the tests to see them pass.** → PASS.
- [ ] **Step 5: Commit.** `git commit -m "Parse lesson blocks and exercises into puzzle specs"`

### Task 3: Editor and widgets

**Files:**
- Create: `frontend/src/components/puzzle/blankFields.ts`, `PuzzleCode.tsx`, `puzzle.css`
- Test: `frontend/src/components/puzzle/PuzzleCode.test.tsx`

**Interfaces:**
- Consumes: `PuzzleStore`, `PuzzleSpec`.
- Produces: `<PuzzleCode spec={PuzzleSpec} store={PuzzleStore} isDark={boolean} onEnter={() => void} />`.

- [ ] **Step 1: Write the failing test.** Render `PuzzleCode` in jsdom with a one-blank Python spec. At the top of the file stub what jsdom lacks for CodeMirror's measuring: `Range.prototype.getClientRects` and `getBoundingClientRect` returning empty rects, and `document.createRange` if it is missing. Assertions:
  - `getByRole('textbox', { name: 'Blank 1 of 1' })` exists.
  - After `fireEvent.input` with `'nam'`, the same element is still in the document (`toBe` the one found before) and `store.getSnapshot().text.BLANK_1 === 'nam'`.
  - Re-rendering with `isDark` flipped keeps the same element and its value.
  - Once the store is locked, the input has `readOnly === true`.
- [ ] **Step 2: Run it to see it fail.** → FAIL.
- [ ] **Step 3: Implement.** Copy `blankFields.ts`, `PuzzleCode.tsx` and `puzzle.css` from `frontend/src/prototype/puzzle/`. Changes: the language goes in a second `Compartment` with a map `python → python()`, `javascript → javascript()`, `html → html()`, `css → css()`, `java → java()`, `cpp → cpp()`. The props take `spec` instead of `template` + `language`. Keep the line-height rule: underlines are inset `box-shadow`s, never borders.
- [ ] **Step 4: Run it to see it pass.** → PASS.
- [ ] **Step 5: Commit.** `git commit -m "Add the puzzle editor with inline fields and slots"`

### Task 4: Card, token bank and preview

**Files:**
- Create: `frontend/src/components/puzzle/usePuzzle.ts`, `TokenBank.tsx`, `ResultPreview.tsx`, `PuzzleCard.tsx`, `index.ts`
- Test: `frontend/src/components/puzzle/PuzzleCard.test.tsx`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  ```ts
  usePuzzle(spec: PuzzleSpec): { store: PuzzleStore; status: 'answering' | 'correct' | 'incorrect';
    complete: boolean; check: () => Record<string, boolean> }
  <PuzzleCard puzzle={ReturnType<typeof usePuzzle>} spec={PuzzleSpec} isDark={boolean} onEnter={() => void} />
  <ResultPreview spec={PuzzleSpec} store={PuzzleStore} />   // renders null unless language is html or css
  ```
  `check()` sets the marks and returns `{ "1": true, "2": false }` keyed by the bare number, which is the shape `onValidate` callers already receive.
  `index.ts` re-exports `usePuzzle`, `PuzzleCard`, `ResultPreview` and the `parse.ts` functions.

- [ ] **Step 1: Write the failing tests.**
  - With a tap-build spec, clicking the bank token `i` puts a chip labelled `Remove i` in the slot. The token now has `aria-disabled="true"` and keeps focus.
  - With a CSS spec in the correct state, `ResultPreview` renders an iframe whose `sandbox` attribute is `''` and whose `srcdoc` contains the learner's CSS and the fixed sample document `<h1>Heading</h1><p>A paragraph with <a href="#">a link</a>.</p><button>Button</button>`.
  - With a Python spec, `ResultPreview` renders nothing.
- [ ] **Step 2: Run them to see them fail.** → FAIL.
- [ ] **Step 3: Implement**, moving `TokenBank` and the preview out of `PuzzlePrototypePage.tsx`. HTML preview = the filled template; CSS preview = the sample document with the filled template in a `<style>`. Fill placeholders with a replacer function, never a replacement string, so a `$` in an answer stays literal.
- [ ] **Step 4: Run all puzzle tests, the type-check and lint.** `npx vitest run src/components/puzzle && npm run type-check && npx eslint src/components/puzzle` → all pass.
- [ ] **Step 5: Commit, then open PR 1.** `git commit -m "Add puzzle card, token bank and result preview"`

---

## Milestone 2 — Lesson step player and the tap-build block (PR 2)

### Task 5: `tap_build_code` lesson block

**Files:**
- Modify: `apps/blog/models.py` (the `content` StreamField of `LessonPage`, after `multiple_choice_code`, around line 880)
- Modify: `apps/api/content_serializers/streamfield.py:118`
- Create: migration `apps/blog/migrations/0013_*.py` (generated)
- Test: `apps/api/tests/test_puzzle_blocks.py`

**Interfaces:**
- Produces: a block `tap_build_code` with fields `title` (CharBlock, optional), `language` (the same six choices, default `python`), `template` (TextBlock, help: `Code with {{SLOT_1}}, {{SLOT_2}} where the learner builds code from tokens`), `solutions` (TextBlock, help: `JSON: {"1": ["i", " in ", "range(3)"]}. Tokens are exact text, spaces included`), `distractors` (TextBlock, optional, help: `JSON array of extra tokens: [" of ", "range(2)"]`), `explanation` (TextBlock, optional, help: `Shown after a correct answer`).
  Serialized value: `{ title, language, template, solutions: dict, distractors: list, explanation }`, with `solutions` and `distractors` parsed through `_parse_json_maybe` (defaults `{}` and `[]`).

- [ ] **Step 1: Write the failing test.** Build a `StreamValue` on a `LessonPage` with one `tap_build_code` block whose JSON fields are strings, call `serialize_streamfield(page.content, request)`, and assert the entry is `{'type': 'tap_build_code', 'value': {..., 'solutions': {'1': ['i', ' in ', 'range(3)']}, 'distractors': [' of '], ...}}`. Add a second case: invalid JSON in `distractors` gives `[]`.
- [ ] **Step 2: Run it to see it fail.** `.venv/bin/python manage.py test apps.api.tests.test_puzzle_blocks` (with the settings prefix) → FAIL.
- [ ] **Step 3: Add the block and the serializer branch**, then `makemigrations blog`.
- [ ] **Step 4: Run the test, then `makemigrations --check`.** → PASS, "No changes detected".
- [ ] **Step 5: Commit.** `git commit -m "Add the tap_build_code lesson block"`

### Task 6: Split a lesson into cards

**Files:**
- Create: `frontend/src/components/step-player/lessonCards.ts`
- Test: `frontend/src/components/step-player/lessonCards.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type LessonBlock = { type: string; value: unknown; id?: string }
  export type LessonCard =
    | { kind: 'reading'; blocks: LessonBlock[] }
    | { kind: 'quiz'; block: LessonBlock }
    | { kind: 'puzzle'; block: LessonBlock; parsed: ParseResult; title: string }
  export function lessonCards(blocks: LessonBlock[]): LessonCard[]
  ```

Rules: `quiz`, `fill_blank_code`, `multiple_choice_code` and `tap_build_code` each become their own card. Every other block joins a reading card. A `heading` block starts a new reading card, unless the current reading card is still empty. A reading card is never empty.

- [ ] **Step 1: Write the failing tests:** text, code_example, quiz, text → `[reading(2), quiz, reading(1)]`; text, heading, text → `[reading(1), reading(2)]`; an empty list → `[]` (Review Focus 5); a `fill_blank_code` block with a missing solution → a `puzzle` card whose `parsed.ok` is `false`.
- [ ] **Step 2: Run them to see them fail.** → FAIL.
- [ ] **Step 3: Implement `lessonCards`.**
- [ ] **Step 4: Run them to see them pass.** → PASS.
- [ ] **Step 5: Commit.** `git commit -m "Split lesson content into step cards"`

### Task 7: Step player on the lesson page

**Files:**
- Create: `frontend/src/components/step-player/StepPlayer.tsx`, `StepFooter.tsx`, `QuizStep.tsx`, `PuzzleStep.tsx`, `step-player.css`
- Modify: `frontend/src/pages/WagtailLessonPage.jsx` (the body that maps blocks at around line 381; the `FillBlankCodeBlock` and `MultipleChoiceCodeBlock` functions at lines 170–215 go)
- Delete: `frontend/src/components/code-editor/MinimalFillBlankEditor.jsx`, `MinimalMultipleChoiceBlanks.jsx`, and their exports in `code-editor/index.js`
- Test: `frontend/src/components/step-player/StepPlayer.test.tsx`

**Interfaces:**
- Consumes: `lessonCards`, `usePuzzle`, `PuzzleCard`, `ResultPreview`.
- Produces:
  ```ts
  <StepPlayer
    cards={LessonCard[]}
    renderReading={(blocks: LessonBlock[]) => ReactNode}   // the lesson page's existing block renderer
    onExit={() => void}
    onComplete?={() => void} />
  ```
  `StepFooter` props: `{ status: 'answering' | 'correct' | 'incorrect' | 'reading'; explanation: string; primary: { label: string; enabled: boolean; run: () => void } }`.

Behaviour, from the prototype: a reading card's primary is Continue, always enabled. Mod+Enter runs the primary from anywhere; Enter does it inside a text field. Digits 1–9 without modifiers choose quiz options. Backspace outside an input removes the last token. A puzzle card whose parse failed shows its `error` in a notice, with Continue enabled so the lesson isn't blocked. The completion screen says "Lesson complete" and offers "Back to the course" (`onExit`). An empty card list shows "This lesson has no content yet." Quiz `explanation` is rich text and goes through `sanitizeHTML(..., { mode: 'rich' })`.

- [ ] **Step 1: Write the failing tests:**
  - Three cards (reading, quiz, puzzle): Continue → quiz; picking the wrong option and pressing Check shows "Not quite"; the right one shows "Correct" and the explanation; Continue → puzzle; Check is disabled until the blank is filled.
  - The progress bar's `aria-valuenow` follows the card index.
  - `cards=[]` shows the empty notice.
  - A failed parse shows the error text and an enabled Continue.
- [ ] **Step 2: Run them to see them fail.** → FAIL.
- [ ] **Step 3: Implement `StepPlayer`** from `PuzzlePrototypePage.tsx`, using `useMemo` for the primary action as the prototype does. **Wire it into `WagtailLessonPage.jsx`:** keep the page's header and course navigation, pass `lessonCards(lesson.content)` and a `renderReading` that maps blocks through the existing `switch`. Delete the two Minimal editors and their exports.
- [ ] **Step 4: Run the full frontend checks.** `npm run type-check && npm run lint && npm test && npm run build` → all pass. Then restore `static/react` (`git checkout -- static/react && git clean -fq -- static/react`).
- [ ] **Step 5: Check it in the browser.** Use a lesson containing each block type (fill-blank, multiple-choice, tap-build, quiz, text): go through it on desktop and at 375px, in light and dark, and with the keyboard only. Confirm focus stays in a field while typing and lines don't grow. Record what was checked in the PR.
- [ ] **Step 6: Commit, review, open PR 2.** Run one `/code-review` pass, fix the real findings, then `git commit -m "Show lessons one card at a time"`.

---

## Milestone 3 — Exercise pages (PR 3)

### Task 8: `FillBlankPuzzle` replaces `FillInBlankExercise`

**Files:**
- Create: `frontend/src/components/code-editor/FillBlankPuzzle.tsx`
- Modify: `frontend/src/pages/WagtailExercisePage.jsx:142`, `frontend/src/pages/StepBasedExercisePage.jsx:265`, `frontend/src/pages/ExercisePage.jsx:182` (import swap only)
- Delete: `frontend/src/components/code-editor/FillInBlankExercise.jsx` and its export
- Test: `frontend/src/components/code-editor/FillBlankPuzzle.test.tsx`; existing `frontend/src/pages/WagtailExercisePage.test.tsx` must still pass

**Interfaces:**
- Consumes: `fromExercise`, `usePuzzle`, `PuzzleCard`, `ProgressiveHintPanel`, `executeCode` from `utils/api`.
- Produces: `FillBlankPuzzle({ exerciseData, onSubmit, onValidate, className })`, the same props and callback shapes as `FillInBlankExercise`:
  - `onValidate(results: Record<string, boolean>, answers: Record<string, string>)` on Check.
  - `onSubmit(code: string, executionResult, answers)` on Run.

Behaviour: Check grades with the shared grader, so the any-quoted-string rule goes. A wrong check counts toward the progressive hints, as now. Run is enabled only when every blank is correct; it runs the filled template through `executeCode` exactly as today and shows the output. `InteractiveCodeEditor.jsx` stays, because `AdvancedCodePlayground` and `ExercisePage` still use it outside fill-blank.

- [ ] **Step 1: Write the failing tests:** `'"Bob"'` against solution `'"Alice"'` is now incorrect; Check calls `onValidate({ "1": true }, { "1": "name" })`; Run is disabled until everything is correct; with `progressiveHints: [{ level: 1, triggerAttempts: 1, triggerTime: 9999, ... }]`, one wrong check reveals that hint (the threshold comes from the data; read `ProgressiveHintPanel.test.jsx` for the fixture shape).
- [ ] **Step 2: Run them to see them fail.** → FAIL.
- [ ] **Step 3: Implement and swap the imports.**
- [ ] **Step 4: Run the full frontend checks.** As in Task 7 → all pass.
- [ ] **Step 5: Check in the browser** on `/exercises/<a fill_blank slug>` and `/step-exercises/<slug>`: type, check, use a hint, run. The run needs Docker and the backend.
- [ ] **Step 6: Commit, review, open PR 3.** One `/code-review` pass (this touches the code-execution caller, so the pass is required), then `git commit -m "Use the puzzle module on exercise pages"`.

---

## Milestone 4 — Clean-up (PR 4)

### Task 9: Remove the prototype and update the docs

**Files:**
- Delete: `frontend/src/prototype/` and the `/puzzle-prototype` route and lazy import in `frontend/src/App.jsx`
- Modify: `.claude/rules/wagtail-pages.md`. "Exercises" names `FillBlankPuzzle` and the puzzle module instead of `BlankWidget`, documents `{{SLOT_N}}` and `tap_build_code`, and states the grading rule.
- Rebuild: `static/react` (`npm run build` in `frontend/`), committed on its own.

- [ ] **Step 1: Delete the prototype and route; run the full frontend checks.** → all pass.
- [ ] **Step 2: Update the rules file.**
- [ ] **Step 3: Rebuild `static/react` and commit it separately.** `git commit -m "Rebuild static/react with the puzzle module"`
- [ ] **Step 4: Open PR 4.**

---

## Open questions for the user (decide before Milestone 2)

1. **Lesson split.** This plan makes every `quiz` and puzzle block its own card, and groups the other blocks into reading cards that break at headings. Is that the split you want, or should authors place explicit card breaks?
2. **Old editors.** Milestones 2 and 3 delete `MinimalFillBlankEditor`, `MinimalMultipleChoiceBlanks` and `FillInBlankExercise`. Fine to delete, or keep them for a release?
