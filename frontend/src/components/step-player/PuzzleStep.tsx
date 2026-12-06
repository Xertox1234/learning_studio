import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  HINT_NOTE,
  HintButton,
  PuzzleCard,
  usePuzzle,
  type HintTarget,
  type PuzzleSpec,
} from '../puzzle'
import CodeText from './CodeText'
import StepFooter, { type Primary } from './StepFooter'

interface Props {
  spec: PuzzleSpec
  title: string
  isDark: boolean
  onNext: () => void
  /** Where hint use is recorded; omitted, hints still work but are not recorded. */
  hintTarget?: HintTarget
}

/** A puzzle block as a card: the puzzle plus a Hint / Check / Continue footer. */
export default function PuzzleStep({ spec, title, isDark, onNext, hintTarget }: Props) {
  const puzzle = usePuzzle(spec, hintTarget)
  const { status, complete, check, hintsLeft, hintMessage } = puzzle
  // Hints left when the learner last pressed Check, so a hint asked for after
  // a wrong check is shown in place of "Not quite".
  const [hintsAtCheck, setHintsAtCheck] = useState<number | null>(null)
  const [wrongOnce, setWrongOnce] = useState(false)

  // "Show answer" disappears once used; focus moves to Check, which is
  // enabled only after that render.
  const checkButton = useRef<HTMLButtonElement>(null)
  const focusCheck = useRef(false)
  useEffect(() => {
    if (!focusCheck.current) return
    focusCheck.current = false
    checkButton.current?.focus()
  }, [hintsLeft])

  const runCheck = useCallback(() => {
    setHintsAtCheck(hintsLeft)
    const result = check()
    if (Object.values(result).some((ok) => !ok)) setWrongOnce(true)
  }, [check, hintsLeft])

  const primary: Primary = useMemo(
    () =>
      status === 'correct'
        ? { label: 'Continue', enabled: true, run: onNext }
        : { label: 'Check', enabled: complete && status === 'answering', run: runCheck },
    [status, complete, onNext, runCheck],
  )

  const onEnter = useCallback(() => {
    if (primary.enabled) primary.run()
  }, [primary])

  const hintIsNewer = hintsAtCheck === null || hintsLeft < hintsAtCheck
  const message = hintMessage && (status === 'answering' || hintIsNewer) ? hintMessage : undefined
  const showNote = status !== 'correct' && (hintsLeft < 3 || wrongOnce)

  return (
    <>
      <section className="sp-card">
        {title && <h2 className="sp-card-title">{title}</h2>}
        <PuzzleCard puzzle={puzzle} spec={spec} isDark={isDark} onEnter={onEnter} />
      </section>
      <StepFooter
        status={status}
        explanation={spec.explanation ? <CodeText text={spec.explanation} /> : null}
        primary={primary}
        message={message}
        aside={<HintButton puzzle={puzzle} onAnswerShown={() => (focusCheck.current = true)} />}
        primaryButtonRef={checkButton}
        note={showNote ? HINT_NOTE : null}
      />
    </>
  )
}
