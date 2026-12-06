import React, { useEffect, useMemo, useRef, useState } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { python } from '@codemirror/lang-python'
import { javascript } from '@codemirror/lang-javascript'
import { java } from '@codemirror/lang-java'
import { cpp } from '@codemirror/lang-cpp'
import { html } from '@codemirror/lang-html'
import { css } from '@codemirror/lang-css'
import { EditorView } from '@codemirror/view'
import { Eye, Lightbulb, Play } from 'lucide-react'
import { useTheme } from '../../contexts/ThemeContext'
import { tokenEditorTheme } from './tokenTheme'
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
  theme: _theme = undefined, // the page theme decides; a theme prop would override the token theme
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

        {showsButton && (
          <button
            type="button"
            onClick={handleRun}
            // Not `disabled`: that can throw keyboard focus off the button
            // mid-run. handleRun ignores a click while a run is in progress.
            aria-disabled={isRunning}
            className={`absolute bottom-2 right-2 flex items-center space-x-1 px-2 py-1 text-xs font-medium rounded transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
              isRunning
                ? 'bg-wash-strong text-muted border border-chip-edge cursor-not-allowed'
                : 'bg-go text-on-go hover:bg-go-hover active:bg-go-press'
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
              <pre className={`text-sm font-mono p-3 rounded whitespace-pre-wrap bg-code ${
                shownResult.failed ? 'text-danger' : 'text-success'
              }`}>
                {shownResult.text}
              </pre>
            ) : (
              <p className="text-sm p-3 text-default">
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
              className="flex items-center space-x-1 px-2 py-1 text-xs rounded transition-colors text-accent hover:bg-wash-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <Lightbulb className="h-3 w-3" aria-hidden="true" />
              <span>Explanation</span>
            </button>
          </div>
          {showExplanation && (
            <div className="mt-2 p-4 rounded-lg border bg-info-wash border-edge text-default">
              <p className="text-xs leading-relaxed whitespace-pre-wrap">{explanation}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default RunButtonCodeEditor
