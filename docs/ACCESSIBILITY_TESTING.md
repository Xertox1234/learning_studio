# Accessibility Testing Guide

> Note: the screen-reader announcements below describe what the current code sets up (accessible names, roles, live regions). They have not been runtime-verified in this pass — re-check them by hand against the current build before treating them as confirmed.

The exercise-specific checks target the current puzzle UI:

- `frontend/src/components/code-editor/FillBlankPuzzle.tsx` renders the exercise (Check button, result messages).
- `frontend/src/components/puzzle/` holds the card: `PuzzleCard.tsx` (card-level keys), `TokenBank.tsx` (the pieces and their number shortcuts), and `blankFields.ts` (`TextFieldWidget` for typed blanks, `SlotWidget` for slot blanks, built into the CodeMirror line).

There are two blank kinds. Typed blanks are text inputs inside the code line. Slot blanks are filled by placing pieces from the token bank. A puzzle can mix both.

## Quick Testing Checklist

Use this checklist to verify keyboard navigation works in fill-in-blank exercises.

---

## Manual Keyboard Testing (5 minutes)

### Setup
1. Start the development server:
   ```bash
   cd frontend && npm run dev
   ```
2. Open http://localhost:3000 in your browser
3. Navigate to any fill-in-blank exercise
4. **Disconnect your mouse** or move it away from the screen

### Test Cases

#### ✅ Tab Navigation
- [ ] Press `Tab` → Focus moves to the first blank (or token-bank piece)
- [ ] Press `Tab` again → Focus moves to the next control in reading order
- [ ] Continue pressing `Tab` → Focus moves through blanks, pieces, and buttons in order
- [ ] After the exercise controls, reach the "Check" button
- [ ] Press `Shift + Tab` → Focus moves backward

**Expected:** Tab order follows the visual order. There is no Arrow-key navigation between blanks: inside a typed blank, Arrow keys move the text caret only. Use `Tab` / `Shift + Tab` to move between blanks.

#### ✅ Enter Key (typed blanks)
- [ ] Leave at least one blank empty, focus a blank, press `Enter` → Nothing happens (Check is not ready)
- [ ] Fill every blank, focus any blank, press `Enter` → The answers are checked, same as pressing "Check"

**Expected:** Enter runs Check only when all blanks are filled, and it never runs the code. Running the finished code is a separate action shown after a correct check (`FillBlankPuzzle.tsx`, `runCheck`).

#### ✅ Escape Key (slot puzzles with typed gaps)
- [ ] On a puzzle that has both slots and typed gaps, focus a typed gap
- [ ] Press `Escape` → Focus moves to the first unused piece in the token bank
- [ ] Verify the typed text is unchanged

**Expected:** Escape returns focus to the token bank (`PuzzleCard.tsx`). It does not clear the blank.

#### ✅ Slot-Puzzle Shortcuts
- [ ] With focus outside a text field, press `1`–`9` → The numbered available piece is placed in the next gap
- [ ] Press `Backspace` (focus inside the card, outside a text field) → The last placed piece is taken back
- [ ] Press `Escape` from a typed gap → Focus returns to the token bank

**Expected:** Shortcuts match the on-screen legend ("Press 1 to N to fill the next gap, Backspace to take the last piece back, H for a hint.") and do nothing while typing in a text field (`TokenBank.tsx`, `PuzzleCard.tsx`).

#### ✅ Focus Indicators
- [ ] Tab through all blanks and pieces
- [ ] Verify each focused control has a **visible 2px outline in `var(--t-focus)`** (with an offset on text fields)
- [ ] Verify the outline is visible in **both light and dark themes**
- [ ] Verify the outline has good contrast against the background

**Expected:** Focus is always clearly visible (`puzzle.css`, `.pz-field:focus-visible` and the other `:focus-visible` rules).

---

## Screen Reader Testing (10 minutes)

### Windows (NVDA)

1. **Install NVDA** (free): https://www.nvaccess.org/download/
2. **Start NVDA**: Press `Ctrl + Alt + N`
3. **Navigate to exercise**: Use `Tab` key
4. **Listen for announcements**:
   - [ ] "Blank 1 of 5" (the accessible name is `Blank N of M`; a typed blank is a textbox)
   - [ ] Token-bank pieces announce as buttons, e.g. "Place \<piece\>", or "\<piece\> (placed)" once used
   - [ ] Check results announced after pressing Check

5. **Test Navigation**:
   - [ ] Tab through blanks, listen to position ("Blank 1 of 5", "Blank 2 of 5", etc.)
   - [ ] Verify the result message is announced after Check

6. **Stop NVDA**: Press `Insert + Q`

### macOS (VoiceOver)

1. **Enable VoiceOver**: Press `Cmd + F5`
2. **Navigate to exercise**: Use `Tab` or `VO + →` (VO = Ctrl + Option)
3. **Listen for announcements**:
   - [ ] "Blank 1 of 5" for a typed blank
   - [ ] "Place \<piece\>" for an unused token-bank piece
   - [ ] Position announced ("Blank 1 of 5")

4. **Test Navigation**:
   - [ ] Move through blanks with `Tab`
   - [ ] Verify each blank announces its position

5. **Disable VoiceOver**: Press `Cmd + F5` again

---

## Browser Testing

Test keyboard navigation in all major browsers. In each one check the same things:

### Chrome / Firefox / Edge
- [ ] Tab navigation works
- [ ] Enter runs Check only when every blank is filled
- [ ] Escape in a typed gap (slot puzzle) returns focus to the token bank
- [ ] `1`–`9` place pieces and `Backspace` takes the last piece back (slot puzzle)
- [ ] Focus indicators visible (2px `var(--t-focus)` outline)

### Safari
- [ ] Tab navigation works (may need to enable in Preferences → Advanced → "Press Tab to highlight each item")
- [ ] Same checks as above

---

## High Contrast Mode Testing

The puzzle CSS has no `prefers-contrast` rules, so there is no special high-contrast styling to verify. Still check that the exercise stays usable:

### Windows High Contrast
1. Press `Left Alt + Left Shift + Print Screen`
2. Click "Yes" to enable high contrast
3. Navigate to exercise
4. [ ] Verify focus indicators are still visible
5. [ ] Verify text is readable
6. Press same keys to disable

### macOS Increase Contrast
1. System Preferences → Accessibility → Display
2. Check "Increase contrast"
3. Navigate to exercise
4. [ ] Verify focus indicators visible
5. [ ] Verify text is readable

---

## Reduced Motion Testing

`puzzle.css` has one `prefers-reduced-motion: reduce` block: it removes the pressed-state transform on token-bank pieces.

### Enable Reduced Motion

**macOS:**
1. System Preferences → Accessibility → Display
2. Check "Reduce motion"

**Windows:**
1. Settings → Ease of Access → Display
2. Turn off "Show animations"

### Test
- [ ] Navigate to exercise
- [ ] Activate a token-bank piece
- [ ] Verify the piece does not shift/scale while pressed

---

## Automated Testing

### Using axe DevTools (Browser Extension)

1. **Install axe DevTools**:
   - Chrome: https://chrome.google.com/webstore/detail/axe-devtools/lhdoppojpmngadmnindnejefpokejbdd
   - Firefox: https://addons.mozilla.org/en-US/firefox/addon/axe-devtools/

2. **Run Scan**:
   - Open exercise page
   - Open DevTools (F12)
   - Click "axe DevTools" tab
   - Click "Scan ALL of my page"

3. **Verify Results**:
   - [ ] 0 violations
   - [ ] No critical issues
   - [ ] No serious issues

### Using Lighthouse (Chrome DevTools)

1. **Run Audit**:
   - Open exercise page
   - Open DevTools (F12)
   - Go to "Lighthouse" tab
   - Select "Accessibility" category
   - Click "Generate report"

2. **Verify Score**:
   - [ ] Accessibility score ≥ 95 (aim for 100)
   - [ ] All interactive elements have names
   - [ ] Keyboard navigation works
   - [ ] ARIA attributes present

### Using pa11y (CLI)

```bash
# Install pa11y
npm install -g pa11y

# Run test (replace <exercise-slug> with a real exercise slug)
pa11y http://localhost:3000/exercises/<exercise-slug>

# Verify results
# [ ] No errors
# [ ] No warnings (or acceptable warnings only)
```

---

## Common Issues and Solutions

### Issue: Tab doesn't move to first blank
**Solution:** Check the widget DOM in `blankFields.ts`: `TextFieldWidget.toDOM()` creates the `<input class="pz-field">`, which is focusable by default. Confirm nothing sets a negative `tabIndex` on it and that the CodeMirror editor itself is reachable.

### Issue: Enter doesn't check the answers
**Solution:** Check is only available when every blank is filled (`canCheck` in `FillBlankPuzzle.tsx`). If Enter does nothing with all blanks filled, trace the chain: `TextFieldWidget` calls `ctx.onEnter()` on Enter, `PuzzleCard` passes `onEnter` to `PuzzleCode`, and `FillBlankPuzzle` wires it to `runCheck`.

### Issue: Number keys or Backspace do the wrong thing in slot puzzles
**Solution:** Number keys are handled in `TokenBank.tsx` (ignored while typing, via `isTyping`), and Backspace / Escape are handled in `PuzzleCard.tsx` `onKeyDown`. Check `shortcuts` is enabled by the wrapper and that focus is inside the card but outside a text field.

### Issue: Focus outline not visible
**Solution:** Check the `:focus-visible` rules in `puzzle.css` (`outline: 2px solid var(--t-focus)`). Look for an `outline: none` override or a theme value for `--t-focus` that matches the background.

### Issue: Screen reader doesn't announce blank position
**Solution:** Verify `TextFieldWidget.toDOM()` in `blankFields.ts` sets `aria-label` to `Blank N of M`, and that the widget's DOM element is not being recreated (see the `eq()` note at the top of that file). The expected names are covered in `PuzzleCode.test.tsx`.

---

## Reporting Issues

If you find accessibility issues:

1. **Document the issue**:
   - Browser and version
   - Operating system
   - Steps to reproduce
   - Expected vs. actual behavior
   - Screenshots or screen recording

2. **Create GitHub issue** with `[a11y]` tag:
   ```
   Title: [a11y] Tab navigation skips blank #3

   **Browser:** Chrome 120
   **OS:** Windows 11
   **Steps:**
   1. Navigate to exercise
   2. Press Tab 3 times
   3. Focus jumps from blank #2 to blank #4

   **Expected:** Focus should move to blank #3
   **Actual:** Blank #3 is skipped
   ```

3. **Priority levels**:
   - **Critical (P0)**: Keyboard users cannot complete exercises
   - **High (P1)**: Screen readers announce incorrect information
   - **Medium (P2)**: Focus indicators not visible in one theme
   - **Low (P3)**: Minor ARIA improvements

---

## Success Criteria

All tests must pass for WCAG 2.1 Level A compliance:

### Required (Level A)
- ✅ All functionality available via keyboard
- ✅ No keyboard traps
- ✅ Tab order is logical
- ✅ Accessible names present and accurate ("Blank N of M")
- ✅ Screen readers announce position and results

### Recommended (Level AA)
- ✅ Focus indicators visible in both themes (2px `var(--t-focus)`)
- ✅ Text contrast ratio ≥ 4.5:1
- ✅ Reduced motion supported

---

## Resources

- **WCAG 2.1 Guidelines**: https://www.w3.org/WAI/WCAG21/quickref/
- **Keyboard Testing**: https://webaim.org/articles/keyboard/
- **Screen Reader Testing**: https://webaim.org/articles/screenreader_testing/
- **axe DevTools**: https://www.deque.com/axe/devtools/
- **NVDA Screen Reader**: https://www.nvaccess.org/
- **VoiceOver Guide**: https://www.apple.com/accessibility/voiceover/
