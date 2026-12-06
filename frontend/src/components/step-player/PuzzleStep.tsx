import { useCallback, useMemo } from 'react'
import { PuzzleCard, usePuzzle, type PuzzleSpec } from '../puzzle'
import CodeText from './CodeText'
import StepFooter, { type Primary } from './StepFooter'

interface Props {
  spec: PuzzleSpec
  title: string
  isDark: boolean
  onNext: () => void
}

/** A puzzle block as a card: the puzzle plus a Check / Continue footer. */
export default function PuzzleStep({ spec, title, isDark, onNext }: Props) {
  const puzzle = usePuzzle(spec)
  const { status, complete, check } = puzzle

  const primary: Primary = useMemo(
    () =>
      status === 'correct'
        ? { label: 'Continue', enabled: true, run: onNext }
        : { label: 'Check', enabled: complete && status === 'answering', run: () => void check() },
    [status, complete, onNext, check],
  )

  const onEnter = useCallback(() => {
    if (primary.enabled) primary.run()
  }, [primary])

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
      />
    </>
  )
}
