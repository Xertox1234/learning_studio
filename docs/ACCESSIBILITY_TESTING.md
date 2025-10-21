# Accessibility Testing Guide

## Quick Testing Checklist

Use this checklist to verify keyboard navigation is working correctly in fill-in-blank exercises.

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
- [ ] Press `Tab` → Focus moves to first blank
- [ ] Press `Tab` again → Focus moves to second blank
- [ ] Continue pressing `Tab` → Focus cycles through all blanks in order
- [ ] After last blank, `Tab` → Focus moves to "Validate" button
- [ ] Press `Shift + Tab` → Focus moves backward through blanks

**Expected:** Tab order is logical (1 → 2 → 3 → Submit)

#### ✅ Arrow Key Navigation
- [ ] Focus on first blank, type some text
- [ ] Move cursor to END of text (press `End` or use right arrow)
- [ ] Press `→` (Right Arrow) → Focus moves to next blank
- [ ] Focus on second blank, type some text
- [ ] Move cursor to START of text (press `Home` or use left arrow)
- [ ] Press `←` (Left Arrow) → Focus moves to previous blank

**Expected:** Arrow keys only navigate when at text boundaries

#### ✅ Enter Key
- [ ] Focus on any blank
- [ ] Fill in the blank with text
- [ ] Press `Enter`
- [ ] Verify exercise is submitted (validation runs)

**Expected:** Enter key submits from any blank

#### ✅ Escape Key
- [ ] Focus on any blank with text
- [ ] Press `Escape`
- [ ] Verify blank is cleared (value becomes empty)
- [ ] Type again to ensure input still works

**Expected:** Escape clears current blank only

#### ✅ Focus Indicators
- [ ] Tab through all blanks
- [ ] Verify each focused blank has a **visible 3px blue outline**
- [ ] Verify outline is visible in **both light and dark themes**
- [ ] Verify outline has good contrast against background

**Expected:** Focus is always clearly visible

---

## Screen Reader Testing (10 minutes)

### Windows (NVDA)

1. **Install NVDA** (free): https://www.nvaccess.org/download/
2. **Start NVDA**: Press `Ctrl + Alt + N`
3. **Navigate to exercise**: Use `Tab` key
4. **Listen for announcements**:
   - [ ] "Fill in blank 1 of 5, required, textbox"
   - [ ] Instructions read when exercise loads
   - [ ] Validation results announced after submit

5. **Test Navigation**:
   - [ ] Tab through blanks, listen to position ("1 of 5", "2 of 5", etc.)
   - [ ] Verify error messages are announced after validation

6. **Stop NVDA**: Press `Insert + Q`

### macOS (VoiceOver)

1. **Enable VoiceOver**: Press `Cmd + F5`
2. **Navigate to exercise**: Use `Tab` or `VO + →` (VO = Ctrl + Option)
3. **Listen for announcements**:
   - [ ] "Fill in blank 1 of 5, required, edit text"
   - [ ] Instructions read automatically
   - [ ] Position announced ("1 of 5")

4. **Test Navigation**:
   - [ ] Move through blanks with `Tab`
   - [ ] Verify each blank announces its position

5. **Disable VoiceOver**: Press `Cmd + F5` again

---

## Browser Testing

Test keyboard navigation in all major browsers:

### Chrome
- [ ] Tab navigation works
- [ ] Arrow keys work at boundaries
- [ ] Enter submits
- [ ] Escape clears
- [ ] Focus indicators visible (3px blue outline)

### Firefox
- [ ] Tab navigation works
- [ ] Arrow keys work at boundaries
- [ ] Enter submits
- [ ] Escape clears
- [ ] Focus indicators visible

### Safari
- [ ] Tab navigation works (may need to enable in Preferences → Advanced → "Press Tab to highlight each item")
- [ ] Arrow keys work at boundaries
- [ ] Enter submits
- [ ] Escape clears
- [ ] Focus indicators visible

### Edge
- [ ] Tab navigation works
- [ ] Arrow keys work at boundaries
- [ ] Enter submits
- [ ] Escape clears
- [ ] Focus indicators visible

---

## High Contrast Mode Testing

### Windows High Contrast
1. Press `Left Alt + Left Shift + Print Screen`
2. Click "Yes" to enable high contrast
3. Navigate to exercise
4. [ ] Verify focus indicators are still visible (should be 4px)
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

### Enable Reduced Motion

**macOS:**
1. System Preferences → Accessibility → Display
2. Check "Reduce motion"

**Windows:**
1. Settings → Ease of Access → Display
2. Turn on "Show animations"

### Test
- [ ] Navigate to exercise
- [ ] Tab through blanks
- [ ] Verify transitions are instant (no animations)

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

# Run test
pa11y http://localhost:3000/exercises/your-first-variable

# Verify results
# [ ] No errors
# [ ] No warnings (or acceptable warnings only)
```

---

## Common Issues and Solutions

### Issue: Tab doesn't move to first blank
**Solution:** Ensure `tabIndex = 0` is set on input elements (check BlankWidget.toDOM())

### Issue: Arrow keys navigate when cursor is in middle of text
**Solution:** Check `input.selectionStart` logic in handleKeyDown()

### Issue: Enter key doesn't submit
**Solution:** Verify `blankRegistry.setSubmitCallback()` is called with correct callback

### Issue: Focus outline not visible
**Solution:** Check CSS for `outline: none` overrides, ensure 3px outline in focus handler

### Issue: Screen reader doesn't announce blank position
**Solution:** Verify `aria-label` includes total count (e.g., "Fill in blank 1 of 5")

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
- ✅ ARIA labels present and accurate
- ✅ Screen readers announce position and instructions

### Recommended (Level AA)
- ✅ Focus indicators ≥ 3px and high contrast
- ✅ Text contrast ratio ≥ 4.5:1
- ✅ High contrast mode supported
- ✅ Reduced motion supported

---

## Resources

- **WCAG 2.1 Guidelines**: https://www.w3.org/WAI/WCAG21/quickref/
- **Keyboard Testing**: https://webaim.org/articles/keyboard/
- **Screen Reader Testing**: https://webaim.org/articles/screenreader_testing/
- **axe DevTools**: https://www.deque.com/axe/devtools/
- **NVDA Screen Reader**: https://www.nvaccess.org/
- **VoiceOver Guide**: https://www.apple.com/accessibility/voiceover/

---

## Last Updated
2025-10-20 - Initial accessibility testing guide for Todo #027
