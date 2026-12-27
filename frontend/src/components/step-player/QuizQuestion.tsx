import { useId, type Ref } from 'react'
import { Check, X } from 'lucide-react'
import { sanitizeRich } from '../../utils/sanitize'
import type { Quiz } from './useQuiz'

/** A quiz's question and its answers as radios. `questionRef` is for a caller that moves focus to it. */
export default function QuizQuestion({ quiz, questionRef }: { quiz: Quiz; questionRef?: Ref<HTMLParagraphElement> }) {
  const questionId = useId()
  const { question, options, correct, selected, checked, status, choose } = quiz
  return (
    <>
      <p className="sp-question" id={questionId} ref={questionRef} tabIndex={questionRef ? -1 : undefined}>
        {question}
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
    </>
  )
}

/** Why the right answer is right, for the bottom bar. */
export function QuizExplanation({ html }: { html: string }) {
  return <div className="sp-rich" dangerouslySetInnerHTML={{ __html: sanitizeRich(html) }} />
}
