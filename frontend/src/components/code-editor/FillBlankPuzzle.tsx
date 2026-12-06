import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType } from 'react'
import { CheckCircle, Play, RotateCcw, XCircle } from 'lucide-react'
import {
  HINT_NOTE,
  HintButton,
  PuzzleCard,
  fromExercise,
  usePuzzle,
  type HintTarget,
  type PuzzleSpec,
} from '../puzzle'
import ExerciseTimerJs from './ExerciseTimer'
import AIFloatingAssistantJs from '../ai/AIFloatingAssistant'
import AIErrorBoundary from '../ai/AIErrorBoundary'
import { executeCode } from '../../utils/api'
import { useTheme } from '../../contexts/ThemeContext'
import { sanitizeRich } from '../../utils/sanitize'

/** What the exercise API (or a step of a step-based exercise) sends for a fill-blank exercise. */
interface ExerciseData {
  id?: number | string
  title?: string
  description?: string
  success_message?: string
  template?: string
  template_code?: string
  solutions?: Record<string, unknown>
  alternativeSolutions?: Record<string, unknown>
  programming_language?: string
  /** The older exercise page names the language this way. */
  language?: string
  progressiveHints?: unknown[]
  [key: string]: unknown
}

interface ExecutionResult {
  output?: string
  error?: string
  success?: boolean
  [key: string]: unknown
}

interface Props {
  exerciseData: ExerciseData
  /** After Run: the filled code, what running it gave, and the answers. */
  onSubmit?: (code: string, result: ExecutionResult, answers: Record<string, string>) => void
  /** After Check: whether each blank is right, and what it held, keyed by blank number. */
  onValidate?: (results: Record<string, boolean>, answers: Record<string, string>) => void
  className?: string
  /** Where hint use is recorded; omitted, hints still work but are not recorded. */
  hintTarget?: HintTarget
}

const noop = () => {}

// Untyped JavaScript components: state the props this file passes.
const ExerciseTimer = ExerciseTimerJs as unknown as ComponentType<{ startTime: number }>
const AIFloatingAssistant = AIFloatingAssistantJs as unknown as ComponentType<{
  exerciseContext: unknown
  studentCode: string
}>

/**
 * A fill-in-the-blank exercise on the puzzle module: type into the blanks in the
 * code, Check them, and once every blank is right, Run the finished code.
 */
export default function FillBlankPuzzle({
  exerciseData,
  onSubmit = noop,
  onValidate = noop,
  className = '',
  hintTarget,
}: Props) {
  const parsed = useMemo(
    () =>
      fromExercise({
        ...exerciseData,
        programming_language: exerciseData?.programming_language || exerciseData?.language,
      }),
    [exerciseData],
  )
  // The timer's clock; Reset starts it again.
  const [startTime, setStartTime] = useState(Date.now)

  return (
    <div className={`fill-blank-exercise ${className}`}>
      <Header exerciseData={exerciseData} startTime={startTime} />
      {parsed.ok ? (
        <Exercise
          spec={parsed.spec}
          exerciseData={exerciseData}
          hintTarget={hintTarget}
          onRestart={() => setStartTime(Date.now())}
          onSubmit={onSubmit}
          onValidate={onValidate}
        />
      ) : (
        <p role="alert" className="p-4 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/20 rounded-b-lg">
          This exercise can&apos;t be shown: {parsed.error}
        </p>
      )}
    </div>
  )
}

function Header({ exerciseData, startTime }: { exerciseData: ExerciseData; startTime: number }) {
  return (
    <div className="bg-slate-100 dark:bg-slate-800 p-4 rounded-t-lg border-b flex justify-between items-start gap-4">
      <div className="flex-1">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          {exerciseData?.title || 'Fill in the Blanks'}
        </h3>
        <div
          className="text-sm text-slate-600 dark:text-slate-400 mt-1 prose prose-sm dark:prose-invert max-w-none"
          dangerouslySetInnerHTML={{
            __html: sanitizeRich(exerciseData?.description || 'Complete the code by filling in the missing parts'),
          }}
        />
      </div>
      <ExerciseTimer startTime={startTime} />
    </div>
  )
}

interface ExerciseProps {
  spec: PuzzleSpec
  exerciseData: ExerciseData
  hintTarget: HintTarget | undefined
  onRestart: () => void
  onSubmit: NonNullable<Props['onSubmit']>
  onValidate: NonNullable<Props['onValidate']>
}

function Exercise({ spec, exerciseData, hintTarget, onRestart, onSubmit, onValidate }: ExerciseProps) {
  const { theme } = useTheme()
  const puzzle = usePuzzle(spec, hintTarget)
  const { store, status, complete, check, hintsLeft, hintMessage } = puzzle
  useSyncExternalStore(store.subscribe, store.getSnapshot)

  // Hints left at the last Check, so a hint asked for after a wrong check
  // replaces the "Not quite" line instead of hiding behind it.
  const [hintsAtCheck, setHintsAtCheck] = useState<number | null>(null)
  const [wrongOnce, setWrongOnce] = useState(false)
  // "Show answer" disappears once used; focus moves to Check after that render.
  const checkButton = useRef<HTMLButtonElement>(null)
  const focusCheck = useRef(false)
  useEffect(() => {
    if (!focusCheck.current) return
    focusCheck.current = false
    checkButton.current?.focus()
  }, [hintsLeft])
  const [running, setRunning] = useState(false)
  const [output, setOutput] = useState<ExecutionResult | null>(null)
  // A run that finishes after the learner has left (the next step, another
  // exercise) must not report to a page that has moved on.
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // Keyed by the bare blank number ("1"), as the pages' callbacks expect.
  const answers = (): Record<string, string> =>
    Object.fromEntries(store.blanks.map((b) => [b.id.slice(b.id.indexOf('_') + 1), store.answerText(b).trim()]))

  // The code with each blank filled as the grader read it, without stray spaces.
  const filledCode = (): string =>
    store.blanks.reduce(
      (code, b) => code.replaceAll(`{{${b.id}}}`, () => store.answerText(b).trim()),
      spec.template,
    )

  const canCheck = complete && status === 'answering'
  const solved = status === 'correct'
  const hintIsNewer = hintsAtCheck === null || hintsLeft < hintsAtCheck
  const showHint = Boolean(hintMessage) && (status === 'answering' || (status === 'incorrect' && hintIsNewer))
  const showNote = !solved && (hintsLeft < 3 || wrongOnce)

  // Also what Enter in a blank does; Enter never runs code.
  const runCheck = () => {
    if (!canCheck) return
    setHintsAtCheck(hintsLeft)
    const results = check()
    if (Object.values(results).some((ok) => !ok)) setWrongOnce(true)
    onValidate(results, answers())
  }

  const run = async () => {
    if (!solved || running) return
    const code = filledCode()
    setRunning(true)
    setOutput(null)
    let result: ExecutionResult
    try {
      // The exercise's own language: the parser falls back to Python for colouring only.
      result = await executeCode(code, exerciseData?.programming_language || exerciseData?.language || 'python')
    } catch (error) {
      result = { output: '', success: false, error: error instanceof Error ? error.message : 'Unexpected error' }
    }
    if (!mounted.current) return
    setOutput(result)
    setRunning(false)
    onSubmit(code, result, answers())
  }

  return (
    <>
      <div className="p-4 bg-white dark:bg-slate-900">
        <PuzzleCard puzzle={puzzle} spec={spec} isDark={theme === 'dark'} onEnter={runCheck} />
      </div>

      <div role="status" aria-live="polite" className="px-4 pb-2 empty:pb-0 text-sm">
        {showHint && <p className="text-slate-700 dark:text-slate-300">{hintMessage}</p>}
        {status === 'incorrect' && !showHint && (
          <p className="flex items-center gap-2 text-red-700 dark:text-red-300">
            <XCircle className="w-4 h-4" aria-hidden /> Not quite: change the marked blanks and check again.
          </p>
        )}
        {solved && (
          <p className="flex items-center gap-2 text-green-700 dark:text-green-300">
            <CheckCircle className="w-4 h-4" aria-hidden />
            {exerciseData?.success_message || 'All answers are correct!'} Run the code to see what it does.
          </p>
        )}
        {showNote && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{HINT_NOTE}</p>}
      </div>

      {output && (
        <div className="bg-slate-50 dark:bg-slate-900 p-4 border-t">
          <h4 className="text-sm font-medium text-slate-900 dark:text-slate-100 mb-2">Output:</h4>
          <div
            className={`p-3 rounded font-mono text-sm whitespace-pre-wrap ${
              output.success
                ? 'bg-green-50 dark:bg-green-900/20 text-green-900 dark:text-green-100 border border-green-200 dark:border-green-800'
                : 'bg-red-50 dark:bg-red-900/20 text-red-900 dark:text-red-100 border border-red-200 dark:border-red-800'
            }`}
          >
            {output.error ? `Error: ${output.error}` : output.output || '(no output)'}
          </div>
        </div>
      )}

      <div className="bg-slate-100 dark:bg-slate-800 p-4 rounded-b-lg border-t flex justify-between items-center">
        <div className="flex gap-2">
          <button
            ref={checkButton}
            type="button"
            onClick={runCheck}
            disabled={!canCheck}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <CheckCircle className="w-4 h-4" aria-hidden />
            Check
          </button>
          <button
            type="button"
            onClick={run}
            disabled={!solved || running}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Play className="w-4 h-4" aria-hidden />
            {running ? 'Running…' : 'Run Code'}
          </button>
          <HintButton puzzle={puzzle} onAnswerShown={() => (focusCheck.current = true)} />
        </div>
        <button
          type="button"
          onClick={() => {
            store.reset()
            setOutput(null)
            onRestart()
          }}
          disabled={solved}
          className="flex items-center gap-2 px-4 py-2 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-50 transition-colors"
        >
          <RotateCcw className="w-4 h-4" aria-hidden />
          Reset
        </button>
      </div>

      <AIErrorBoundary>
        <AIFloatingAssistant exerciseContext={exerciseData} studentCode={filledCode()} />
      </AIErrorBoundary>
    </>
  )
}
