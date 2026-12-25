import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType } from 'react'
import { CheckCircle, Play, XCircle } from 'lucide-react'
import {
  HINT_NOTE,
  HintButton,
  PuzzleCard,
  fromExercise,
  usePuzzle,
  type HintTarget,
  type PuzzleSpec,
} from '../puzzle'
import { hasPreview } from '../puzzle/hasPreview'
import type { PuzzleState } from '../puzzle/puzzleStore'
import ExerciseTimerJs from './ExerciseTimer'
import { StepTutorProvider, StepTutorSlot } from '../step-player/StepTutor'
import { useHintsPanelOpen } from '../step-player/tutorStage'
import type { TutorTarget } from '../step-player/askTutor'
import '../step-player/step-player.css'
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
  /** After Run (never for HTML or CSS, which have no Run): the filled code, what running it gave, and the answers. */
  onSubmit?: (code: string, result: ExecutionResult, answers: Record<string, string>) => void
  /** After Check: whether each blank is right, and what it held, keyed by blank number. */
  onValidate?: (results: Record<string, boolean>, answers: Record<string, string>) => void
  className?: string
  /** Where hint use is recorded; omitted, hints still work but are not recorded. */
  hintTarget?: HintTarget
  /** What the tutor robot is asked about; omitted, no robot is shown. */
  tutor?: TutorTarget
  /**
   * Told when the tutor chat opens or closes, so a page with a sidebar can give
   * the exercise room for the chat's column.
   */
  onChatOpenChange?: (open: boolean) => void
}

const noop = () => {}

/** The most of a run's output that is read out; the rest is on the page. */
const SPOKEN_OUTPUT_LIMIT = 200

const TRACEBACK = 'Traceback (most recent call last):'

/**
 * The error a failed program ended with: what follows the last traceback's indented
 * lines, or the last line when there is no traceback (as for a syntax error).
 */
function errorIn(output: string): string {
  const start = output.lastIndexOf(TRACEBACK)
  const error = start < 0 ? null : /^\S[\s\S]*/m.exec(output.slice(start + TRACEBACK.length))
  return error ? error[0] : output.slice(output.lastIndexOf('\n') + 1)
}

const runFailed = (result: ExecutionResult): boolean => Boolean(result.error) || !result.success

/** What a screen reader says when a run ends. */
function spokenResult(result: ExecutionResult): string {
  const failed = runFailed(result)
  const output = (result.output || '').trim()
  const useful = result.error?.trim() || (failed ? errorIn(output) : output)
  const spoken =
    useful.length > SPOKEN_OUTPUT_LIMIT
      ? `${useful.slice(0, SPOKEN_OUTPUT_LIMIT)}… The rest is under Output.`
      : useful || 'No output.'
  if (failed) return `Run failed. ${spoken}`
  return useful ? `Run finished. Output: ${spoken}` : `Run finished. ${spoken}`
}

// Untyped JavaScript components: state the props this file passes.
const ExerciseTimer = ExerciseTimerJs as unknown as ComponentType<{ startTime: number }>

/**
 * One exercise, mounted afresh for each: a page that moves to another exercise, even one
 * with the same content, starts with empty answers, no output, all hints and a new clock.
 */
export default function FillBlankPuzzle(props: Props) {
  const { hintTarget, exerciseData } = props
  const identity = hintTarget ? `${hintTarget.pageId}/${hintTarget.puzzleKey}` : `id/${exerciseData?.id ?? ''}`
  return <FillBlankExercise key={identity} {...props} />
}

/**
 * A fill-in-the-blank exercise on the puzzle module: type into the blanks in the
 * code, Check them, and once every blank is right, Run the finished code. HTML
 * and CSS have no Run: the page they make is shown beside the code instead.
 */
function FillBlankExercise({
  exerciseData,
  onSubmit = noop,
  onValidate = noop,
  className = '',
  hintTarget,
  tutor,
  onChatOpenChange,
}: Props) {
  const parsed = useMemo(
    () =>
      fromExercise({
        ...exerciseData,
        programming_language: exerciseData?.programming_language || exerciseData?.language,
      }),
    [exerciseData],
  )
  // The timer's clock; Start over starts it again.
  const [startTime, setStartTime] = useState(Date.now)
  // While the tutor chat is open it takes a column of its own on a wide layout (step-player.css).
  const [chatOpen, setChatOpen] = useState(false)
  const changeChat = useCallback(
    (open: boolean) => {
      setChatOpen(open)
      onChatOpenChange?.(open)
    },
    [onChatOpenChange],
  )
  // Gone (e.g. the next step is a quiz), its chat is closed too.
  const onChatOpenChangeRef = useRef(onChatOpenChange)
  useEffect(() => {
    onChatOpenChangeRef.current = onChatOpenChange
  }, [onChatOpenChange])
  useEffect(() => () => onChatOpenChangeRef.current?.(false), [])

  const page = (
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
        <p role="alert" className="p-4 text-sm text-danger bg-danger-wash rounded-b-lg">
          {/* Most of the parser's errors already open with these words. */}
          {parsed.error.includes("can't be shown") ? parsed.error : `This exercise can't be shown: ${parsed.error}`}
        </p>
      )}
    </div>
  )
  // The robot stands in the button row; StepTutorSlot draws nothing without a provider.
  if (!tutor) return page
  return (
    <div className={chatOpen ? 'fb-layout fb-chat-open' : 'fb-layout'}>
      <StepTutorProvider chat={tutor} onOpenChange={changeChat}>
        {page}
      </StepTutorProvider>
    </div>
  )
}

function Header({ exerciseData, startTime }: { exerciseData: ExerciseData; startTime: number }) {
  return (
    <div className="bg-wash p-4 rounded-t-lg border-b flex justify-between items-start gap-4">
      <div className="flex-1">
        <h3 className="text-lg font-semibold text-strong">
          {exerciseData?.title || 'Fill in the Blanks'}
        </h3>
        <div
          className="text-sm text-muted mt-1 prose prose-sm max-w-none"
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
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)
  // Start over: "Started over" in the live region until the next change (a hint included).
  const [startedOver, setStartedOver] = useState<{ after: PuzzleState; hintsLeft: number } | null>(null)
  const justStartedOver =
    startedOver !== null && snap === startedOver.after && hintsLeft === startedOver.hintsLeft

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
  const canRun = !hasPreview(spec.language)
  const hintIsNewer = hintsAtCheck === null || hintsLeft < hintsAtCheck
  // The hints panel shows and speaks the hint while it is open, so it is said once.
  const hintsPanelOpen = useHintsPanelOpen()
  const showHint =
    !justStartedOver &&
    !hintsPanelOpen &&
    Boolean(hintMessage) &&
    (status === 'answering' || (status === 'incorrect' && hintIsNewer))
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
      <div className="p-4 bg-panel">
        <PuzzleCard
          puzzle={puzzle}
          spec={spec}
          isDark={theme !== 'frost'}
          onEnter={runCheck}
          shortcuts
          onStartOver={() => {
            setStartedOver({ after: store.getSnapshot(), hintsLeft })
            setOutput(null)
            onRestart()
          }}
        />
      </div>

      <div role="status" aria-live="polite" className="px-4 pb-2 empty:pb-0 text-sm">
        {justStartedOver && <p className="text-default">Started over</p>}
        {showHint && <p className="text-default">{hintMessage}</p>}
        {status === 'incorrect' && !showHint && (
          <p className="flex items-center gap-2 text-danger">
            <XCircle className="w-4 h-4" aria-hidden /> Not quite: change the marked blanks and check again.
          </p>
        )}
        {solved && (
          <p className="flex items-center gap-2 text-success">
            <CheckCircle className="w-4 h-4" aria-hidden />
            {exerciseData?.success_message || 'All answers are correct!'}
            {canRun && ' Run the code to see what it does.'}
          </p>
        )}
        {showNote && <p className="mt-1 text-xs text-muted">{HINT_NOTE}</p>}
      </div>

      {/* Always in the page, so a run's result is announced. Apart from the region above, which
          would say its own line again with it. A new run empties it, so the same result is said again. */}
      <p aria-live="polite" aria-atomic="true" className="sr-only">
        {output && spokenResult(output)}
      </p>
      {/* Apart from the result, so that each is said once. */}
      <p aria-live="polite" className="sr-only">
        {running && 'Running…'}
      </p>

      {output && (
        <div className="bg-wash p-4 border-t">
          <h4 className="text-sm font-medium text-strong mb-2">
            {runFailed(output) ? 'Output (the run failed):' : 'Output:'}
          </h4>
          <div
            className={`p-3 rounded font-mono text-sm whitespace-pre-wrap wrap-anywhere ${
              runFailed(output)
                ? 'bg-danger-wash text-danger border border-danger'
                : 'bg-success-wash text-success border border-success'
            }`}
          >
            {output.error ? `Error: ${output.error}` : output.output || '(no output)'}
          </div>
        </div>
      )}

      <div className="bg-wash p-4 rounded-b-lg border-t flex justify-between items-center">
        <div className="flex flex-wrap gap-2">
          <button
            ref={checkButton}
            type="button"
            onClick={runCheck}
            // Not `disabled`, here and on Run: that would drop keyboard focus. runCheck and run ignore it.
            aria-disabled={!canCheck}
            className="flex items-center gap-2 px-4 py-2 bg-go text-on-go rounded-lg hover:bg-go-hover aria-disabled:hover:bg-go aria-disabled:opacity-50 aria-disabled:cursor-not-allowed transition-colors forced-colors:border forced-colors:border-[color:ButtonText] forced-colors:px-[15px] forced-colors:py-[7px]"
          >
            <CheckCircle className="w-4 h-4" aria-hidden />
            Check
          </button>
          {canRun && (
            <button
              type="button"
              onClick={run}
              aria-disabled={!solved || running}
              className="flex items-center gap-2 whitespace-nowrap px-4 py-2 bg-chip border border-chip-edge text-strong rounded-lg hover:bg-wash-strong aria-disabled:hover:bg-chip aria-disabled:opacity-50 aria-disabled:cursor-not-allowed transition-colors"
            >
              <Play className="w-4 h-4" aria-hidden />
              {running ? 'Running…' : 'Run Code'}
            </button>
          )}
          <HintButton puzzle={puzzle} onAnswerShown={() => (focusCheck.current = true)} />
        </div>
        {/* pz-vars: the chat panel's colours, as inside a lesson. */}
        <div className="pz-vars fb-tutor">
          {/* The tutor's hints panel walks the same hints as the Hint button in this row. */}
          <StepTutorSlot status={status} puzzle={puzzle} />
        </div>
      </div>
    </>
  )
}
