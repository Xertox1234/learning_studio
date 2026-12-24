import React, { useState, useEffect, useMemo } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { api } from '../utils/api'
import { useAuth } from '../contexts/AuthContext'
import { sanitizeHTML } from '../utils/sanitize'
import FillBlankPuzzle from '../components/code-editor/FillBlankPuzzle'
import { tutorAccess } from '../components/step-player/tutorMode'
import RunButtonCodeEditor from '../components/code-editor/RunButtonCodeEditor'
import MultipleChoiceQuiz from '../components/code-editor/MultipleChoiceQuiz'
import AuthorHints from '../components/code-editor/AuthorHints'
import { readQuestions } from '../components/code-editor/quizQuestions'
import { fromExercise } from '../components/puzzle'
import ConfettiCelebration from '../components/common/ConfettiCelebration'
import { usePageTitle } from '../utils/usePageTitle'
import {
  BookOpen,
  Clock,
  Trophy,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  XCircle,
  Code,
  Target,
  Lightbulb,
  Lock,
  Unlock,
  StepForward,
  Award
} from 'lucide-react'

/** The fields of a fill-in-the-blank step that its puzzle is made from. */
const puzzleData = (step) => ({
  template_code: step.template,
  template: step.template,
  solutions: step.solutions || {},
  alternativeSolutions: step.alternative_solutions || {},
  programming_language: 'python'
})

/** A quiz step's questions, which are kept in its solutions field. */
const parseQuizData = (step) => {
  try {
    return typeof step.solutions === 'string' ? JSON.parse(step.solutions) : step.solutions
  } catch (e) {
    console.error('Failed to parse quiz data:', e)
    return { questions: [] }
  }
}

/** The step's puzzle or quiz refuses to show, by the same checks its component makes. */
const isBrokenStep = (step) => {
  switch (step.exercise_type) {
    case 'fill_blank':
      return !fromExercise(puzzleData(step)).ok
    case 'quiz':
    case 'multiple_choice':
      return readQuestions(parseQuizData(step)?.questions).questions.length === 0
    default:
      return false
  }
}

const StepBasedExercisePage = () => {
  const { exerciseSlug } = useParams()
  const navigate = useNavigate()
  const { isAuthenticated, user } = useAuth()
  
  const [exercise, setExercise] = useState(null)
  usePageTitle(exercise?.title)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  // The tutor chat of a fill-in-the-blank exercise is open: the exercise takes the whole row.
  const [chatOpen, setChatOpen] = useState(false)
  const [currentStep, setCurrentStep] = useState(0)
  const [stepCompletion, setStepCompletion] = useState({})
  const [showCelebration, setShowCelebration] = useState(false)
  const [stepResults, setStepResults] = useState({})
  const [totalPoints, setTotalPoints] = useState(0)
  // Whether each step can't be shown. As in a lesson, the learner may pass such a step,
  // but it never counts as completed, so neither does the exercise.
  const brokenSteps = useMemo(() => (exercise?.steps ?? []).map(isBrokenStep), [exercise])

  // Fetch exercise data
  useEffect(() => {
    // An answer that arrives after the learner moved to another exercise is dropped.
    let current = true
    const fetchExercise = async () => {
      try {
        setLoading(true)
        // The component stays mounted from one exercise to the next.
        setError(null)
        setCurrentStep(0)
        setStepResults({})
        setTotalPoints(0)
        setShowCelebration(false)
        const { data } = await api.get(`/wagtail/step-exercises/${exerciseSlug}/`)
        if (!current) return
        setExercise(data)
        
        // Initialize step completion status
        const initialCompletion = {}
        data.steps.forEach((step, index) => {
          initialCompletion[index] = false
        })
        setStepCompletion(initialCompletion)
      } catch (err) {
        if (!current) return
        console.error('Failed to fetch step-based exercise:', err)
        setError(
          err.response?.status === 404
            ? { heading: 'Exercise Not Found', text: 'Exercise not found.' }
            : { heading: 'Exercise Could Not Be Loaded', text: 'Failed to load exercise. Please try again later.' }
        )
      } finally {
        if (current) setLoading(false)
      }
    }

    if (exerciseSlug) {
      fetchExercise()
    }
    return () => {
      current = false
    }
  }, [exerciseSlug])

  // Handle step submission
  const handleStepSubmit = (stepIndex, code, executionResult, answers = null) => {
    const step = exercise.steps[stepIndex]
    const success = !executionResult.error
    
    // Update step results
    setStepResults(prev => ({
      ...prev,
      [stepIndex]: {
        code,
        executionResult,
        answers,
        success,
        points: success ? step.points : 0
      }
    }))
    
    // Mark step as completed if successful
    if (success) {
      setStepCompletion(prev => ({
        ...prev,
        [stepIndex]: true
      }))
      
      // A step earns its points once, whether it was checked, run or both.
      if (!stepCompletion[stepIndex]) setTotalPoints(prev => prev + step.points)
      
      // Check if all steps are completed
      const allCompleted = Object.keys(stepCompletion).every(
        key => key == stepIndex || stepCompletion[key]
      )
      
      if (allCompleted && stepIndex === exercise.steps.length - 1) {
        // Show celebration for completing all steps
        setShowCelebration(true)
        setTimeout(() => {
          setShowCelebration(false)
        }, 4000)
      }
    }
  }

  // Handle step validation (for fill-in-blank)
  const handleStepValidation = (stepIndex, results, answers) => {
    console.log('handleStepValidation called:', { stepIndex, results, answers })
    const allCorrect = Object.values(results).every(result => result === true)
    console.log('All correct in step?', allCorrect)

    if (allCorrect) {
      const step = exercise.steps[stepIndex]
      console.log('Marking step', stepIndex, 'as completed')

      // Mark step as completed
      setStepCompletion(prev => {
        const updated = {
          ...prev,
          [stepIndex]: true
        }
        console.log('Updated stepCompletion:', updated)
        return updated
      })

      // A step earns its points once, whether it was checked, run or both.
      if (!stepCompletion[stepIndex]) setTotalPoints(prev => prev + step.points)

      // No auto-advance: once the blanks are right the learner can still run
      // the code, and moves on with Next.
      
      // Check if all steps are completed
      const allCompleted = Object.keys(stepCompletion).every(
        key => key == stepIndex || stepCompletion[key]
      )
      
      if (allCompleted && stepIndex === exercise.steps.length - 1) {
        setShowCelebration(true)
        setTimeout(() => {
          setShowCelebration(false)
        }, 4000)
      }
    }
  }

  // In a sequential exercise a step opens once the nearest earlier step that can be shown is completed.
  const isStepOpen = (stepIndex) => {
    if (!exercise.require_sequential || stepCompletion[stepIndex]) return true
    let previous = stepIndex - 1
    while (previous >= 0 && brokenSteps[previous]) previous -= 1
    return previous < 0 || Boolean(stepCompletion[previous])
  }

  // Navigate to specific step
  const goToStep = (stepIndex) => {
    if (isStepOpen(stepIndex)) setCurrentStep(stepIndex)
  }

  // Handle quiz submission
  const handleQuizSubmit = (stepIndex, quizResult) => {
    const { score, correctCount, totalQuestions, results } = quizResult

    // Mark step as completed if score is >= 60%
    if (score >= 60) {
      const step = exercise.steps[stepIndex]

      setStepCompletion(prev => ({
        ...prev,
        [stepIndex]: true
      }))

      // Add points proportional to score
      const earnedPoints = Math.round((step.points * score) / 100)
      setTotalPoints(prev => prev + earnedPoints)

      // Store quiz results
      setStepResults(prev => ({
        ...prev,
        [stepIndex]: quizResult
      }))

      // Check if all steps are completed
      const allCompleted = Object.keys(stepCompletion).every(
        key => key == stepIndex || stepCompletion[key]
      )

      if (allCompleted && stepIndex === exercise.steps.length - 1) {
        setShowCelebration(true)
        setTimeout(() => {
          setShowCelebration(false)
        }, 4000)
      }
    }
  }

  // Render step content
  const renderStepContent = (step, stepIndex) => {
    // Parse progressive hints if they exist
    let progressiveHints = []
    if (step.progressive_hints) {
      try {
        progressiveHints = typeof step.progressive_hints === 'string'
          ? JSON.parse(step.progressive_hints)
          : step.progressive_hints
      } catch (e) {
        console.error('Failed to parse progressive hints:', e)
        progressiveHints = []
      }
    }

    // A quiz step shows hints only through AuthorHints, so a step with just
    // the plain hint gets it as the one hint there. Fill-in-the-blank steps
    // use the generated puzzle hints instead. A code step shows its plain hint
    // under the code.
    const isCodeStep = !['fill_blank', 'quiz', 'multiple_choice'].includes(step.exercise_type)
    if (progressiveHints.length === 0 && !isCodeStep && step.hint) {
      progressiveHints = [{
        level: 1,
        type: 'conceptual',
        title: 'Hint',
        content: step.hint,
        plain: true,
        triggerTime: 60,
        triggerAttempts: 2
      }]
    }

    const stepData = {
      ...step,
      exercise_type: step.exercise_type,
      ...puzzleData(step),
      progressiveHints: progressiveHints
    }

    switch (step.exercise_type) {
      case 'fill_blank':
        return (
          <FillBlankPuzzle
            // A new step starts with fresh answers, timer and hints.
            key={stepIndex}
            exerciseData={stepData}
            hintTarget={{ pageId: exercise.id, puzzleKey: `step-${stepIndex}` }}
            // Exercises cost no points. The tutor is the AI or the card's hints; not known yet counts as AI.
            tutor={{ pageId: exercise.id, cardKey: `step-${stepIndex}`, costsPoints: false, ...tutorAccess(exercise.course_is_free, user?.can_use_ai), courseIsFree: exercise.course_is_free }}
            onSubmit={(code, executionResult, answers) =>
              handleStepSubmit(stepIndex, code, executionResult, answers)
            }
            onValidate={(results, answers) =>
              handleStepValidation(stepIndex, results, answers)
            }
            onChatOpenChange={setChatOpen}
            className="min-h-[400px]"
          />
        )

      case 'quiz':
      case 'multiple_choice':
        return (
          <MultipleChoiceQuiz
            // A new step starts with fresh answers and hints.
            key={stepIndex}
            quizData={{
              ...parseQuizData(step),
              title: step.title,
              description: step.description,
              progressiveHints
            }}
            onSubmit={(quizResult) => handleQuizSubmit(stepIndex, quizResult)}
            className="min-h-[400px]"
          />
        )

      case 'code':
      default:
        // Check if this is an informational step (no code) or actual code exercise
        const hasCode = step.template && step.template.trim().length > 0

        return (
          <div className="p-6">
            {/* Description */}
            <div className="mb-4">
              <div className="prose max-w-none"
                   dangerouslySetInnerHTML={{ __html: sanitizeHTML(step.description, { mode: 'rich' }) }} />
            </div>

            {/* Code Editor (only if there's actual code) */}
            {hasCode && (
              <div>
                <RunButtonCodeEditor
                  key={stepIndex}
                  code={step.template}
                  language="python"
                  mockOutput=""
                  aiExplanation={progressiveHints.length === 0 ? step.hint || '' : ''}
                  className="min-h-[300px]"
                />

                {/* Mark as complete button for demo/educational code steps */}
                {!stepCompletion[currentStep] && (
                  <div className="mt-4 flex justify-end">
                    <button
                      onClick={() => {
                        setStepCompletion(prev => ({ ...prev, [currentStep]: true }))
                      }}
                      className="px-6 py-2 bg-go text-on-go rounded-lg hover:bg-go-hover transition-colors"
                    >
                      ✓ I understand, continue
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Hints (below code or description): the levelled ones if the step has them */}
            {progressiveHints.length > 0 && (
              <div className="mt-4">
                <AuthorHints key={stepIndex} hints={progressiveHints} />
              </div>
            )}
            {progressiveHints.length === 0 && step.hint && (
              <div className="mt-4 p-4 bg-wash rounded-lg border border-edge">
                <div className="flex items-start space-x-2">
                  <Lightbulb className="w-5 h-5 text-accent mt-1" />
                  <p className="text-sm text-default whitespace-pre-line">{step.hint}</p>
                </div>
              </div>
            )}

            {/* Next button for informational steps */}
            {!hasCode && (
              <div className="mt-6 flex justify-end">
                <button
                  onClick={() => {
                    // Mark step as complete and move to next
                    setStepCompletion(prev => ({ ...prev, [currentStep]: true }))
                    if (currentStep < exercise.steps.length - 1) {
                      setCurrentStep(currentStep + 1)
                    }
                  }}
                  className="px-6 py-2 bg-go text-on-go rounded-lg hover:bg-go-hover transition-colors"
                >
                  Continue →
                </button>
              </div>
            )}
          </div>
        )
    }
  }

  // Loading state
  if (loading) {
    return (
      <div className="min-h-dvh bg-canvas">
        <div className="container mx-auto px-4 py-8">
          <div className="flex items-center justify-center h-96">
            <div className="flex flex-col items-center space-y-4">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent"></div>
              <p className="text-muted">Loading exercise...</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Error state
  if (error || !exercise) {
    return (
      <div className="min-h-dvh bg-canvas">
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-2xl mx-auto text-center">
            <XCircle className="mx-auto h-16 w-16 text-danger mb-4" />
            <h1 className="text-3xl font-bold text-strong mb-4">
              {error?.heading || 'Exercise Could Not Be Loaded'}
            </h1>
            <p className="text-muted mb-8">
              {error?.text || "The exercise you are looking for does not exist or could not be loaded."}
            </p>
            <Link
              to="/exercises"
              className="inline-flex items-center px-6 py-3 bg-go text-on-go font-medium rounded-lg hover:bg-go-hover transition-colors"
            >
              <ChevronLeft className="w-4 h-4 mr-2" />
              Back to Exercises
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const currentStepData = exercise.steps[currentStep]
  const isLastStep = currentStep === exercise.steps.length - 1
  const isFirstStep = currentStep === 0
  const canNavigateNext = isStepOpen(currentStep + 1)
  const allStepsCompleted = Object.values(stepCompletion).every(completed => completed)
  // Everything the learner could do is done, but a step that can't be shown withholds completion.
  const onlyBrokenStepsLeft = !allStepsCompleted &&
    exercise.steps.every((_, index) => stepCompletion[index] || brokenSteps[index])

  return (
    <div className="min-h-dvh bg-canvas">
      <div className="container mx-auto px-4 py-8">
        {/* Confetti Celebration */}
        {showCelebration && <ConfettiCelebration />}
        
        {/* Breadcrumb Navigation */}
        <div className="flex items-center space-x-2 text-sm text-muted mb-6">
          <Link to="/exercises" className="hover:text-accent transition-colors">
            Exercises
          </Link>
          <span>•</span>
          <span className="text-strong font-medium">{exercise.title}</span>
        </div>

        {/* Header Section */}
        <div className="bg-panel rounded-2xl shadow-lg p-8 mb-8 border border-edge">
          <div className="flex flex-col lg:flex-row lg:justify-between lg:items-start gap-6">
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 rounded-lg bg-info-wash">
                  <StepForward className="w-5 h-5 text-accent" />
                </div>
                <span className="px-3 py-1 bg-info-wash text-accent rounded-full text-sm font-medium">
                  Multi-Step Exercise
                </span>
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                  exercise.difficulty === 'easy' ? 'bg-success-wash text-success' :
                  exercise.difficulty === 'medium' ? 'bg-wash-strong text-strong' :
                  'bg-danger-wash text-danger'
                }`}>
                  {exercise.difficulty.charAt(0).toUpperCase() + exercise.difficulty.slice(1)}
                </span>
              </div>
              
              <h1 className="text-3xl font-bold text-strong mb-4">
                {exercise.title}
              </h1>
              
              {/* Progress Bar */}
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-muted">
                    Step {currentStep + 1} of {exercise.steps.length}
                  </span>
                  <span className="text-sm font-medium text-strong">
                    {totalPoints} / {exercise.total_points} points
                  </span>
                </div>
                <div className="w-full bg-wash-strong rounded-full h-2">
                  <div 
                    className="bg-go h-2 rounded-full transition-all duration-300"
                    style={{ width: `${((currentStep + 1) / exercise.steps.length) * 100}%` }}
                  />
                </div>
              </div>
            </div>
            
            {/* Exercise Stats */}
            <div className="bg-wash rounded-xl p-6 lg:w-80">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Trophy className="w-5 h-5 text-accent" />
                    <span className="text-sm font-medium text-default">Total Points</span>
                  </div>
                  <span className="text-lg font-bold text-strong">{exercise.total_points}</span>
                </div>
                
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Clock className="w-5 h-5 text-accent" />
                    <span className="text-sm font-medium text-default">Est. Time</span>
                  </div>
                  <span className="text-lg font-bold text-strong">{exercise.estimated_time}m</span>
                </div>
                
                {exercise.require_sequential && (
                  <div className="flex items-center space-x-2 text-accent">
                    <Lock className="w-4 h-4" />
                    <span className="text-sm font-medium">Sequential completion required</span>
                  </div>
                )}
                
                {allStepsCompleted && (
                  <div className="mt-4 pt-4 border-t border-edge">
                    <div className="flex items-center space-x-2 text-success">
                      <Award className="w-5 h-5" />
                      <span className="font-medium">All Steps Completed!</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Step Navigation Tabs */}
        <div className="bg-panel rounded-2xl shadow-lg p-4 mb-8 border border-edge">
          <div className="flex space-x-2 overflow-x-auto">
            {exercise.steps.map((step, index) => {
              const isCompleted = stepCompletion[index]
              const isCurrent = index === currentStep
              const isLocked = !isStepOpen(index)
              
              return (
                <button
                  key={index}
                  onClick={() => goToStep(index)}
                  disabled={isLocked}
                  className={`
                    flex items-center px-4 py-2 rounded-lg font-medium transition-all
                    ${isCurrent 
                      ? 'bg-go text-on-go shadow-lg' 
                      : isCompleted
                        ? 'bg-success-wash text-success'
                        : isLocked
                          ? 'bg-wash-strong text-muted cursor-not-allowed'
                          : 'bg-chip border border-chip-edge text-strong hover:bg-wash-strong'
                    }
                  `}
                >
                  {isCompleted ? (
                    <CheckCircle className="w-4 h-4 mr-2" />
                  ) : isLocked ? (
                    <Lock className="w-4 h-4 mr-2" />
                  ) : (
                    <Unlock className="w-4 h-4 mr-2" />
                  )}
                  Step {index + 1}
                </button>
              )
            })}
          </div>
        </div>

        {/* Current Step Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content. With the tutor chat open on a wide screen it takes the
              whole row, so the chat's column fits beside the editor; the sidebar goes below. */}
          <div className={chatOpen ? 'lg:col-span-2 xl:col-span-3' : 'lg:col-span-2'}>
            {/* Clip, not hidden: the tutor chat's column is sticky, and hidden would stop it following the page. */}
            <div className="bg-panel rounded-2xl shadow-lg overflow-clip border border-edge">
              <div className="p-6 border-b border-edge">
                <h2 className="text-xl font-semibold text-strong flex items-center">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-info-wash text-accent mr-3">
                    {currentStep + 1}
                  </span>
                  {currentStepData.title}
                </h2>
                {currentStepData.points && (
                  <div className="mt-2 flex items-center text-sm text-muted">
                    <Trophy className="w-4 h-4 mr-1 text-accent" />
                    {currentStepData.points} points
                  </div>
                )}
              </div>
              
              {renderStepContent(currentStepData, currentStep)}
              
              {/* Success Message */}
              {stepCompletion[currentStep] && (
                <div className="p-6 bg-success-wash border-t border-success">
                  <div className="flex items-center space-x-3">
                    <CheckCircle className="w-6 h-6 text-success" />
                    <div>
                      <p className="font-medium text-success">
                        {currentStepData.success_message || "Great job! You've completed this step."}
                      </p>
                      <p className="text-sm text-success mt-1">
                        You earned {currentStepData.points} points!
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Always in the page, so a screen reader announces the note when it arrives */}
            <div role="status">
              {isLastStep && onlyBrokenStepsLeft && (
                <p className="mt-6 text-sm text-default">
                  A step in this exercise couldn&apos;t be shown, so the exercise hasn&apos;t been marked as complete.
                </p>
              )}
            </div>

            {/* Navigation Buttons */}
            <div className="mt-6 flex justify-between">
              <button
                onClick={() => goToStep(currentStep - 1)}
                disabled={isFirstStep}
                className={`
                  inline-flex items-center px-6 py-3 font-medium rounded-lg transition-all
                  ${isFirstStep
                    ? 'bg-wash-strong text-muted cursor-not-allowed'
                    : 'bg-chip border border-chip-edge text-strong hover:bg-wash-strong'
                  }
                `}
              >
                <ChevronLeft className="w-4 h-4 mr-2" />
                Previous Step
              </button>

              {!isLastStep ? (
                <button
                  onClick={() => goToStep(currentStep + 1)}
                  disabled={!canNavigateNext}
                  className={`
                    inline-flex items-center px-6 py-3 font-medium rounded-lg transition-all
                    ${canNavigateNext
                      ? 'bg-go text-on-go shadow-lg hover:shadow-xl hover:bg-go-hover'
                      : 'bg-wash-strong text-muted cursor-not-allowed'
                    }
                  `}
                >
                  Next Step
                  <ChevronRight className="w-4 h-4 ml-2" />
                </button>
              ) : allStepsCompleted ? (
                <Link
                  to="/exercises"
                  className="inline-flex items-center px-6 py-3 bg-go text-on-go font-medium rounded-lg shadow-lg hover:shadow-xl hover:bg-go-hover transition-all"
                >
                  Complete Exercise
                  <Award className="w-4 h-4 ml-2" />
                </Link>
              ) : onlyBrokenStepsLeft ? (
                <Link
                  to="/exercises"
                  className="inline-flex items-center px-6 py-3 bg-go text-on-go font-medium rounded-lg shadow-lg hover:shadow-xl hover:bg-go-hover transition-all"
                >
                  Back to Exercises
                </Link>
              ) : (
                <button
                  disabled
                  className="inline-flex items-center px-6 py-3 bg-wash-strong text-muted font-medium rounded-lg cursor-not-allowed"
                >
                  Complete All Steps
                  <Lock className="w-4 h-4 ml-2" />
                </button>
              )}
            </div>
          </div>

          {/* Sidebar - General Hints */}
          <div className="space-y-6">
            {/* General Hints */}
            {exercise.general_hints && exercise.general_hints.length > 0 && (
              <div className="bg-wash rounded-2xl shadow-lg p-6 border border-edge">
                <h3 className="text-lg font-semibold text-default mb-4 flex items-center">
                  <Lightbulb className="w-5 h-5 mr-2" />
                  General Hints
                </h3>
                <div className="space-y-3">
                  {exercise.general_hints
                    .filter(hint => hint.show_after_step <= currentStep)
                    .map((hint, index) => (
                      <div key={index} className="text-sm text-default">
                        <div dangerouslySetInnerHTML={{ __html: sanitizeHTML(hint.hint_text, { mode: 'rich' }) }} />
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Step Progress Summary */}
            <div className="bg-panel rounded-2xl shadow-lg p-6 border border-edge">
              <h3 className="text-lg font-semibold text-strong mb-4">
                Progress Summary
              </h3>
              <div className="space-y-2">
                {exercise.steps.map((step, index) => (
                  <div 
                    key={index}
                    className="flex items-center justify-between p-2 rounded-lg bg-wash"
                  >
                    <div className="flex items-center space-x-2">
                      {stepCompletion[index] ? (
                        <CheckCircle className="w-4 h-4 text-success" />
                      ) : (
                        <div className="w-4 h-4 rounded-full border-2 border-edge-strong" />
                      )}
                      <span className="text-sm text-default">
                        Step {index + 1}
                      </span>
                    </div>
                    <span className="text-sm font-medium text-strong">
                      {stepCompletion[index] ? step.points : 0} / {step.points}
                    </span>
                  </div>
                ))}
                <div className="pt-2 mt-2 border-t border-edge">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-strong">Total</span>
                    <span className="font-bold text-lg text-accent">
                      {totalPoints} / {exercise.total_points}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default StepBasedExercisePage