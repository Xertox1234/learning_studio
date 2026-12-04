# Keyboard Navigation - Fill-in-Blank Exercises

## Overview

Fill-in-blank exercises in Python Learning Studio are fully keyboard accessible, meeting **WCAG 2.1.1 Level A** compliance requirements for keyboard accessibility.

**Legal Compliance:** ADA, Section 508, WCAG 2.1.1 Level A

---

## Keyboard Shortcuts

### Navigation Between Blanks

| Key Combination | Action | Description |
|----------------|--------|-------------|
| `Tab` | Next blank | Move focus to the next blank input field |
| `Shift + Tab` | Previous blank | Move focus to the previous blank input field |
| `→` (Right Arrow) | Next blank | Move to next blank when cursor is at the end of current text |
| `←` (Left Arrow) | Previous blank | Move to previous blank when cursor is at the start of current text |

### Exercise Actions

| Key | Action | Description |
|-----|--------|-------------|
| `Enter` | Submit | Submit the exercise for validation (from any blank) |
| `Escape` | Clear | Clear the current blank's value |

### Focus Behavior

- **First Tab**: Focus moves to the first blank in the template
- **Last Blank Tab**: After the last blank, Tab moves focus to the Submit button
- **Auto-select**: When navigating between blanks, text is automatically selected for easy replacement
- **Visual Indicators**: Focused blanks show a 3px blue outline (WCAG 2.4.7 Level AA compliant)

---

## Screen Reader Support

### ARIA Labels

Each blank input has comprehensive ARIA attributes:

```html
<input
  role="textbox"
  aria-label="Fill in blank 1 of 5"
  aria-required="true"
  aria-describedby="blank-instructions"
/>
```

### Announcements

Screen readers will announce:
- **Position**: "Fill in blank 1 of 5" (current position and total count)
- **Requirement**: "Required" (all blanks must be filled)
- **Instructions**: Instructions are linked via `aria-describedby`

### Validation Feedback

After validation:
- Correct answers: Green border with visual checkmark
- Incorrect answers: Red border with visual X icon
- Results panel lists all blanks with their validation status

---

## Accessibility Features

### WCAG 2.1.1 Level A Compliance

✅ **Keyboard Accessible** - All functionality available via keyboard
- Tab navigation between all interactive elements
- Arrow key navigation at text boundaries
- Enter key to submit
- Escape key to clear

✅ **No Keyboard Traps** - Users can navigate in and out of all components
- Tab/Shift+Tab always work
- Arrow keys only activate at text boundaries (not trapped)
- Focus can move to Submit button after last blank

✅ **Focus Indicators** - Visible 3px outline on focused elements (WCAG 2.4.7 Level AA)
- High contrast blue outline (`#0066cc`)
- 2px offset for clarity
- 4px shadow for depth
- Enhanced background color on focus

### Additional Accessibility Support

✅ **High Contrast Mode**
```css
@media (prefers-contrast: high) {
  .cm-blank-input:focus {
    outline: 4px solid currentColor !important;
    outline-offset: 2px !important;
  }
}
```

✅ **Reduced Motion**
```css
@media (prefers-reduced-motion: reduce) {
  .cm-blank-input {
    transition: none !important;
  }
}
```

✅ **Visual Keyboard Shortcuts Panel**
- Displayed at the top of each exercise
- Shows all available shortcuts with visual `<kbd>` tags
- Hidden from screen readers (aria-hidden="true") to avoid duplication

---

## Implementation Details

### BlankRegistry Class

Manages keyboard navigation state:
- Tracks all blank inputs in document order
- Provides `getNext()` and `getPrev()` methods
- Handles submit callback coordination

### BlankWidget Class

CodeMirror 6 WidgetType implementation:
- Custom input elements with full keyboard support
- Event handler registration and cleanup
- Focus management and visual indicators
- ARIA attribute management

### Focus Management

```javascript
focusNextBlank(currentBlankId) {
  const nextBlank = this.blankRegistry.getNext(currentBlankId)
  if (nextBlank) {
    nextBlank.focus()
    nextBlank.select()  // Auto-select text
  } else {
    this.focusSubmitButton()  // Last blank → Submit button
  }
}
```

---

## Testing Guidelines

### Manual Keyboard Testing

1. **Tab Navigation**
   - [ ] Tab moves to first blank
   - [ ] Tab moves through all blanks in order
   - [ ] Shift+Tab reverses direction
   - [ ] Tab after last blank moves to Submit button

2. **Arrow Navigation**
   - [ ] Right arrow at end of text moves to next blank
   - [ ] Left arrow at start of text moves to previous blank
   - [ ] Right arrow in middle of text does NOT navigate
   - [ ] Left arrow in middle of text does NOT navigate

3. **Enter Key**
   - [ ] Enter from any blank submits the exercise
   - [ ] Submit button is triggered correctly

4. **Escape Key**
   - [ ] Escape clears current blank
   - [ ] Other blanks remain unchanged
   - [ ] Can type again after clearing

5. **Focus Indicators**
   - [ ] 3px blue outline visible on focus
   - [ ] Different from browser default focus
   - [ ] Visible in both light and dark themes

### Screen Reader Testing

Test with NVDA (Windows) or VoiceOver (macOS):

1. **NVDA (Windows)**
   ```
   - Navigate with Tab key
   - Listen for "Fill in blank 1 of 5, required, textbox"
   - Verify instructions are read when focused
   - Check validation results are announced
   ```

2. **VoiceOver (macOS)**
   ```
   - Press Cmd+F5 to enable VoiceOver
   - Use Tab or VO+Right Arrow to navigate
   - Listen for blank position and total count
   - Verify all ARIA labels are announced correctly
   ```

### Automated Testing

```javascript
// Example test case
test('Tab navigates to next blank', () => {
  const blanks = screen.getAllByRole('textbox')
  blanks[0].focus()

  userEvent.tab()
  expect(blanks[1]).toHaveFocus()

  userEvent.tab()
  expect(blanks[2]).toHaveFocus()
})

test('Enter key submits exercise', () => {
  const blank = screen.getByLabelText(/Fill in blank 1/)
  const submitBtn = screen.getByTestId('submit-button')

  blank.focus()
  userEvent.type(blank, 'answer{enter}')

  expect(submitBtn).toHaveBeenClicked()
})
```

---

## Browser Compatibility

Tested and verified in:
- ✅ Chrome 120+
- ✅ Firefox 121+
- ✅ Safari 17+
- ✅ Edge 120+

---

## Related Documentation

- [WCAG 2.1.1 Keyboard Guidelines](https://www.w3.org/WAI/WCAG21/Understanding/keyboard.html)
- [CodeMirror 6 Documentation](https://codemirror.net/docs/)
- [ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/)

---

## Changelog

### 2025-10-20
- ✅ Implemented complete keyboard navigation (Tab, Shift+Tab, Arrow keys)
- ✅ Added Enter to submit, Escape to clear
- ✅ Enhanced ARIA labels with total blank count
- ✅ Added visual keyboard shortcuts panel
- ✅ Implemented WCAG 2.4.7 Level AA focus indicators (3px outline)
- ✅ Added high contrast mode support
- ✅ Added reduced motion support
- ✅ Achieved WCAG 2.1.1 Level A compliance
