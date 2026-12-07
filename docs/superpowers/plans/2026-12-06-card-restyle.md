# Lesson Card Restyle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The lesson puzzle card looks and behaves like the approved Blue/Phone/PhoneArmed/PhoneUndo boards in all three themes. It gains simulated "It should print" output, wrong pieces return to the bank, Start over comes with Undo, and the app uses the Blog board's fonts.

**Architecture:** Restyle in place. `PuzzleStore` gains a few state fields and methods. The CodeMirror widgets in `blankFields.ts` gain chip marks, touch arming and a wrong-line decoration. `PuzzleCard`, `TokenBank`, `PuzzleStep`, `StepFooter` and `StepPlayer` get the board's layout. `puzzle.css` and `step-player.css` are rewritten onto `--t-*` tokens. The backend gains one optional block field.

**Tech Stack:** React 19, TypeScript 6, CodeMirror 6, Tailwind 4 (`@theme`), Vitest + Testing Library, Django 6.1 / Wagtail 8.1 StreamField.

**Spec:** `docs/superpowers/specs/2026-12-06-card-restyle-design.md` (approved 2026-12-06). The boards are in the canvas artifact `75ffd74d-9d62-47e7-b3b1-7bc1916071a1`, files `project/Blue.dc.html`, `project/Phone.dc.html`, `project/PhoneArmed.dc.html`, `project/PhoneUndo.dc.html` and `project/BlogList.dc.html` (fonts). Read them with the claude-artifacts `read_file` tool. Their CSS is the visual source of truth; the `/* cook rNN */` blocks override earlier rules, so read to the end.

## Global Constraints

- Colours: tokens only (`--t-*` in `frontend/src/styles/tokens.css`). `npm run lint` runs `scripts/check-colours.mjs` and must pass. No purple, orange, amber, burgundy or mauve. In the dark themes, rose is never a surface tint.
- Themes: frost (Light), midnight (Dark, the Blue board), graphite (Ultra Dark). Every new token is defined in all three blocks.
- Lessons never execute code. Check compares with the answer (`grade.ts`).
- Touch targets are at least 44px (hit areas may use `::after`). WCAG 2.1 AA in every theme. Focus is visible with `--t-focus`.
- Code lines never wrap on phones; they scroll sideways. Blank inputs are at least 16px on phones (iOS zoom).
- Blanks must not change the line height.
- Widget identity rules stand: `PuzzleStore` public API changes are additions only, and `reset()` keeps its behaviour.
- Fonts: Manrope 500/600 (headings), Instrument Sans 400/500/600 (body and UI), JetBrains Mono 400/500 (code), from Google Fonts with `display=swap`. Not the forum (`src/forum`), not the Django templates.
- Copy, exact: "It should print" (phone: "Expected"); "Not quite"; "· N of M right"; "`X` is back in your pieces." / "`X` and `Y` are back in your pieces." (three or more: "`X`, `Y` and `Z` are back…"); "Change the marked parts and check again."; "Started over"; "Every gap is empty and all pieces are back. Your hints stay used."; "Changed your mind? Undo puts your N pieces back." ("1 piece"; when typed text was also cleared: "…your N pieces and your typing back."; typing only: "…puts your typing back."); "Undo"; "Start over"; "Checking…"; "Pieces"; "tried"; "Tap `X` again to take it out".
- Backend: Docker must be running for `manage.py test`. Settings prefix: `DJANGO_SETTINGS_MODULE=learning_community.settings.development`. Clones use `SECRET_KEY="throwaway-test-$(openssl rand -hex 16)"`. mypy runs in CI: `.venv/bin/mypy apps/ --config-file=mypy.ini`.
- Frontend checks: `cd frontend && npm run type-check && npm run lint && npx vitest run --configLoader runner` (in this clone node_modules links to the main checkout; `--configLoader runner` avoids the sandbox's `.vite-temp` block).

## Review Focus

1. **Undo after a hint or a check.** Start over → Hint → Undo must not restore a state that hides the hint's effect inconsistently. Expected: any edit, hint fill or check ends the Undo window (Task 6 test `undo window closes on hint`).
2. **Duplicate piece texts.** Two tokens with the same text, one tried: only the token id that was in the wrong slot gets the tag (Task 3 test `tried follows token id not text`).
3. **Keys while typing.** 1–9 and H typed into a text blank must type, not place or hint (Task 5 test `digit keys type into a text blank`).
4. **Expected output with only whitespace, or HTML-like text.** Whitespace means absent. `<b>` shows literally, never as markup (Task 2 tests `blank expected output is absent`, Task 4 test `output strip shows text literally`).
5. **A wrong check where only typed blanks are wrong.** No pieces return. The line reads "Change the marked parts and check again." and the score still shows (Task 6 test `typed-only wrong check keeps text`).

---

### Task 1: Blog board fonts, app-wide

**Files:**
- Modify: `frontend/index.html:10-12`
- Modify: `frontend/src/styles/index.css` (the `@theme` block, plus a base rule for headings)
- Modify: `frontend/src/components/code-editor/tokenTheme.ts`, `frontend/src/components/puzzle/puzzle.css:22` (`--pz-mono`)
- Modify: `frontend/src/components/code-editor/InteractiveCodeEditor.jsx:118`, `frontend/src/components/code-editor/CodeBlockTest.jsx:108`
- Test: `frontend/src/styles/fonts.test.ts` (new), `frontend/src/components/code-editor/tokenTheme.test.ts`

**Interfaces:**
- Produces: Tailwind theme variables `--font-sans`, `--font-heading`, `--font-mono` (utilities `font-sans`, `font-heading`, `font-mono`). Later tasks use `var(--font-heading)` and `var(--font-mono)` in CSS.

- [ ] **Step 1: Write the failing tests**

`fonts.test.ts` reads `frontend/index.html` and `src/styles/index.css` with `node:fs`:
```ts
it('loads the Blog board fonts and not Inter', () => {
  expect(html).toContain('family=Manrope:wght@500;600')
  expect(html).toContain('family=Instrument+Sans:wght@400;500;600')
  expect(html).toContain('family=JetBrains+Mono:wght@400;500')
  expect(html).not.toMatch(/family=Inter|Cascadia/)
})
it('defines the three theme fonts', () => {
  expect(css).toMatch(/--font-sans:\s*'Instrument Sans'/)
  expect(css).toMatch(/--font-heading:\s*Manrope/)
  expect(css).toMatch(/--font-mono:\s*'JetBrains Mono'/)
})
```
In `tokenTheme.test.ts`, add: `it('uses the mono font', …)`: the editor theme spec's `.cm-scroller` / `&` `fontFamily` is `'var(--font-mono)'`.

- [ ] **Step 2: Run them to verify they fail**
Run: `npx vitest run --configLoader runner src/styles/fonts.test.ts src/components/code-editor/tokenTheme.test.ts`. Expected: FAIL on the missing families.

- [ ] **Step 3: Implement**
- Swap the link for the BlogList board's link, verbatim.
- In `@theme`, add `--font-sans: 'Instrument Sans', system-ui, sans-serif`, `--font-heading: Manrope, system-ui, sans-serif` and `--font-mono: 'JetBrains Mono', ui-monospace, monospace`.
- Add a base rule: `h1, h2, h3 { font-family: var(--font-heading) }`.
- Set `--pz-mono: var(--font-mono)` and the tokenTheme `fontFamily: 'var(--font-mono)'`.
- Replace the two stray families with `var(--font-mono)` and `var(--font-sans)`.

- [ ] **Step 4: Run the tests and the full frontend checks.** Expected: all pass.

- [ ] **Step 5: Commit** — `feat: use the Blog board fonts across the app`

---

### Task 2: Optional expected output on lesson puzzles

**Files:**
- Modify: `apps/blog/models.py` (`LessonPage` content: `fill_blank_code` ~1036, `multiple_choice_code` ~1091, `tap_build_code` ~1145)
- Create: `apps/blog/migrations/00NN_lesson_expected_output.py` (via `makemigrations blog`)
- Modify: `apps/api/content_serializers/streamfield.py:125-140` and the `tap_build_code` branch
- Modify: `frontend/src/components/puzzle/types.ts`, `frontend/src/components/puzzle/parse.ts`
- Modify: `.claude/skills/create-exercise/SKILL.md` (and `exercise_tool.py` if it validates keys)
- Test: `apps/api/tests/test_puzzle_blocks.py`, `frontend/src/components/puzzle/parse.test.ts`

**Interfaces:**
- Produces: `PuzzleSpec.expectedOutput?: string` (absent when missing or whitespace-only; otherwise the author's text with trailing newlines trimmed). The block value key is `expected_output`.

- [ ] **Step 1: Write the failing backend test** in `test_puzzle_blocks.py`. `test_expected_output_is_passed_through`: for each of `fill_blank_code`, `multiple_choice_code` and `tap_build_code`, a value with `"expected_output": "3\n"` serializes with `entry["value"]["expected_output"] == "3\n"`, and a block without it gives `""`.
- [ ] **Step 2: Run it.** `…manage.py test apps.api.tests.test_puzzle_blocks`. Expected: FAIL (KeyError or missing key).
- [ ] **Step 3: Implement.**
  - Add `("expected_output", blocks.TextBlock(required=False, help_text="What the finished code prints. If filled in, learners see it under the code as 'It should print'. Nothing is run."))` to the three blocks.
  - Pass it through in both serializer branches as `val.get("expected_output") or ""`.
  - Run `makemigrations blog`.
- [ ] **Step 4: Run** the module and `manage.py makemigrations --check --dry-run`. Expected: PASS, "No changes detected".
- [ ] **Step 5: Write the failing parser tests** in `parse.test.ts`:
  - `reads expected output`: `fromTapBuildBlock({…, expected_output: '3\n'})` → `spec.expectedOutput === '3'`. The same for `fromFillBlankBlock` and `fromMultipleChoiceBlock`.
  - `blank expected output is absent`: `'  \n'` and a missing key → `spec.expectedOutput === undefined`.
  - `fromExercise` never sets it.
- [ ] **Step 6: Run them** (FAIL), **implement** in `types.ts` (optional field) and in `parse.ts`. Thread an `expectedOutput` argument through `buildSpec`. **Run** (PASS).
- [ ] **Step 7: Skill.** Document `expected_output` in `create-exercise/SKILL.md`'s field lists for the three lesson blocks ("optional; what the finished code prints; shown, never run"). If `exercise_tool.py` rejects unknown keys, allow it, and add or extend its test if one exists.
- [ ] **Step 8: Run** the backend tests for `apps.api` and `apps.blog`, mypy and the frontend checks. **Commit** — `feat: optional expected output on lesson puzzles`

---

### Task 3: Store additions (tried pieces, returning wrong pieces, arming, snapshots)

**Files:**
- Modify: `frontend/src/components/puzzle/puzzleStore.ts`
- Test: `frontend/src/components/puzzle/puzzleStore.test.ts`

**Interfaces:**
- Produces, on `PuzzleState`:
  - `tried: readonly number[]`: token ids that came back from a wrong slot.
  - `armed: { slot: string; index: number } | null`.
- Produces, on `PuzzleStore`:
  - `returnIncorrect(): number[]`: empties every slot whose mark is `incorrect` and returns those token ids in slot order. It adds them to `tried` and removes them from `history`. It **keeps `marks`**, so the status stays `incorrect` until the next edit. Typed blanks are untouched.
  - `arm(slot: string, index: number): void` and `disarm(): void`.
  - `snapshot(): PuzzleState` (the current state object) and `restore(state: PuzzleState): void` (sets it and notifies; ignored when locked).
- Rules:
  - Any other `set()` (place, removeAt, setText, fillSlot, reset, setMarks) clears `armed`.
  - `reset()` clears `tried`.
  - `setMarks` with every mark `correct` clears `tried`.

- [ ] **Step 1: Write the failing tests:**
  - `returnIncorrect empties only wrong slots`: two slots, one wrong, one right → the wrong slot is empty, its ids are returned, the right slot is kept, and `marks` is unchanged.
  - `returnIncorrect returns every token of a multi-token wrong slot`.
  - `tried follows token id not text`: tokens `[{0,'x'},{1,'x'}]`. Place 0 into the wrong slot and check; returned `[0]`, so `tried` is `[0]` and not `[1]`.
  - `typed blanks keep their text`.
  - `reset clears tried`; `all-correct marks clear tried`.
  - `arm then place disarms`; `arm survives nothing else`.
  - `restore brings back slots, text, marks and tried`.
  - `restore is ignored when locked`.
- [ ] **Step 2: Run** `npx vitest run --configLoader runner src/components/puzzle/puzzleStore.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** per the Interfaces. `empty()` gets `tried: []` and `armed: null`.
- [ ] **Step 4: Run** the store tests and the whole puzzle folder. Expected: PASS.
- [ ] **Step 5: Commit** — `feat(puzzle): store support for returning wrong pieces, arming and undo`

---

### Task 4: The code instrument (file bar, chips, wrong lines, output strip)

**Files:**
- Modify: `frontend/src/components/puzzle/PuzzleCard.tsx`, `frontend/src/components/puzzle/blankFields.ts`, `frontend/src/components/puzzle/PuzzleCode.tsx`
- Create: `frontend/src/components/puzzle/wrongLines.ts`
- Create: `frontend/src/components/puzzle/OutputStrip.tsx`
- Test: `frontend/src/components/puzzle/PuzzleCard.test.tsx`, `frontend/src/components/puzzle/PuzzleCode.test.tsx`

**Interfaces:**
- Consumes: Task 3 (`armed`, `arm`, `disarm`, `snapshot`), Task 2 (`spec.expectedOutput`).
- Produces:
  - `PuzzleCard` props gain `onStartOver?: (before: PuzzleState) => void`. It is called after `store.reset()` with the pre-reset snapshot.
  - `PuzzleCard` props gain `shortcuts?: boolean` (default `false`), used by Task 5.
  - `wrongLines(store: PuzzleStore): Extension`: a CodeMirror extension giving the `pz-line-wrong` class to every line that holds a blank marked `incorrect`, and `pz-gutter-wrong` to its gutter line number. It subscribes to the store and dispatches a `StateEffect` to recompute, without rebuilding the widgets.

- [ ] **Step 1: Write the failing tests:**
  - `Start over sits in the file bar`: `getByRole('button', {name: 'Start over'})` is inside the element holding the file name. The old "Remove last piece" and "Reset" buttons are gone (update the old test `Remove takes back the latest token and Reset clears all` to use Backspace and Start over).
  - `Start over is disabled when empty and after correct`.
  - `Start over reports the state before`: `onStartOver` receives a snapshot whose `slots` hold the placed ids.
  - `output strip shows expected output`: a spec with `expectedOutput: '3'` → the text "It should print" and a `pre` with `3`. Without it, there's no strip.
  - `output strip shows text literally`: `expectedOutput: '<b>x</b>'` → the `pre` text is `<b>x</b>` and contains no `b` element.
  - `wrong lines are marked`: after a check with line 2 wrong, `.cm-line.pz-line-wrong` count is 1 and it contains the slot.
  - `correct chip shows a check mark`: after a correct check, the chip has a `.pz-okm` child.
  - `touch tap arms then removes`: stub `matchMedia('(pointer: coarse)')` to match. The first click on chip `i` sets `aria-pressed="true"` and the label "Line N gap: i. Tap again to take it out", and the chip stays. The second click removes it.
  - `mouse click removes at once` (no coarse pointer).
- [ ] **Step 2: Run** the two test files. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `PuzzleCard`: the `pz-panel-bar` holds the file name plus a Start over button (↺ `RotateCcw`, text "Start over"). Remove `pz-panel-tools`. Render `<OutputStrip text={spec.expectedOutput} />` inside `pz-panel`, after the code.
  - `OutputStrip`: header `<span class="pz-out-h"><span class="pz-out-long">It should print</span><span class="pz-out-short" aria-hidden>Expected</span></span>` plus a `<pre>` holding the text as a React child.
  - `blankFields`: chips get a `.pz-okm` ✓ svg when correct and a `.pz-rmm` ✕ svg otherwise (both `aria-hidden`).
    - On a coarse pointer (`matchMedia` at click time), the first click calls `store.arm(slot, index)` and the second click on an armed chip calls `removeAt`.
    - An armed chip gets the class `pz-armed` and `aria-pressed="true"`.
  - `PuzzleCode`: add `wrongLines(store)` to the extensions.
- [ ] **Step 4: Run** the puzzle tests, and the step-player and FillBlankPuzzle tests. Expected: PASS.
- [ ] **Step 5: Commit** — `feat(puzzle): code instrument with Start over, chip marks, wrong lines and expected output`

---

### Task 5: The pieces bank (tried tags, number keys, legend, touch hint)

**Files:**
- Modify: `frontend/src/components/puzzle/TokenBank.tsx`, `frontend/src/components/puzzle/PuzzleCard.tsx`
- Test: `frontend/src/components/puzzle/TokenBank.test.tsx` (new)

**Interfaces:**
- Consumes: Task 3 (`tried`, `armed`), Task 4 (`shortcuts` prop, passed down).
- Produces: `TokenBank` props `{ store, locked, shortcuts?: boolean }`.

- [ ] **Step 1: Write the failing tests:**
  - `labels the bank Pieces`: there is a visible "Pieces" label, and the group is `aria-labelledby` it.
  - `tried pieces carry a tag`: with `tried=[id]`, that piece shows "tried" and its label is "Place X (already tried)".
  - `number keys place the Nth available piece`: with shortcuts on, press `2` on `window`; the second *available* piece (placed ones skipped) is placed into the next empty slot. Pieces carry `aria-keyshortcuts`.
  - `digit keys type into a text blank`: focus is in a `.pz-field`; pressing `1` places nothing.
  - `no keys without shortcuts`.
  - `Esc in a text blank focuses the first available piece`.
  - `legend changes while typing`: "Press 1 to N to fill the next gap, Backspace to take the last piece back, H for a hint." becomes "Typing · Esc to go back to pieces" when a field has focus.
  - `touch hint names the armed piece`: with `armed` set, a status reads "Tap `i` again to take it out".
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Copy the window listener from `HintButton.tsx:35-47`: ignore `isTyping`, repeats and modifiers, and call `preventDefault` when acting. Badges are `<span class="pz-key" aria-hidden>`.
  - Esc is handled on the card's `onKeyDown` when the target is a `.pz-field`.
  - The legend is `<p class="pz-keys">`; switch it with focus events on the card.
  - Badges and legend are hidden by CSS for `(hover: none), (pointer: coarse)` (Task 8).
- [ ] **Step 4: Run** the puzzle tests. Expected: PASS.
- [ ] **Step 5: Commit** — `feat(puzzle): pieces bank with tried tags and number keys`

---

### Task 6: Lesson check flow, verdict and Undo (PuzzleStep + StepFooter band)

**Files:**
- Modify: `frontend/src/components/step-player/PuzzleStep.tsx`, `frontend/src/components/step-player/StepFooter.tsx`
- Test: `frontend/src/components/step-player/StepPlayer.test.tsx` (or a new `PuzzleStep.test.tsx`)

**Interfaces:**
- Consumes: Task 3 (`returnIncorrect`, `snapshot`, `restore`), Task 4 (`onStartOver`, `shortcuts`).
- Produces: `StepFooter` props gain `score?: string` (e.g. "2 of 3 right"), `undo?: { label: string; run: () => void }` and `checking?: boolean`. `export const CHECK_DELAY_MS = 600` and `export const UNDO_MS = 6000`.

- [ ] **Step 1: Write the failing tests** (fake timers):
  - `Check shows Checking then the verdict`: click Check → the button text is "Checking…"; advance 600ms → "Not quite · 2 of 3 right".
  - `reduced motion checks at once`: stub `matchMedia('(prefers-reduced-motion: reduce)')` → the verdict shows with no timer advance.
  - `wrong pieces go back and are named`: the wrong slot held `count` → the bank shows `count` available with "tried", and the verdict line reads "`count` is back in your pieces."
  - `typed-only wrong check keeps text`: only a text blank is wrong → its text stays, the line reads "Change the marked parts and check again.", and the score shows.
  - `Start over then Undo restores`: place two pieces, click Start over → "Started over", "Every gap is empty and all pieces are back. Your hints stay used.", "Changed your mind? Undo puts your 2 pieces back." Click Undo → both pieces placed again.
  - `Undo disappears after 6 seconds`.
  - `undo window closes on edit`: placing a piece removes Undo.
  - `undo window closes on hint`: the same for Hint.
  - `hint message still replaces the verdict` (keep the existing `hintsAtCheck` behaviour; the existing tests stay green).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Check:** `PuzzleStep` keeps `checking` state. On Check, set `checking`. After `CHECK_DELAY_MS` (0 under reduced motion), run `check()`. If wrong, call `store.returnIncorrect()` and keep the returned texts for the line. Compute `score` from `store.getSnapshot().marks`.
  - **Undo:** `onStartOver(before)` stores `before` and a "started over" verdict, and starts a `UNDO_MS` timer. Any store change other than the reset itself clears the window: compare the snapshot reference after the reset render. Undo calls `store.restore(before)`.
  - **Fresh gaps:** after Start over, the card root carries `pz-fresh` until the next placement, typing or check (Task 8 styles empty gaps more quietly under it). Test `fresh outline after Start over` in Step 1.
  - **Band:** `StepFooter` renders the band markup from the Blue board:
    - the verdict, a live region holding the `vhead`, `score`, `explain` and `next` paragraphs;
    - the actions: the aside (Hint), then the primary button, which carries the `is-running` class and a `chk-label` while `checking`;
    - the Undo button, which carries a `pz-undo-timer` span.
- [ ] **Step 4: Run** the step-player tests and the whole frontend. Expected: PASS.
- [ ] **Step 5: Commit** — `feat(lessons): check flow with returned pieces, score and Start over Undo`

---

### Task 7: Lesson header (crumbs, trace, count)

**Files:**
- Modify: `frontend/src/components/step-player/StepPlayer.tsx`, `frontend/src/pages/WagtailLessonPage.jsx:470-477`
- Test: `frontend/src/components/step-player/StepPlayer.test.tsx`, `frontend/src/pages/WagtailLessonPage.test.tsx`

**Interfaces:**
- Produces: `StepPlayer` props gain `courseTitle?: string` and `lessonTitle?: string`.

- [ ] **Step 1: Write the failing tests:**
  - `header shows crumbs and count`: the course and lesson titles, and "Card 2 of 5" (the short form "2/5" is `aria-hidden`).
  - `close button says progress is saved`: its accessible name is "Leave the lesson. Your progress is saved".
  - `trace marks done, current and future`: 1, 1 and 3 dots with the classes `sp-dot-done`, `sp-dot-now` and `sp-dot`. The progressbar ARIA is unchanged.
  - `no crumbs without titles`.
  - Page test: `WagtailLessonPage` passes `lesson.course.title` and `lesson.title`.
- [ ] **Step 2: Run** (FAIL). **Step 3: Implement** the Blue board's header markup with `sp-*` classes. **Step 4: Run** (PASS).
- [ ] **Step 5: Commit** — `feat(lessons): lesson header with crumbs and progress trace`

---

### Task 8: The look — tokens and CSS for desktop and phone

**Files:**
- Modify: `frontend/src/styles/tokens.css` (all three theme blocks)
- Rewrite: `frontend/src/components/puzzle/puzzle.css`, `frontend/src/components/step-player/step-player.css`
- Test: `frontend/src/styles/cardTokens.test.ts` (new; reads `tokens.css` with `node:fs`, like `fonts.test.ts`)

**Interfaces:**
- Consumes: every class name introduced in Tasks 4–7. The classes used by the boards map to `pz-*` / `sp-*`. Keep that mapping recorded in a comment at the top of each CSS file.
- Produces: new tokens, if missing, in all three themes: `--t-band-tint`, `--t-shelf-shadow`, `--t-line-wrong` (wash for wrong lines) and `--t-rim`. The values come from the boards: Blue → midnight, `t-light` → frost, `t-dark` → graphite. A board colour that maps to an existing role uses that role.

- [ ] **Step 1: Write the failing test** `card tokens exist in every theme`: each of the new names appears in the frost, graphite and midnight blocks of `tokens.css`.
- [ ] **Step 2: Run** (FAIL). **Step 3: Add the tokens**, then **rewrite the two CSS files** from the boards:
  - Desktop sizes from Blue (with the cook r01–r13 overrides).
  - Phone rules under `@container lesson (max-width: 600px)` from Phone/PhoneArmed/PhoneUndo. The card root gets `container: lesson / inline-size`.
  - The Check press, sweep and reduced-motion rules from cook r13.
  - The band's sticky position, `shelf-in` animation and safe-area padding.
  - The 44px hit areas via `::after`.
  - Code font 15px/32px desktop, 13px/28px phone; blank inputs at 16px on phones.
  - The board's raw colours become `var(--t-…)`.
- [ ] **Step 4: Run** `npm run lint` (the colour guard), `type-check` and the full vitest. Expected: PASS.
- [ ] **Step 5: Commit** — `style: lesson card look from the approved boards`

---

### Task 9: Exercise pages share the instrument

**Files:**
- Modify: `frontend/src/components/code-editor/FillBlankPuzzle.tsx:245-281`
- Test: `frontend/src/components/code-editor/FillBlankPuzzle.test.tsx`

**Interfaces:**
- Consumes: Task 4 (`onStartOver`).

- [ ] **Step 1: Update the test** `Reset does not give hints back` to press "Start over". Add `Start over restarts the timer and clears output`.
- [ ] **Step 2: Run** (FAIL). **Step 3: Implement.** Remove the footer's own Reset button. Pass `onStartOver={() => { setOutput(null); onRestart() }}` to `PuzzleCard`. Keep Check / Run Code / Hint and their behaviour. No `shortcuts` prop, and no band.
- [ ] **Step 4: Run** the full frontend checks. **Step 5: Commit** — `refactor(exercises): use the card's Start over`

---

### Task 10: Visual check against the boards

**Files:**
- Create: screenshots under `/Volumes/U34Bolt/learning_studio/card-restyle/` (check the drive is mounted first: `[ "$(df -P /Volumes/U34Bolt 2>/dev/null | awk 'NR==2{print $6}')" = /Volumes/U34Bolt ]`)

- [ ] **Step 1:** Run the dev servers (backend on 8000 with Docker running, `npm run dev` in `frontend`). Open a lesson with a tap-build puzzle that has an expected output; create one in the Wagtail admin if needed. Use the built-in browser.
- [ ] **Step 2:** Capture at 1280×820 and 390×844, in each theme (frost, midnight, graphite), these states:
  - fresh;
  - one piece armed (phone);
  - wrong check;
  - Start over with Undo showing;
  - correct.
- [ ] **Step 3:** Build side-by-side sheets: the board on the left (midnight vs Blue; phone vs Phone/PhoneArmed/PhoneUndo), the app on the right. Fix any visible drift in layout, spacing or colour role (back to Task 8's files), and commit fixes as `style: match the boards`.
- [ ] **Step 4:** Send the sheets to the owner with SendUserFile and wait for their approval before opening the PR.
