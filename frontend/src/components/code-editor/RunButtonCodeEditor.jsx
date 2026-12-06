import React, { useEffect, useMemo, useRef, useState } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { python } from '@codemirror/lang-python'
import { javascript } from '@codemirror/lang-javascript'
import { java } from '@codemirror/lang-java'
import { cpp } from '@codemirror/lang-cpp'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { oneDark } from '@codemirror/theme-one-dark'
import { EditorView } from '@codemirror/view'
import { Eye, Lightbulb, Play } from 'lucide-react'
import { useTheme } from '../../contexts/ThemeContext'
import SlideOutDrawer from './SlideOutDrawer'
import { executeCode } from '../../utils/api'

/**
 * RunButtonCodeEditor - a read-only code block, styled like ReadOnlyCodeBlock,
 * with one button.
 *
 * - With authored output (`mockOutput`), the button shows that text, labelled
 *   as expected output. Nothing is run.
 * - Without it, Python code is really run through the execute API and the
 *   reply is shown, errors included.
 * - Without it, code in another language, or no code, gets no button: the
 *   server only runs Python.
 *
 * It never invents output. `aiExplanation` is the author's text and is shown
 * only when there is some.
 */
const RunButtonCodeEditor = ({
  code = '',
  language = 'python',
  title: _title = '',
  mockOutput = '',
  aiExplanation = '',
  className = '',
  showLineNumbers = true,
  ...props
}) => {
  const { theme } = useTheme()
  const isDark = theme !== 'frost'
  const [showOutput, setShowOutput] = useState(false)
  const [explanationKey, setExplanationKey] = useState(null)
  // A result or a run in progress belongs to the code it was made for. The
  // lesson page can hand this component different code without remounting it.
  const [result, setResult] = useState(null)
  const [runningKey, setRunningKey] = useState(null)

  const shownCode = (code || '').trim()
  const normalizedLang = (language || '').toLowerCase()
  const authoredOutput = typeof mockOutput === 'string' && mockOutput.trim() ? mockOutput : ''
  const explanation = typeof aiExplanation === 'string' ? aiExplanation.trim() : ''
  // The same names the execute API accepts.
  const isPython = ['python', 'python3', 'py'].includes(normalizedLang)
  const canRun = !authoredOutput && isPython && shownCode.length > 0
  const contentKey = `${normalizedLang}\u0000${shownCode}\u0000${authoredOutput}`
  const currentKey = useRef(contentKey)
  useEffect(() => {
    currentKey.current = contentKey
  }, [contentKey])

  const isRunning = runningKey === contentKey
  const showExplanation = explanationKey === contentKey
  // Set before the request starts: a second click can arrive before React
  // has re-rendered with isRunning true.
  // It holds the key of the code being run, so different code is not blocked.
  const runInFlight = useRef(null)
  const shownResult = result && result.key === contentKey ? result : null

  // Language extensions mapping (same as ReadOnlyCodeBlock)
  const languageExtensions = useMemo(() => ({
    python: python(),
    python3: python(),
    py: python(),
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
    return languageExtensions[normalizedLang] || languageExtensions.text
  }, [normalizedLang, languageExtensions])

  // Create extensions with theme-aware styling (identical to ReadOnlyCodeBlock)
  const extensions = useMemo(() => {
    const customTheme = EditorView.theme({
      "&": {
        backgroundColor: isDark ? "#1e1e1e" : "#f8f9fa",
        border: isDark ? "1px solid #374151" : "1px solid #e5e7eb",
        borderRadius: "8px",
        fontSize: "14px",
        fontFamily: "'Consolas', 'Monaco', 'Courier New', monospace"
      },
      ".cm-content": {
        backgroundColor: isDark ? "#1e1e1e" : "#f8f9fa",
        color: isDark ? "#d4d4d4" : "#1f2937",
        padding: "16px",
        cursor: "default",
        minHeight: "auto"
      },
      ".cm-editor": {
        backgroundColor: isDark ? "#1e1e1e" : "#f8f9fa"
      },
      ".cm-focused": {
        outline: "none"
      },
      ".cm-scroller": {
        backgroundColor: isDark ? "#1e1e1e" : "#f8f9fa",
        fontFamily: "'Consolas', 'Monaco', 'Courier New', monospace"
      },
      ".cm-gutters": {
        backgroundColor: isDark ? "#262626" : "#f3f4f6",
        borderRight: isDark ? "1px solid #374151" : "1px solid #e5e7eb",
        color: isDark ? "#6b7280" : "#9ca3af"
      },
      ".cm-lineNumbers": {
        color: isDark ? "#6b7280" : "#9ca3af",
        fontSize: "13px"
      },
      ".cm-activeLine": {
        backgroundColor: "transparent"
      },
      ".cm-activeLineGutter": {
        backgroundColor: "transparent"
      },
      ".cm-selectionBackground": {
        backgroundColor: isDark ? "#264f78" : "#add6ff"
      }
    }, { dark: isDark })

    return [
      languageExtension,
      isDark ? oneDark : [],
      customTheme,
      EditorView.editable.of(false), // Make read-only
      EditorView.lineWrapping,
      ...(showLineNumbers ? [] : [EditorView.theme({ ".cm-gutters": { display: "none" } })])
    ].filter(Boolean)
  }, [languageExtension, isDark, showLineNumbers])

  const handleRun = async () => {
    const key = contentKey
    if (authoredOutput) {
      setResult({ key, text: authoredOutput, failed: false })
      setShowOutput(true)
      return
    }
    if (!canRun || runInFlight.current === key) return

    runInFlight.current = key
    setRunningKey(key)
    let outcome
    try {
      const reply = await executeCode(shownCode, 'python')
      outcome = {
        key,
        text: reply?.error || reply?.output || '',
        failed: !reply?.success
      }
    } catch {
      outcome = { key, text: 'Your code could not be run. Please try again.', failed: true }
    } finally {
      if (runInFlight.current === key) runInFlight.current = null
      setRunningKey(running => (running === key ? null : running))
    }
    // The code changed while this ran: the reply is for something else.
    if (currentKey.current !== key) return
    setResult(outcome)
    setShowOutput(true)
  }

  const showsButton = Boolean(authoredOutput) || canRun
  const buttonLabel = authoredOutput ? 'Show output' : isRunning ? 'Running...' : 'Run'
  const ButtonIcon = authoredOutput ? Eye : Play

  return (
    <div className={`run-button-code-editor relative ${className}`}>
      {/* CodeMirror Editor - identical styling to ReadOnlyCodeBlock */}
      <div className="relative">
        <CodeMirror
          value={shownCode}
          extensions={extensions}
          theme={isDark ? 'dark' : 'light'}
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

        {showsButton && (
          <button
            type="button"
            onClick={handleRun}
            // Not `disabled`: that can throw keyboard focus off the button
            // mid-run. handleRun ignores a click while a run is in progress.
            aria-disabled={isRunning}
            className={`absolute bottom-2 right-2 flex items-center space-x-1 px-2 py-1 text-xs font-medium rounded transition-all duration-200 ${
              isRunning
                ? 'bg-gray-600 text-white cursor-not-allowed'
                : 'bg-green-700 hover:bg-green-800 text-white shadow-lg hover:shadow-xl'
            }`}
            title={authoredOutput ? 'Show the expected output' : 'Run code'}
          >
            <ButtonIcon className={`h-3 w-3 ${isRunning ? 'animate-pulse' : ''}`} aria-hidden="true" />
            <span>{buttonLabel}</span>
          </button>
        )}
      </div>

      {/* Always in the page, so a screen reader announces the result when it arrives */}
      <div aria-live="polite">
        {/* Says that a run started and ended, even when the output is the same as last time */}
        <span className="sr-only">
          {isRunning
            ? 'Running code'
            : shownResult && !authoredOutput
              ? shownResult.failed ? 'Run failed' : 'Run finished'
              : ''}
        </span>
        {shownResult && (
          <SlideOutDrawer
            isOpen={showOutput}
            onToggle={() => setShowOutput(!showOutput)}
            title={authoredOutput ? 'Expected output' : shownResult.failed ? 'Error' : 'Output'}
            className="mt-4"
          >
            {shownResult.text ? (
              <pre className={`text-sm font-mono p-3 rounded whitespace-pre-wrap ${
                shownResult.failed
                  ? isDark ? 'bg-gray-900 text-red-400' : 'bg-white text-red-700'
                  : isDark ? 'bg-gray-900 text-green-400' : 'bg-white text-green-700'
              }`}>
                {shownResult.text}
              </pre>
            ) : (
              <p className={`text-sm p-3 ${isDark ? 'text-gray-300' : 'text-gray-700'}`}>
                {shownResult.failed
                  ? 'The code could not be run.'
                  : 'The code ran and printed nothing.'}
              </p>
            )}
          </SlideOutDrawer>
        )}
      </div>

      {/* The author's explanation: there whether or not the code has been run */}
      {explanation && (
        <div className="mt-2">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setExplanationKey(showExplanation ? null : contentKey)}
              aria-expanded={showExplanation}
              className={`flex items-center space-x-1 px-2 py-1 text-xs rounded transition-colors ${
                isDark
                  ? 'text-blue-400 hover:text-blue-300 hover:bg-gray-700'
                  : 'text-blue-700 hover:text-blue-900 hover:bg-blue-50'
              }`}
            >
              <Lightbulb className="h-3 w-3" aria-hidden="true" />
              <span>Explanation</span>
            </button>
          </div>
          {showExplanation && (
            <div className={`mt-2 p-4 rounded-lg border ${
              isDark
                ? 'bg-blue-950/30 border-blue-800/50 text-blue-100'
                : 'bg-blue-50 border-blue-200 text-blue-800'
            }`}>
              <p className="text-xs leading-relaxed whitespace-pre-wrap">{explanation}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default RunButtonCodeEditor
