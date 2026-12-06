import React, { useMemo } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { python } from '@codemirror/lang-python'
import { javascript } from '@codemirror/lang-javascript'
import { java } from '@codemirror/lang-java'
import { cpp } from '@codemirror/lang-cpp'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { EditorView } from '@codemirror/view'
import { useTheme } from '../../contexts/ThemeContext'
import { tokenEditorTheme } from './tokenTheme'

/**
 * ReadOnlyCodeBlock - A CodeMirror 6 component for displaying syntax-highlighted code
 * in lessons. Supports multiple programming languages with proper theme integration.
 */
const ReadOnlyCodeBlock = ({ 
  code = '', 
  language = 'text',
  className = '',
  showLineNumbers = true,
  theme: _theme = undefined, // the page theme decides; a theme prop would override the token theme
  ...props 
}) => {
  const { theme } = useTheme()
  const isDark = theme !== 'frost'
  
  // Language extensions mapping
  const languageExtensions = useMemo(() => ({
    python: python(),
    javascript: javascript(),
    js: javascript(),
    java: java(),
    cpp: cpp(),
    'c++': cpp(),
    html: html(),
    css: css(),
    text: [] // Plain text, no syntax highlighting
  }), [])

  // Get the appropriate language extension
  const languageExtension = useMemo(() => {
    const normalizedLang = language.toLowerCase()
    return languageExtensions[normalizedLang] || languageExtensions.text
  }, [language, languageExtensions])

  // Create extensions with theme-aware styling
  const extensions = useMemo(() => {
    const layoutTheme = EditorView.theme({
      "&": {
        border: "1px solid var(--t-edge)",
        borderRadius: "8px",
        fontSize: "14px"
      },
      ".cm-content": {
        padding: "16px",
        cursor: "default",
        minHeight: "auto"
      },
      ".cm-lineNumbers": {
        fontSize: "13px"
      },
      ".cm-gutters": {
        borderRight: "1px solid var(--t-edge)"
      }
    })

    return [
      languageExtension,
      tokenEditorTheme(isDark),
      layoutTheme,
      EditorView.editable.of(false), // Make read-only
      EditorView.lineWrapping, // Enable line wrapping
      ...(showLineNumbers ? [] : [EditorView.theme({ ".cm-gutters": { display: "none" } })])
    ].filter(Boolean)
  }, [languageExtension, isDark, showLineNumbers])

  return (
    <div className={`read-only-code-block ${className}`}>
      <CodeMirror
        value={code.trim()}
        extensions={extensions}
        theme="none"
        basicSetup={{
          lineNumbers: showLineNumbers,
          foldGutter: false,
          dropCursor: false,
          allowMultipleSelections: false,
          indentOnInput: false,
          bracketMatching: true,
          closeBracketsKeymap: false,
          searchKeymap: false,
          completionKeymap: false,
          lintKeymap: false
        }}
        readOnly={true}
        {...props}
      />
    </div>
  )
}

export default ReadOnlyCodeBlock