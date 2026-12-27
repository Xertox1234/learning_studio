import { useCallback, useContext, useEffect, useId, useMemo, useState } from 'react'
import { Check, X } from 'lucide-react'
import { sanitizeRich } from '../../utils/sanitize'
import { TutorStageContext } from './tutorStage'
import StepFooter, { type Primary, type StepStatus } from './StepFooter'

export interface QuizValue {
  question?: string
  options?: unknown[]
  correct_answer?: number
  /** Rich text, already cleaned by the API; sanitised again here. */
  explanation?: string
}

interface Props {
  value: QuizValue
  /** Called with each checked answer's verdict. */
  onChecked?: (correct: boolean) => void
  onNext: () => void
}

/** The lesson `quiz` block as a card: options as radios, digits 1–9 pick one. */
export default function QuizStep({ value, onChecked, onNext }: Props) {
  const questionId = useId()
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
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || status === 'correct') return
      const target = e.target as HTMLElement | null
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      const n = Number(e.key)
      if (Number.isInteger(n) && n >= 1 && n <= Math.min(9, options.length)) choose(n - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [status, options.length, choose])

  const explanation = value.explanation ? (
    <div
      className="sp-rich"
      dangerouslySetInnerHTML={{ __html: sanitizeRich(value.explanation) }}
    />
  ) : null

  return (
    <>
      <section className="sp-card">
        <p className="sp-question" id={questionId}>
          {value.question}
        </p>
        <div className="sp-options" data-tour="answers" role="radiogroup" aria-labelledby={questionId}>
          {options.map((opt, i) => {
            const isSel = selected === i
            const mark = checked && isSel ? (i === correct ? 'pz-correct' : 'pz-incorrect') : ''
            return (
              <button
                key={`${i}-${opt}`}
                type="button"
                role="radio"
                aria-checked={isSel}
                disabled={status === 'correct'}
                className={`sp-option ${isSel ? 'sp-option-on' : ''} ${mark}`}
                onClick={() => choose(i)}
              >
                <span className="sp-option-text">{opt}</span>
                {/* Seen in forced colours only, where the mark's colours are gone; the footer says the verdict. */}
                <span className="sp-option-mark" aria-hidden>
                  {mark === 'pz-correct' && <Check size={20} strokeWidth={3} />}
                  {mark === 'pz-incorrect' && <X size={20} strokeWidth={3} />}
                </span>
                {i < 9 && (
                  <span className="sp-option-key" aria-hidden>
                    {i + 1}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </section>
      <StepFooter status={status} explanation={explanation} primary={primary} />
    </>
  )
}
