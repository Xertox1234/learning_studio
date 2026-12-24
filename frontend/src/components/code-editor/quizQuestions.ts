// The questions of a multiple-choice quiz, checked before they are shown. A step's quiz
// is JSON an author typed by hand, so nothing about its shape is certain. The rules are
// those of `_page_quiz` in apps/api/views/wagtail.py, except that one option is enough here,
// as in a lesson's quiz (`isAnswerable` in step-player/lessonCards.ts).

export interface QuizQuestion {
  /** The author's id, or one made from the position when it is missing or already used. */
  id: string | number
  question: string
  options: string[]
  /** The right option's position. */
  correct: number
  explanation: string
}

/** A stored right answer as a position among the options, or null. "1" counts as 1. */
function answerPosition(value: unknown, optionCount: number): number | null {
  const n = typeof value === 'string' && /^\s*\d+\s*$/.test(value) ? Number(value) : value
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < optionCount ? n : null
}

/** The questions that can be answered, and how many had to be left out. */
export function readQuestions(stored: unknown): { questions: QuizQuestion[]; leftOut: number } {
  if (!Array.isArray(stored)) return { questions: [], leftOut: 0 }
  const questions: QuizQuestion[] = []
  const ids = new Set<string>()
  stored.forEach((entry: unknown, i) => {
    if (typeof entry !== 'object' || entry === null) return
    const { id: storedId, question, options, correct: storedAnswer, explanation } = entry as Record<string, unknown>
    if (typeof question !== 'string' || question.trim() === '') return
    if (!Array.isArray(options) || !options.every((o) => typeof o === 'string' || typeof o === 'number')) return
    const correct = answerPosition(storedAnswer, options.length)
    if (correct === null) return
    // Answers are kept by id, so two questions must never share one.
    const usable = (typeof storedId === 'string' || typeof storedId === 'number') && !ids.has(String(storedId))
    let id = usable ? storedId : `question-${i}`
    while (ids.has(String(id))) id = `${id}-again`
    ids.add(String(id))
    questions.push({
      id,
      question,
      options: options.map(String),
      correct,
      explanation: typeof explanation === 'string' ? explanation : '',
    })
  })
  return { questions, leftOut: stored.length - questions.length }
}
