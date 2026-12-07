# Lesson card restyle — design

Date: 2026-12-06. Project 3 of 3 (hints → theme system → card restyle). Status: awaiting the owner's approval.

## Intent

Bring the approved design for the lesson puzzle card into the React app. The design is in the Claude Design canvas (artifact `75ffd74d-9d62-47e7-b3b1-7bc1916071a1`): the boards `Blue`, `Phone`, `PhoneArmed` and `PhoneUndo` (cook rounds 1–14, approved by the owner). Its parts are:

- a lit code instrument;
- pieces shown as chips;
- a lit shelf band at the bottom;
- Start over and Undo;
- a phone layout that scrolls well.

A learner should see that design, in all three themes, on the cards they already use.

## Goals

- The lesson puzzle card (`StepPlayer` → `PuzzleStep` → `PuzzleCard` + `StepFooter`) looks like the Blue board on desktop and like the Phone boards at 600px wide or less.
- Every colour comes from the role tokens (`--t-*`, `frontend/src/styles/tokens.css`). The card works in Light (frost), Dark (midnight, the Blue board) and Ultra Dark (graphite). There are no raw colours, and `check-colours.mjs` stays green.
- A new optional **expected output** on lesson puzzles, shown as "It should print".
- The light behaviour additions the boards show:
  - pieces marked "tried";
  - number keys to place pieces;
  - H for a hint;
  - "N of M right" in the verdict;
  - the wrong line tinted.

## Non-goals

- **Running code.** Check stays a comparison with the answer (`grade.ts`). Lessons never execute code. The owner's words: puzzles "run predefined code which is not really running code at all… we can just simulate it." Real execution may come later, for puzzles with several right answers. Not now.
- **"Last check printed" for a wrong answer.** The board's `NameError…` line is left out. Producing it would need a printed result written for every distractor, or Python running in the browser. The owner chose expected output only (option 1).
- **The tip light in the code block's corner** (rounds 13–14). It needs a "quick rule" text field and per-learner storage of whether it was seen. It is a follow-up project.
- **The per-gap explanation sentence** on the board ("`count` needs a list in front of it…"). Nothing produces it; the generated hints stay behind the Hint button.
- **No change to the data contract** of existing fields, grading, hint generation or `PuzzleHintUse` recording.

## Anti-goals

The work fails, even if it technically runs, if:

- it reintroduces focus loss or answer loss in the blanks. The store and widget identity rules from the blank-editor rebuild stand;
- it shows invented output that isn't what the code would print;
- any banned colour appears: purple, orange, amber, burgundy or mauve. In the dark themes, rose is never a surface tint; a tint for a wrong line uses the warn and danger tokens as they are;
- touch targets fall under 44px, or text and controls fail WCAG AA in any theme;
- code lines wrap on a phone. The blank-editor decision is to keep lines intact and scroll sideways.

## Approaches

1. **Restyle in place (chosen).** Keep `PuzzleStore`, the CodeMirror widgets, `usePuzzle`, the parsers and the step player's flow. Change the markup and the CSS (`puzzle.css`, `step-player.css`), and add the few behaviours listed above.
   - It keeps the hard-won blank behaviour and the existing tests.
   - The cost: some board details must be adapted to CodeMirror's DOM rather than copied from the board's static HTML.
2. **Rebuild the card from the board's HTML.** It would be pixel-close faster. But it throws away the store and widget work, which the owner called the hardest part, and it risks the focus bugs coming back. Rejected.
3. **A new parallel card behind a flag.** Doubles the surface and the tests for no user benefit. Rejected.

## The design

### Layout (desktop, from the Blue board)

1. **Header.**
   - The close button: 44px round; its label says progress is saved.
   - Crumbs: course name (muted) over lesson title.
   - The progress **trace**: dots joined by lines. Done dots are filled accent, the current dot is a ring, future dots are hollow.
   - "Card N of M", shortened to "N/M" on phones.
   - The crumbs need the course and lesson titles. `WagtailLessonPage` has them and passes them to `StepPlayer` as new optional props. If they are absent, the crumbs are omitted.
2. **Card title** (h1 on the board; the step player's existing heading level is kept, see Builder notes) and the prompt text.
3. **Code instrument**: a rounded panel on `--t-code`, with a 1px inner rim highlight and an edge.
   - **File bar**: the file name (existing `FILE_NAME` map) on the left, **Start over** (a ↺ icon and a text button) on the right.
   - **Code body**: line numbers, a monospace font at 15px desktop and 13px phone (blank inputs stay at 16px on phones; see Phone).
   - **Filled slots** are chips: a piece placed in a slot shows its text with a ✕ "take it out" mark. After a correct check, it also shows a ✓.
   - **Empty slots** are outlined gaps.
   - **Typed blanks** are outlined inputs; a ✓ follows a correct one.
   - After a wrong check, **each line holding a wrong blank is tinted** (a wash from the warn/danger tokens), and its line number takes the warn colour.
   - **Output strip**, under the code and inside the panel, shown only when the puzzle has an expected output: "It should print" with the text in monospace. On phones it is labelled "Expected".
4. **Pieces**: a "Pieces" label over the bank of chips (44px high, 12px radius, chip background, chip-edge inset, rim highlight).
   - A placed piece stays where it is, as a dashed placeholder (aria-disabled, as today).
   - After a wrong check, a piece that was in a wrong slot goes back to the bank. It keeps a small "tried" tag until the next placement in that slot, or Start over.
   - On devices with a keyboard, each available piece shows a key badge, 1–9 in bank order. Badges are hidden for pointer:coarse or hover:none.
   - A one-line key legend sits under the bank: "Press 1 to N to fill the next gap, Backspace to take the last piece back, H for a hint." While a typed blank has focus, it reads "Typing · Esc to go back to pieces".
5. **Shelf band** (replaces the look of `StepFooter`; its behaviour stays):
   - It is sticky at the bottom of the viewport. It has a top rim highlight, an upward shadow and the band tint, and slides in on mount (opacity only under `prefers-reduced-motion`).
   - **Verdict**, a live region: "Not quite · 2 of 3 right" in the warn colour, with the wavy icon from the board. Under it, a line naming what to change. Or "Correct" plus the author's explanation, as today. A hint message replaces the verdict body exactly as the current logic does (`hintsAtCheck`).
   - **Actions:** **Hint · N left** (a pill), then **Check**.
   - **Check:** a deep-blue pill with a light rim and an "Enter" key badge. It presses down on press, and shows "Checking…" with one light sweep for about 0.6s (static under reduced motion), then the verdict.
   - After a correct check, the primary button becomes **Continue**, in the same style.
   - The colours come from `--t-go` / `--t-on-go` / `--t-go-hover`, plus new go-press and go-rim tokens if the token set lacks them. Add them to all three themes in `tokens.css`.

### Taking pieces back, Start over and Undo (from the Blue, PhoneArmed and PhoneUndo boards)

- **Take back one piece.** The separate "Remove" and "Reset" tool buttons under the code go away.
  - **Mouse or keyboard:** activating a filled slot's chip takes that piece out, as today (`removeAt`). Its ✕ mark shows on hover and focus.
  - **Touch** (`pointer: coarse`): the **first tap arms** the chip.
    - The chip gets a focus ring and `aria-pressed="true"`, and its label becomes "Line N gap: X. Tap again to take it out".
    - A status line beside the "Pieces" label says "Tap `X` again to take it out".
    - The **second tap** takes it out.
    - Tapping anywhere else, or placing a piece, disarms it.
  - **Backspace** outside a text field still takes back the last piece (`removeLast`).
  - Every chip and gap keeps a hit area of at least 44px (the boards use `::after` insets).
- **Start over**: in the file bar.
  - It empties every gap and typed blank, returns all pieces and clears the "tried" tags. Hints are not given back (puzzle-hints spec).
  - It is disabled when nothing is placed or typed, and after a correct answer.
  - After Start over, the band shows **"Started over"**, then "Every gap is empty and all pieces are back. Your hints stay used.", then "Changed your mind? Undo puts your N pieces [and the index] back." (the counts come from what was cleared).
  - Empty gaps take the quieter "fresh" outline until a check.
- **Undo**: a button in the band, shown for **6 seconds** after Start over, with a 2px accent line under it that drains over those 6 seconds (static at 60% under reduced motion).
  - Activating it restores the exact state from before Start over: placed pieces, typed text, marks and tried tags.
  - Any new placement or typing ends the Undo window.
  - Store addition: `snapshot(): PuzzleState` and `restore(state: PuzzleState): void` (or an equivalent pair); `reset()` itself is unchanged.

### Phone (600px wide or less; a container query on the card)

- The header goes to one row: the crumbs are reduced to the lesson title, ellipsised, and the count shows "N/M".
- Tighter padding. The title is 22/28.
- The code body is 13px/28px. Lines **scroll sideways, never wrap**. Blank inputs stay at 16px so iOS doesn't zoom.
- Pieces sit in a 3-column grid. Key badges and the key legend are hidden.
- The band has rounded top corners (20px) and its padding respects `env(safe-area-inset-bottom)`. Its actions run full width, with Check stretching.
- The output strip is a compact two-column row.
- **PhoneArmed**: a slot is "armed" (focus ring on the chip) when the learner taps a filled slot, before the ✕ removes it. Follow the board.

### Exercise pages

`FillBlankPuzzle` (exercise pages) shares `PuzzleCard`, so it gets the new code instrument, chips, Start over and keys with no extra work. Its own action row (Check / Run Code / Hint, the live region, the real-execution output for exercises) keeps its behaviour. Only its styling moves to the same token-based button styles. Exercise pages do not get the shelf band or the expected-output field.

### Expected output (new optional field)

- **Backend:** add an optional `expected_output` (`blocks.TextBlock(required=False)`) to the lesson's `fill_blank_code`, `multiple_choice_code` and `tap_build_code` blocks in `apps/blog/models.py`. Help text: "What the finished code prints. If filled in, learners see it under the code as 'It should print'. Nothing is run." This needs a migration for `LessonPage` (`makemigrations blog`).
- **API:** the lesson view in `apps/api/views/wagtail.py` already passes block values through. Confirm the new key reaches React.
- **Frontend:** the parsers add `expectedOutput?: string` to `PuzzleSpec` (empty or whitespace-only means absent). `PuzzleCard` renders the strip when it is present.
- **Skill:** `create-exercise` should learn the new field so new lesson puzzles get it.

### Keys (lesson card)

| Key | Where | Does |
|---|---|---|
| 1–9 | card focused, not typing | places the Nth *available* piece (bank order, skipping placed ones) into the next empty slot |
| Backspace | card, not typing | takes back the last piece (exists) |
| H | card, not typing | asks for a hint, the same as the Hint button |
| Esc | in a typed blank | leaves the field and focuses the bank's first available piece |
| Enter | in a typed blank | Check / Continue (exists) |
| Mod+Enter | anywhere | primary action (exists) |

No key fires while focus is in a text field, except Enter and Esc as listed. Pieces carry `aria-keyshortcuts`.

## Constraints

- Tokens only. New roles go in `tokens.css` for all three themes, with the `@theme inline` mapping where a utility is needed.
- WCAG 2.1 AA in all three themes. Touch targets are at least 44px; the board extends small targets with `::after` hit areas. Every state change has a live-region announcement. Focus is visible (`--t-focus`).
- Fonts: Manrope, Instrument Sans and JetBrains Mono, app-wide (see Builder notes).
- No change to grading, hint generation or recording, the slot/blank data formats, or `PuzzleStore`'s public API beyond additions.
- The tests in `frontend/src/components/puzzle/*.test.*` and `step-player/*.test.*` keep passing. New behaviour gets tests first.

## Left to the builder

- How the CodeMirror widget DOM maps onto the board's slot and chip styles.
- The exact class names, and whether `StepFooter` is restyled in place or split.
- The visual check method: screenshots of the real card per theme and width, compared to the boards.

## Builder notes and calls (filled in after the builder check)

Answered from the boards or the code, and settled as calls:

- **Counting "N of M right":** M is the number of blanks (typed blanks plus slots), the same unit `grade()` marks. A line is tinted when it holds at least one wrong blank.
- **The line under "Not quite":**
  - It names the pieces sent back, e.g. "`count` is back in your pieces." For two or more: "`count` and `add` are back in your pieces."
  - When only typed blanks were wrong, it reads "Change the marked parts and check again." (today's text).
  - The board's per-gap explanation sentence is not built (non-goal).
- **Wrong pieces go back to the bank.** This is a store addition, `returnIncorrect(): number[]`, called by the card right after a wrong check.
  - It empties every slot marked incorrect, returns those token ids, and leaves correct slots and typed blanks as they are.
  - A wrong slot with several tokens returns all of them.
  - The "tried" tag follows the **token id**, not the text. The card keeps a `Set<number>` of tried ids and clears it on Start over and on a correct check.
  - Today pieces stay placed after a wrong check. This change is from the approved board ("`count` is back in your pieces").
- **Tokens:** `--t-go`, `--t-go-press`, `--t-go-hover`, `--t-on-go` and `--t-go-rim` already exist in all three themes, and the Dark (midnight) rim matches the Blue board (`rgba(190,224,255,.78)`). The deep-blue Check is the same in every theme on purpose (round 13). New roles are added only for what is missing; the band tint and the shelf shadow are the likely ones.
- **Crumbs:** `lesson_detail` already returns `course: {id, slug, title}` (`apps/api/views/wagtail.py:997`) and the lesson title. No backend change.
- **Expected output:** multi-line is allowed. Shown in a `<pre>`, it scrolls sideways like the code and never wraps (the blank-editor phone rule). On phones it is clamped to 4 lines, and the strip scrolls vertically beyond that.
- **H key:** `HintButton` already listens for H on `window`, ignoring typing, repeats and modifiers. Keep that listener; don't add a second. The new 1–9 keys and the "tried" logic follow the same pattern: a `window` listener while the card is mounted, ignoring typing and modified keys, with `preventDefault`.
- **Fonts — the owner's decision (2026-12-06): "I want the fonts I see on the canvas, the page is named Blog."**
  - The Blog boards (and the card boards) use **Manrope** 500/600 for headings, **Instrument Sans** 400/500/600 for body and UI text, and **JetBrains Mono** 400/500 for code. This applies to the **whole React app**, not only the card.
  - Today `frontend/index.html` loads Inter and Cascadia Code, but no style uses them, so the app renders in system fonts.
  - The change:
    - Replace that Google Fonts link with the Blog board's link (same families and weights, `display=swap`).
    - Define the families once as Tailwind theme fonts in the stylesheet: `--font-sans` for Instrument Sans, a heading font for Manrope applied to `h1`–`h3` and the card and verdict titles, and `--font-mono` for JetBrains Mono. Each keeps a system fallback.
    - Point `--pz-mono` and the CodeMirror themes (`tokenTheme.ts`) at the mono font.
    - Remove the stray hard-coded families in `InteractiveCodeEditor.jsx` and `CodeBlockTest.jsx`.
  - The CSP already allows `fonts.gstatic.com` (`content_security_policy.py`), so no settings change.
  - **My calls:** the forum keeps its own fonts (it is scoped to `.forum-root` and copied from upstream), and the Django templates are untouched (they are being redesigned separately).
  - Check code-line height with the new mono, so blanks still don't change the line height.
