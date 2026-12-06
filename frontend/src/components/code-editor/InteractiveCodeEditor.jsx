import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { python } from '@codemirror/lang-python'
import { javascript } from '@codemirror/lang-javascript'
import { EditorView, Decoration, WidgetType, ViewPlugin, MatchDecorator } from '@codemirror/view'
import { useTheme } from '../../contexts/ThemeContext'
import { tokenEditorTheme } from './tokenTheme'

// BlankRegistry for managing keyboard navigation between blanks
class BlankRegistry {
  constructor() {
    this.blanks = new Map()  // blankId → input element
    this.order = []  // Sorted blank IDs
    this.submitCallback = null  // Callback to submit exercise
  }

  register(blankId, inputElement) {
    this.blanks.set(blankId, inputElement)
    // Convert blankId to number for proper sorting
    const numericId = parseInt(blankId, 10)
    if (!this.order.includes(numericId)) {
      this.order.push(numericId)
      this.order.sort((a, b) => a - b)  // Numeric sort
    }
  }

  unregister(blankId) {
    const numericId = parseInt(blankId, 10)
    this.blanks.delete(blankId)
    this.order = this.order.filter(id => id !== numericId)
  }

  getNext(currentBlankId) {
    const numericId = parseInt(currentBlankId, 10)
    const currentIndex = this.order.indexOf(numericId)
    if (currentIndex === -1 || currentIndex === this.order.length - 1) {
      return null
    }
    const nextBlankId = this.order[currentIndex + 1].toString()
    return this.blanks.get(nextBlankId)
  }

  getPrev(currentBlankId) {
    const numericId = parseInt(currentBlankId, 10)
    const currentIndex = this.order.indexOf(numericId)
    if (currentIndex === -1 || currentIndex === 0) {
      return null
    }
    const prevBlankId = this.order[currentIndex - 1].toString()
    return this.blanks.get(prevBlankId)
  }

  clear() {
    this.blanks.clear()
    this.order = []
  }

  setSubmitCallback(callback) {
    this.submitCallback = callback
  }

  submit() {
    if (this.submitCallback) {
      this.submitCallback()
    }
  }
}

// Dynamic BlankWidget that adapts to theme with keyboard navigation
class BlankWidget extends WidgetType {
  constructor(placeholder, isDark = true, onFillBlankChange = null, blankRegistry = null, totalBlanks = 0) {
    super()
    this.placeholder = placeholder
    this.isDark = isDark
    this.onFillBlankChange = onFillBlankChange
    this.blankRegistry = blankRegistry
    this.totalBlanks = totalBlanks
    this.inputElement = null
    this.eventListeners = []
  }

  eq(other) {
    return other.placeholder === this.placeholder && other.isDark === this.isDark
  }

  // Helper method to add event listeners and track them for cleanup
  addEventListenerTracked(element, event, handler) {
    element.addEventListener(event, handler)
    this.eventListeners.push({ element, event, handler })
  }

  toDOM() {
    const input = document.createElement("input")
    input.type = "text"
    input.placeholder = this.placeholder
    input.classList.add("cm-blank-input")
    const blankId = this.placeholder.replace("BLANK_", "")
    input.dataset.blankId = blankId

    // ✅ ARIA attributes for accessibility (WCAG 2.1.1 Level A compliance)
    input.setAttribute('role', 'textbox')
    const ariaLabel = this.totalBlanks > 0
      ? `Fill in blank ${blankId} of ${this.totalBlanks}`
      : `Fill in blank ${blankId}`
    input.setAttribute('aria-label', ariaLabel)
    input.setAttribute('aria-required', 'true')
    input.setAttribute('aria-describedby', 'blank-instructions')

    // Store reference for cleanup
    this.inputElement = input

    // Colours are role tokens, so one set of styles serves every theme.
    input.style.cssText = `
      background: var(--t-chip);
      border: 2px solid var(--t-chip-edge);
      color: var(--t-text-strong);
      border-radius: 4px;
      font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
      font-size: 14px;
      padding: 4px 8px;
      min-width: 120px;
      outline: none;
      margin: 0 2px;
      transition: all 0.2s;
    `

    // Ensure input can receive focus and events
    input.tabIndex = 0

    // Register with BlankRegistry for keyboard navigation
    if (this.blankRegistry) {
      this.blankRegistry.register(blankId, input)
    }
    
    // ✅ Enhanced keyboard navigation
    this.addEventListenerTracked(input, 'keydown', (e) => {
      this.handleKeyDown(e, input)
      e.stopPropagation()
    })
    this.addEventListenerTracked(input, 'keyup', (e) => {
      e.stopPropagation()
    })
    this.addEventListenerTracked(input, 'keypress', (e) => {
      e.stopPropagation()
    })
    
    // Handle input changes
    this.addEventListenerTracked(input, 'input', (e) => {
      e.stopPropagation()
      
      // Notify parent component of the change
      if (this.onFillBlankChange) {
        const blankId = this.placeholder.replace("BLANK_", "")
        const value = e.target.value
        
        // Collect all current values from all inputs
        const allInputs = document.querySelectorAll('.cm-blank-input')
        const allValues = {}
        allInputs.forEach(inp => {
          const id = inp.dataset.blankId
          allValues[id] = inp.value
        })
        
        this.onFillBlankChange(blankId, value, allValues)
      }
    })
    
    // Mouse events
    this.addEventListenerTracked(input, 'mousedown', (e) => {
      e.stopPropagation()
    })
    this.addEventListenerTracked(input, 'click', (e) => {
      e.stopPropagation()
    })
    
    // ✅ Enhanced focus indicators (WCAG 2.4.7 Level AA)
    this.addEventListenerTracked(input, 'focus', (e) => {
      e.stopPropagation()
      e.target.style.outline = '3px solid var(--t-focus)'
      e.target.style.outlineOffset = '2px'
      e.target.style.borderColor = 'var(--t-focus)'
      e.target.style.background = 'var(--t-wash-strong)'
    })
    this.addEventListenerTracked(input, 'blur', (e) => {
      e.target.style.outline = 'none'
      e.target.style.outlineOffset = '0'
      e.target.style.borderColor = 'var(--t-chip-edge)'
      e.target.style.background = 'var(--t-chip)'
    })

    return input
  }

  handleKeyDown(e, input) {
    const { key, shiftKey, ctrlKey, metaKey } = e
    const blankId = input.dataset.blankId

    // Tab or Right Arrow at end → Move to next blank
    if (key === 'Tab' && !shiftKey) {
      e.preventDefault()
      this.focusNextBlank(blankId)
    }
    // Shift+Tab or Left Arrow at start → Move to previous blank
    else if (key === 'Tab' && shiftKey) {
      e.preventDefault()
      this.focusPrevBlank(blankId)
    }
    // Right Arrow at end of text → Move to next blank
    else if (key === 'ArrowRight' && input.selectionStart === input.value.length && !ctrlKey && !metaKey) {
      e.preventDefault()
      this.focusNextBlank(blankId)
    }
    // Left Arrow at start of text → Move to previous blank
    else if (key === 'ArrowLeft' && input.selectionStart === 0 && !ctrlKey && !metaKey) {
      e.preventDefault()
      this.focusPrevBlank(blankId)
    }
    // Enter → Submit exercise
    else if (key === 'Enter') {
      e.preventDefault()
      this.submitExercise()
    }
    // Escape → Clear current blank
    else if (key === 'Escape') {
      e.preventDefault()
      input.value = ''
      if (this.onFillBlankChange) {
        // Update all values
        const allInputs = document.querySelectorAll('.cm-blank-input')
        const allValues = {}
        allInputs.forEach(inp => {
          const id = inp.dataset.blankId
          allValues[id] = inp.value
        })
        this.onFillBlankChange(blankId, '', allValues)
      }
    }
  }

  focusNextBlank(currentBlankId) {
    if (!this.blankRegistry) return

    const nextBlank = this.blankRegistry.getNext(currentBlankId)
    if (nextBlank) {
      nextBlank.focus()
      nextBlank.select()  // Select all text for easy replacement
    } else {
      // Last blank → focus submit button
      this.focusSubmitButton()
    }
  }

  focusPrevBlank(currentBlankId) {
    if (!this.blankRegistry) return

    const prevBlank = this.blankRegistry.getPrev(currentBlankId)
    if (prevBlank) {
      prevBlank.focus()
      prevBlank.select()
    }
  }

  submitExercise() {
    if (this.blankRegistry) {
      this.blankRegistry.submit()
    }
  }

  focusSubmitButton() {
    const submitBtn = document.querySelector('[data-testid="submit-button"]') ||
                      document.querySelector('button[type="submit"]')
    submitBtn?.focus()
  }

  // Cleanup method called when widget is destroyed
  destroy() {
    // Unregister from BlankRegistry
    if (this.blankRegistry && this.inputElement) {
      const blankId = this.inputElement.dataset.blankId
      this.blankRegistry.unregister(blankId)
    }

    // Remove all tracked event listeners
    this.eventListeners.forEach(({ element, event, handler }) => {
      element.removeEventListener(event, handler)
    })
    this.eventListeners = []
    this.inputElement = null
  }

  ignoreEvent(event) {
    // Allow all events on input elements
    return false
  }
}

// Dynamic matcher that adapts to theme with BlankRegistry
const createBlankMatcher = (isDark, onFillBlankChange, blankRegistry, totalBlanks) => new MatchDecorator({
  // Match pattern like {{BLANK_1}} where 1 is any number
  regexp: /\{\{BLANK_(\d+)\}\}/g,
  decoration: match => Decoration.replace({
    widget: new BlankWidget(`BLANK_${match[1]}`, isDark, onFillBlankChange, blankRegistry, totalBlanks),
    inclusive: false
  })
})

// Dynamic ViewPlugin that adapts to theme with BlankRegistry
const createBlankPlugin = (isDark, onFillBlankChange, blankRegistry, totalBlanks) => {
  const matcher = createBlankMatcher(isDark, onFillBlankChange, blankRegistry, totalBlanks)
  
  return ViewPlugin.fromClass(class {
    constructor(view) {
      this.decorations = matcher.createDeco(view)
    }
    
    update(update) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = matcher.updateDeco(update, this.decorations)
      }
    }
  }, {
    decorations: instance => instance.decorations,
    
    // Provide CSS used by all blank widgets with accessibility support
    provide: plugin => EditorView.baseTheme({
      ".cm-blank-input": {
        transition: "all 0.2s",
      },
      ".cm-blank-input.correct": {
        borderColor: "var(--t-ok) !important", // correct answers
      },
      ".cm-blank-input.incorrect": {
        borderColor: "var(--t-warn) !important", // incorrect answers
      },
      // ✅ High contrast mode support
      "@media (prefers-contrast: high)": {
        ".cm-blank-input:focus": {
          outline: "4px solid currentColor !important",
          outlineOffset: "2px !important",
        }
      },
      // ✅ Reduced motion support
      "@media (prefers-reduced-motion: reduce)": {
        ".cm-blank-input": {
          transition: "none !important",
        }
      }
    })
  })
}

const InteractiveCodeEditor = ({
  value = '',
  onChange = () => {},
  language = 'python',
  theme = 'dark',
  onFillBlankChange = () => {},
  readOnly = false,
  className = '',
  onValidate = null,  // Callback for validate button
  ...props
}) => {
  // Get theme from context
  const { theme: contextTheme } = useTheme()
  const isDark = contextTheme !== 'frost'

  // Create BlankRegistry instance (persists across renders)
  const blankRegistryRef = useRef(new BlankRegistry())

  // Set submit callback when validate function changes
  useEffect(() => {
    if (onValidate) {
      blankRegistryRef.current.setSubmitCallback(onValidate)
    }
  }, [onValidate])

  // Clear registry when value changes (new template)
  useEffect(() => {
    blankRegistryRef.current.clear()
  }, [value])

  // Language extensions mapping
  const languageExtensions = {
    python: python(),
    javascript: javascript(),
  }

  // Memoize extensions to avoid recreating on every render
  const extensions = useMemo(() => {
    // Calculate total blanks from template for ARIA labels
    const blankMatches = value.match(/\{\{BLANK_\d+\}\}/g) || []
    const totalBlanks = blankMatches.length

    // Create theme-responsive blank plugin with BlankRegistry
    const blankPlugin = createBlankPlugin(isDark, onFillBlankChange, blankRegistryRef.current, totalBlanks)
    
    const layoutTheme = EditorView.theme({
      ".cm-content": {
        cursor: "default", // Show template is not editable
        padding: "10px"
      },
      ".cm-editor": {
        fontSize: "14px"
      },
      ".cm-blank-input": {
        cursor: "text !important" // But inputs are editable
      }
    })

    return [
      languageExtensions[language] || languageExtensions.python,
      tokenEditorTheme(isDark),
      layoutTheme,
      blankPlugin, // Our blank widget plugin
      EditorView.editable.of(false) // Template is READ-ONLY
    ].filter(Boolean)
  }, [language, isDark, languageExtensions, onFillBlankChange, value])

  return (
    <div className={`interactive-code-editor ${className}`}>
      <CodeMirror
        value={value}
        onChange={onChange}
        extensions={extensions}
        theme="none" // Colours come from tokenEditorTheme
        basicSetup={true} // Enable basicSetup like working version
        {...props}
      />
    </div>
  )
}

// Memoize component to prevent unnecessary re-renders
// Only re-render when value or onFillBlankChange actually changes
export default React.memo(InteractiveCodeEditor, (prevProps, nextProps) => {
  // Return true if props are equal (component should NOT re-render)
  // Return false if props are different (component SHOULD re-render)
  return (
    prevProps.value === nextProps.value &&
    prevProps.onChange === nextProps.onChange &&
    prevProps.language === nextProps.language &&
    prevProps.readOnly === nextProps.readOnly &&
    prevProps.className === nextProps.className &&
    prevProps.onFillBlankChange === nextProps.onFillBlankChange
  )
})