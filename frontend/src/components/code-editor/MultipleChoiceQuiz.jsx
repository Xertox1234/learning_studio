import React, { useState, useCallback, useMemo } from 'react'
import { CheckCircle, XCircle, RotateCcw, Send } from 'lucide-react'
import AuthorHints from './AuthorHints'
import { readQuestions } from './quizQuestions'
import { sanitizeHTML } from '../../utils/sanitize'

const MultipleChoiceQuiz = ({
  quizData,
  onSubmit = () => {},
  className = ''
}) => {
  const [selectedAnswers, setSelectedAnswers] = useState({})
  const [isValidated, setIsValidated] = useState(false)
  const [validationResults, setValidationResults] = useState({})
  const [score, setScore] = useState(0)

  // Only the questions that can be answered: the rest are left out, as the server does.
  const stored = quizData?.questions
  const { questions, leftOut } = useMemo(() => readQuestions(stored), [stored])
  const totalQuestions = questions.length

  // Handle answer selection
  const handleAnswerSelect = useCallback((questionId, optionIndex) => {
    if (isValidated) return // Don't allow changes after validation

    setSelectedAnswers(prev => ({
      ...prev,
      [questionId]: optionIndex
    }))
  }, [isValidated])

  // Validate answers
  const validateAnswers = useCallback(() => {
    const results = {}
    let correctCount = 0

    questions.forEach(question => {
      const userAnswer = selectedAnswers[question.id]
      const isCorrect = userAnswer === question.correct

      results[question.id] = isCorrect
      if (isCorrect) correctCount++
    })

    const calculatedScore = Math.round((correctCount / totalQuestions) * 100)

    setValidationResults(results)
    setScore(calculatedScore)
    setIsValidated(true)

    // Call parent submit handler
    onSubmit({
      answers: selectedAnswers,
      results,
      score: calculatedScore,
      correctCount,
      totalQuestions
    })
  }, [questions, selectedAnswers, totalQuestions, onSubmit])

  // Reset quiz
  const resetQuiz = useCallback(() => {
    setSelectedAnswers({})
    setIsValidated(false)
    setValidationResults({})
    setScore(0)
  }, [])

  // Check if all questions are answered
  const allQuestionsAnswered = questions.every(q => selectedAnswers[q.id] !== undefined)

  if (totalQuestions === 0) {
    return (
      <p role="alert" className="p-4 text-sm text-danger bg-danger-wash rounded-lg">
        This quiz can&apos;t be shown: it has no questions that can be answered.
      </p>
    )
  }

  return (
    <div className={`multiple-choice-quiz ${className}`}>
      {/* Quiz Header */}
      <div className="quiz-header bg-wash p-4 rounded-t-lg border-b">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="text-lg font-semibold text-strong">
              {quizData?.title || 'Knowledge Check'}
            </h3>
            {quizData?.description && (
              <div
                className="text-sm text-muted mt-1 prose prose-sm max-w-none"
                dangerouslySetInnerHTML={{ __html: sanitizeHTML(quizData.description, { mode: 'rich' }) }}
              />
            )}
          </div>

          {/* Score Display */}
          {isValidated && (
            <div className="text-right">
              <div className={`text-2xl font-bold ${
                score >= 80 ? 'text-success ' :
                score >= 60 ? 'text-strong ' :
                'text-danger '
              }`}>
                {score}%
              </div>
              <div className="text-xs text-muted">
                {Object.values(validationResults).filter(v => v).length}/{totalQuestions} correct
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Questions */}
      <div className="quiz-questions p-6 space-y-6 bg-panel">
        {leftOut > 0 && (
          <p className="text-sm text-muted">
            {leftOut === 1 ? '1 question' : `${leftOut} questions`} can&apos;t be shown and{' '}
            {leftOut === 1 ? "doesn't" : "don't"} count.
          </p>
        )}
        {questions.map((question, qIndex) => {
          const isAnswered = selectedAnswers[question.id] !== undefined
          const isCorrect = validationResults[question.id]

          return (
            <div
              key={question.id}
              className={`question-card p-4 rounded-lg border-2 transition-all ${
                isValidated
                  ? isCorrect
                    ? 'border-success bg-success-wash'
                    : 'border-danger bg-danger-wash'
                  : 'border-edge bg-wash'
              }`}
            >
              {/* Question Text */}
              <div className="flex items-start space-x-3 mb-3">
                <div className="shrink-0 w-6 h-6 rounded-full bg-go text-on-go flex items-center justify-center text-sm font-bold">
                  {qIndex + 1}
                </div>
                <div className="flex-1">
                  <p className="text-base font-medium text-strong">
                    {question.question}
                  </p>
                </div>
                {isValidated && (
                  <div className="shrink-0">
                    {isCorrect ? (
                      <CheckCircle className="w-6 h-6 text-success" />
                    ) : (
                      <XCircle className="w-6 h-6 text-danger" />
                    )}
                  </div>
                )}
              </div>

              {/* Options */}
              <div className="space-y-2 ml-9">
                {question.options.map((option, optionIndex) => {
                  const isSelected = selectedAnswers[question.id] === optionIndex
                  const isCorrectOption = optionIndex === question.correct
                  const showCorrect = isValidated && isCorrectOption
                  const showIncorrect = isValidated && isSelected && !isCorrectOption

                  return (
                    <label
                      key={optionIndex}
                      className={`flex items-center space-x-3 p-3 rounded-lg cursor-pointer transition-all ${
                        isValidated
                          ? showCorrect
                            ? 'bg-success-wash border-2 border-success'
                            : showIncorrect
                            ? 'bg-danger-wash border-2 border-danger'
                            : 'bg-chip border border-chip-edge'
                          : isSelected
                          ? 'bg-info-wash border-2 border-accent'
                          : 'bg-chip border border-chip-edge hover:bg-wash-strong'
                      } ${isValidated ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      <input
                        type="radio"
                        name={`question-${question.id}`}
                        value={optionIndex}
                        checked={isSelected}
                        onChange={() => handleAnswerSelect(question.id, optionIndex)}
                        disabled={isValidated}
                        className="w-4 h-4 text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                      />
                      <span className={`flex-1 text-sm ${
                        isValidated && showCorrect
                          ? 'font-semibold text-success'
                          : isValidated && showIncorrect
                          ? 'font-semibold text-danger'
                          : 'text-default '
                      }`}>
                        {option}
                      </span>
                      {showCorrect && (
                        <CheckCircle className="w-4 h-4 text-success" />
                      )}
                      {showIncorrect && (
                        <XCircle className="w-4 h-4 text-danger" />
                      )}
                    </label>
                  )
                })}
              </div>

              {/* Explanation (if validated and incorrect) */}
              {isValidated && !isCorrect && question.explanation && (
                <div className="mt-3 ml-9 p-3 bg-info-wash border-l-4 border-accent rounded-sm">
                  <p className="text-sm text-accent">
                    <span className="font-semibold">Explanation: </span>
                    {question.explanation}
                  </p>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Action Buttons */}
      <div className="quiz-actions bg-wash p-4 rounded-b-lg border-t flex justify-between items-center">
        <div className="text-sm text-muted">
          {allQuestionsAnswered ? (
            isValidated ? (
              <span className="flex items-center space-x-2">
                <CheckCircle className="w-4 h-4" />
                <span>Quiz completed!</span>
              </span>
            ) : (
              <span>All questions answered. Ready to submit!</span>
            )
          ) : (
            <span>{Object.keys(selectedAnswers).length}/{totalQuestions} questions answered</span>
          )}
        </div>

        <div className="flex space-x-2">
          {isValidated ? (
            <button
              onClick={resetQuiz}
              className="flex items-center space-x-2 px-4 py-2 text-muted hover:text-strong transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Retry Quiz</span>
            </button>
          ) : (
            <button
              onClick={validateAnswers}
              disabled={!allQuestionsAnswered}
              className="flex items-center space-x-2 px-4 py-2 bg-go text-on-go rounded-lg hover:bg-go-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>Submit Quiz</span>
            </button>
          )}
        </div>
      </div>

      {/* Progressive Hints for Quiz */}
      {quizData?.progressiveHints?.length > 0 && (
        <AuthorHints hints={quizData.progressiveHints} />
      )}
    </div>
  )
}

export default MultipleChoiceQuiz
