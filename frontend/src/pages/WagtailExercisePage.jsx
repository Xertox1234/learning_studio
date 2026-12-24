import React, { useState, useEffect } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { api } from '../utils/api'
import { useAuth } from '../contexts/AuthContext'
import { sanitizeHTML } from '../utils/sanitize'
import FillBlankPuzzle from '../components/code-editor/FillBlankPuzzle'
import { tutorAccess } from '../components/step-player/tutorMode'
import MultipleChoiceQuiz from '../components/code-editor/MultipleChoiceQuiz'
import EditableCodePlayground from '../components/code-editor/EditableCodePlayground'
import ConfettiCelebration from '../components/common/ConfettiCelebration'
import { usePageTitle } from '../utils/usePageTitle'
import { 
  BookOpen, 
  Clock, 
  Trophy, 
  ChevronLeft, 
  ArrowRight, 
  CheckCircle, 
  XCircle,
  Code,
  Target,
  Lightbulb
} from 'lucide-react'

const WagtailExercisePage = () => {
  const { exerciseSlug } = useParams()
  const navigate = useNavigate()
  const { isAuthenticated, user } = useAuth()
  
  const [exercise, setExercise] = useState(null)
  usePageTitle(exercise?.title)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  // The tutor chat of a fill-in-the-blank exercise is open: the exercise takes the whole row.
  const [chatOpen, setChatOpen] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [showCelebration, setShowCelebration] = useState(false)
  const [submissionResults, setSubmissionResults] = useState(null)
  const [validationResults, setValidationResults] = useState(null)

  // Fetch exercise data
  useEffect(() => {
    // An answer that arrives after the learner moved to another exercise is dropped.
    let current = true
    const fetchExercise = async () => {
      try {
        setLoading(true)
        // The component stays mounted from one exercise to the next.
        setError(null)
        setCompleted(false)
        setSubmissionResults(null)
        setValidationResults(null)
        setShowCelebration(false)
        const { data } = await api.get(`/wagtail/exercises/${exerciseSlug}/`)
        if (!current) return
        setExercise(data)
      } catch (err) {
        if (!current) return
        console.error('Failed to fetch exercise:', err)
        setError(err.response?.status === 404 ? 'Exercise not found.' : 'Failed to load exercise. Please try again later.')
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

  // Handle exercise submission
  const handleExerciseSubmit = async (code, executionResult, answers = null) => {
    console.log('Exercise submitted:', { code, executionResult, answers })
    
    setSubmissionResults({
      code,
      executionResult,
      answers,
      success: !executionResult.error,
      message: executionResult.error ? 'Code execution failed' : 'Code executed successfully!'
    })
    
    // Check if all validation passed for completion
    if (validationResults && Object.values(validationResults).every(result => result === true)) {
      setCompleted(true)
      setShowCelebration(true)
      
      // Hide celebration after 4 seconds
      setTimeout(() => {
        setShowCelebration(false)
      }, 4000)
    }
  }

  // Handle a checked quiz
  const handleQuizSubmit = (quizResult) => {
    if (quizResult.totalQuestions > 0 && quizResult.correctCount === quizResult.totalQuestions && !completed) {
      setCompleted(true)
      setShowCelebration(true)

      setTimeout(() => {
        setShowCelebration(false)
      }, 4000)
    }
  }

  // Handle validation results
  const handleValidation = (results, answers) => {
    console.log('Validation results:', results, answers)
    setValidationResults(results)
    
    // Check if all answers are correct
    const allCorrect = Object.values(results).every(result => result === true)
    if (allCorrect && !completed) {
      setCompleted(true)
      setShowCelebration(true)
      
      setTimeout(() => {
        setShowCelebration(false)
      }, 4000)
    }
  }

  // Only the fill-in-the-blank editor draws its own title and description,
  // so only it can take the whole screen.
  const isFullscreen = exercise?.layout_type === 'fullscreen' && exercise?.exercise_type === 'fill_blank'
  // A project is nothing but its instructions, and they live in the sidebar.
  const showSidebar = Boolean(exercise?.show_sidebar) || exercise?.exercise_type === 'project'

  // Render exercise based on type
  const renderExercise = () => {
    if (!exercise) return null

    const fullscreen = isFullscreen
    let body

    switch (exercise.exercise_type) {
      case 'fill_blank':
        body = (
          <FillBlankPuzzle
            exerciseData={exercise}
            hintTarget={{ pageId: exercise.id, puzzleKey: '' }}
            // Exercises cost no points. The tutor is the AI or the card's hints; not known yet counts as AI.
            tutor={{ pageId: exercise.id, cardKey: '', costsPoints: false, ...tutorAccess(exercise.course_is_free, user?.can_use_ai), courseIsFree: exercise.course_is_free }}
            onSubmit={handleExerciseSubmit}
            onValidate={handleValidation}
            onChatOpenChange={setChatOpen}
            className={fullscreen ? 'h-dvh' : 'min-h-[500px]'}
          />
        )
        break

      case 'coding':
        // The learner's code really runs, but nothing grades a Wagtail
        // exercise, so this type has no "Completed" state.
        body = (exercise.programming_language || 'python') === 'python' ? (
          <div className="p-6">
            <EditableCodePlayground
              initialCode={exercise.starter_code || ''}
              language="python"
              enableFileOperations={false}
              enableSave={false}
              enableMultipleLanguages={false}
              className="min-h-[500px]"
            />
          </div>
        ) : (
          // The execute endpoint runs Python only.
          <div className="p-6 text-muted" role="status">
            <p>Only Python exercises can be run here.</p>
          </div>
        )
        break

      case 'project':
        // A project is its description and instructions; there is nothing to run here.
        body = (
          <div className="p-6 text-muted">
            <p>Work through this project in your own editor, following the description and instructions on this page.</p>
          </div>
        )
        break

      case 'multiple_choice':
      case 'quiz':
        // Checked in the browser; the exercise is complete when every answer is right.
        body = exercise.quiz?.questions?.length > 0 ? (
          <MultipleChoiceQuiz
            key={exercise.slug}
            quizData={{
              questions: exercise.quiz.questions,
              title: exercise.title,
              progressiveHints: exercise.quiz.progressiveHints || []
            }}
            onSubmit={handleQuizSubmit}
            className="min-h-[400px]"
          />
        ) : (
          <div className="p-6 text-muted" role="status">
            <p>This quiz has no questions yet.</p>
          </div>
        )
        break

      default:
        body = (
          <div className="p-6 text-muted" role="status">
            <p>This page does not know how to show this kind of exercise.</p>
          </div>
        )
    }

    return fullscreen ? (
      <div className="min-h-dvh bg-canvas">{body}</div>
    ) : (
      // Clip, not hidden: the tutor chat's column is sticky, and hidden would stop it following the page.
      <div className="bg-panel rounded-2xl shadow-lg overflow-clip border border-edge">{body}</div>
    )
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
              Exercise Not Found
            </h1>
            <p className="text-muted mb-8">
              {error || "The exercise you are looking for does not exist or could not be loaded."}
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

  // Fullscreen layout
  if (isFullscreen) {
    return (
      <div className="relative">
        {showCelebration && <ConfettiCelebration />}
        {renderExercise()}
      </div>
    )
  }

  // Standard layout with consistent design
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
          {exercise.course && (
            <>
              <span>•</span>
              <Link 
                to={`/courses/${exercise.course.slug}`}
                className="hover:text-accent transition-colors"
              >
                {exercise.course.title}
              </Link>
            </>
          )}
          {exercise.lesson && exercise.course && (
            <>
              <span>•</span>
              <Link 
                to={`/courses/${exercise.course.slug}/lessons/${exercise.lesson.slug}`}
                className="hover:text-accent transition-colors"
              >
                {exercise.lesson.title}
              </Link>
            </>
          )}
          <span>•</span>
          <span className="text-strong font-medium">{exercise.title}</span>
        </div>

        {/* Header Section */}
        <div className="bg-panel rounded-2xl shadow-lg p-8 mb-8 border border-edge">
          <div className="flex flex-col lg:flex-row lg:justify-between lg:items-start gap-6">
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-4">
                <div className={`p-2 rounded-lg ${
                  exercise.difficulty === 'easy' ? 'bg-success-wash ' :
                  exercise.difficulty === 'medium' ? 'bg-wash-strong ' :
                  'bg-danger-wash '
                }`}>
                  <Target className={`w-5 h-5 ${
                    exercise.difficulty === 'easy' ? 'text-success ' :
                    exercise.difficulty === 'medium' ? 'text-strong ' :
                    'text-danger '
                  }`} />
                </div>
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                  exercise.difficulty === 'easy' ? 'bg-success-wash text-success' :
                  exercise.difficulty === 'medium' ? 'bg-wash-strong text-strong' :
                  'bg-danger-wash text-danger'
                }`}>
                  {(exercise.difficulty || '').charAt(0).toUpperCase() + (exercise.difficulty || '').slice(1)}
                </span>
                <span className="px-3 py-1 bg-info-wash text-accent rounded-full text-sm font-medium capitalize">
                  {exercise.exercise_type.replace('_', ' ')}
                </span>
              </div>
              
              <h1 className="text-3xl font-bold text-strong mb-4">
                {exercise.title}
              </h1>
              
              <div
                className="text-muted prose max-w-none"
                dangerouslySetInnerHTML={{ __html: sanitizeHTML(exercise.description, { mode: 'rich' }) }}
              />
            </div>
            
            {/* Exercise Stats */}
            <div className="bg-wash rounded-xl p-6 lg:w-80">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Trophy className="w-5 h-5 text-accent" />
                    <span className="text-sm font-medium text-default">Points</span>
                  </div>
                  <span className="text-lg font-bold text-strong">{exercise.points}</span>
                </div>
                
                {exercise.time_limit && (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Clock className="w-5 h-5 text-accent" />
                      <span className="text-sm font-medium text-default">Time Limit</span>
                    </div>
                    <span className="text-lg font-bold text-strong">{exercise.time_limit}m</span>
                  </div>
                )}
                
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Code className="w-5 h-5 text-accent" />
                    <span className="text-sm font-medium text-default">Language</span>
                  </div>
                  <span className="text-lg font-bold text-strong capitalize">
                    {exercise.programming_language}
                  </span>
                </div>

                {completed && (
                  <div className="mt-4 pt-4 border-t border-edge">
                    <div className="flex items-center space-x-2 text-success">
                      <CheckCircle className="w-5 h-5" />
                      <span className="font-medium">Completed!</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Exercise Content */}
        <div className={`${showSidebar ? 'grid grid-cols-1 lg:grid-cols-3 gap-8' : ''}`}>
          {/* Main Exercise */}
          {/* With the tutor chat open on a wide screen the exercise takes the whole
              row, so the chat's column fits beside the editor; the sidebar goes below. */}
          <div className={showSidebar ? (chatOpen ? 'lg:col-span-2 xl:col-span-3' : 'lg:col-span-2') : ''}>
            {renderExercise()}
          </div>

          {/* Sidebar */}
          {showSidebar && (
            <div className="space-y-6">
              {/* Instructions */}
              {exercise.exercise_content && exercise.exercise_content.length > 0 && (
                <div className="bg-panel rounded-2xl shadow-lg p-6 border border-edge">
                  <h3 className="text-lg font-semibold text-strong mb-4 flex items-center">
                    <BookOpen className="w-5 h-5 mr-2 text-accent" />
                    Instructions
                  </h3>
                  <div className="space-y-4">
                    {exercise.exercise_content.map((block, index) => (
                      <div key={index}>
                        {block.type === 'instruction' && (
                          <div
                            className="text-muted prose prose-sm max-w-none"
                            dangerouslySetInnerHTML={{ __html: sanitizeHTML(block.value, { mode: 'rich' }) }}
                          />
                        )}
                        {block.type === 'code_example' && (
                          <div className="bg-wash rounded-lg p-4">
                            <h4 className="font-medium text-strong mb-2">
                              {block.title}
                            </h4>
                            <pre className="text-sm text-strong overflow-x-auto">
                              <code>{block.code}</code>
                            </pre>
                            {block.explanation && (
                              <div
                                className="mt-2 text-sm text-muted"
                                dangerouslySetInnerHTML={{ __html: sanitizeHTML(block.explanation, { mode: 'rich' }) }}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Submission Results */}
              {submissionResults && (
                <div className="bg-panel rounded-2xl shadow-lg p-6 border border-edge">
                  <h3 className="text-lg font-semibold text-strong mb-4">
                    Results
                  </h3>
                  
                  <div className={`p-4 rounded-lg mb-4 ${
                    submissionResults.success
                      ? 'bg-success-wash text-success'
                      : 'bg-danger-wash text-danger'
                  }`}>
                    <div className="flex items-center space-x-2">
                      {submissionResults.success ? (
                        <CheckCircle className="w-5 h-5" />
                      ) : (
                        <XCircle className="w-5 h-5" />
                      )}
                      <span className="font-medium">{submissionResults.message}</span>
                    </div>
                  </div>

                  {submissionResults.executionResult?.output && (
                    <div className="bg-wash rounded-lg p-4">
                      <h4 className="text-sm font-medium text-strong mb-2">
                        Output:
                      </h4>
                      <pre className="text-sm text-strong whitespace-pre-wrap">
                        {submissionResults.executionResult.output}
                      </pre>
                    </div>
                  )}
                </div>
              )}

              {/* Hints */}
              {exercise.hints && exercise.hints.length > 0 && (
                <div className="bg-wash rounded-2xl shadow-lg p-6 border border-edge">
                  <h3 className="text-lg font-semibold text-default mb-4 flex items-center">
                    <Lightbulb className="w-5 h-5 mr-2" />
                    Hints
                  </h3>
                  <div className="space-y-3">
                    {exercise.hints.map((hint, index) => (
                      <div key={index} className="text-sm text-default">
                        <span className="font-medium">{index + 1}.</span>{' '}
                        <span dangerouslySetInnerHTML={{ __html: sanitizeHTML(hint.hint_text, { mode: 'rich' }) }} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Navigation */}
        <div className="mt-8 flex justify-between items-center">
          <Link
            to="/exercises"
            className="inline-flex items-center px-6 py-3 bg-chip border border-chip-edge text-strong hover:bg-wash-strong font-medium rounded-lg transition-colors"
          >
            <ChevronLeft className="w-4 h-4 mr-2" />
            Back to Exercises
          </Link>

        </div>
      </div>
    </div>
  )
}

export default WagtailExercisePage