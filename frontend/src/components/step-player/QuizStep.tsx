import QuizQuestion, { QuizExplanation } from './QuizQuestion'
import StepFooter from './StepFooter'
import { useQuiz, type QuizValue } from './useQuiz'

interface Props {
  value: QuizValue
  /** Called with each checked answer's verdict. */
  onChecked?: (correct: boolean) => void
  onNext: () => void
}

/** The lesson `quiz` block as a card: options as radios, digits 1–9 pick one. */
export default function QuizStep({ value, onChecked, onNext }: Props) {
  const quiz = useQuiz(value, { onChecked, onNext })
  return (
    <>
      <section className="sp-card">
        <QuizQuestion quiz={quiz} />
      </section>
      <StepFooter
        status={quiz.status}
        explanation={value.explanation ? <QuizExplanation html={value.explanation} /> : null}
        primary={quiz.primary}
      />
    </>
  )
}
