import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { Primary, StepStatus } from './StepFooter'
import { TutorStageContext } from './tutorStage'

export interface QuizValue {
  question?: string
  options?: unknown[]
  correct_answer?: number
  /** Rich text, already cleaned by the API; sanitised again where it is shown. */
  explanation?: string
}

export interface Quiz {
  question?: string
  options: string[]
  correct: number
  selected: number | null
  checked: boolean
  status: StepStatus
  choose: (index: number) => void
  /** The bottom bar's button: Check, then Continue. */
  primary: Primary
}

/** One quiz question being answered. While `listening`, digits 1–9 pick an answer. */
export function useQuiz(
  value: QuizValue,
  { onChecked, onNext, listening = true }: { onChecked?: (correct: boolean) => void; onNext: () => void; listening?: boolean },
): Quiz {
  const options = useMemo(() => (value.options ?? []).map(String), [value.options])
  const correct = value.correct_answer ?? 0
  const [selected, setSelected] = useState<number | null>(null)
  const [checked, setChecked] = useState(false)
  const status: StepStatus = !checked ? 'answering' : selected === correct ? 'correct' : 'incorrect'

  const tell = useContext(TutorStageContext)?.tell
  const choose = useCallback(
    (i: number) => {
      setSelected(i)
      setChecked(false)
      tell?.answering()
    },
    [tell],
  )

  const primary: Primary = useMemo(
    () =>
      status === 'correct'
        ? { label: 'Continue', enabled: true, run: onNext }
        : {
            label: 'Check',
            enabled: selected !== null && status !== 'incorrect',
            run: () => {
              setChecked(true)
              onChecked?.(selected === correct)
            },
          },
    [status, selected, correct, onChecked, onNext],
  )

  useEffect(() => {
    if (!listening) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || status === 'correct') return
      const target = e.target as HTMLElement | null
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      const n = Number(e.key)
      if (Number.isInteger(n) && n >= 1 && n <= Math.min(9, options.length)) choose(n - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [listening, status, options.length, choose])

  return { question: value.question, options, correct, selected, checked, status, choose, primary }
}
