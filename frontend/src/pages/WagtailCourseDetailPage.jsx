import React, { useState, useEffect, useRef } from 'react'
import { useParams, Link, useLocation, useNavigate } from 'react-router-dom'
import {
  BookOpen, Clock, Users, Award, Star, CheckCircle, PlayCircle,
  User, Calendar, ArrowRight, ChevronRight, Target, AlertCircle, Lock
} from 'lucide-react'
import { api } from '../utils/api'
import { usePageTitle } from '../utils/usePageTitle'
import { useAuth } from '../contexts/AuthContext'
import { generateCourseSchema, injectStructuredData } from '../utils/schema'
import { sanitizeHTML } from '../utils/sanitize'
import clsx from 'clsx'
import { useSuppressUpgradeBanner } from '../components/common/upgradeBannerVisibility'
import { welcomeCopy } from '../components/welcome/welcomeCopy'
import CourseLessons from '../components/course/CourseLessons'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'curriculum', label: 'Curriculum' },
  { id: 'instructor', label: 'Instructor' }
]
const TITLE_ID = 'course-title'
const PANEL_ID = 'course-tabpanel'
const tabDomId = (id) => `course-tab-${id}`

export default function WagtailCourseDetailPage() {
  const { courseSlug } = useParams()
  const { user, isAuthenticated } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [course, setCourse] = useState(null)
  const [exercises, setExercises] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [activeTab, setActiveTab] = useState('overview')
  const [enrollmentStatus, setEnrollmentStatus] = useState(null)
  const [enrollmentLoading, setEnrollmentLoading] = useState(false)
  // The course on screen now. A request keeps the slug it was made for, so an
  // answer that arrives after the page moved to another course can be dropped.
  const shownSlug = useRef(courseSlug)
  // The welcome ends at the first lesson, so a course without lessons has none to show.
  const hasWelcome = course?.welcome?.length > 0 && course.lessons?.length > 0
  const welcomeDue = hasWelcome && course.welcome_due
  const welcomeUrl = `/courses/${courseSlug}/welcome`
  const visibleTabs = TABS.filter((tab) => tab.id !== 'instructor' || course?.instructor)
  // The page can move to another course without being rebuilt, and that one may lack the chosen tab.
  const openTab = visibleTabs.some((tab) => tab.id === activeTab) ? activeTab : 'overview'
  // A free course's tutor is scripted for everyone, so "your AI help ended" does not apply here.
  // A priced course is paid even if its old "free" box is still ticked.
  useSuppressUpgradeBanner(course?.is_free === true && !course?.price)

  useEffect(() => {
    shownSlug.current = courseSlug
    setEnrollmentStatus(null)
    setExercises([])
    fetchCourse()
    fetchExercises()
  }, [courseSlug])

  // Check enrollment status when user is authenticated and course is loaded
  useEffect(() => {
    if (isAuthenticated && course) {
      checkEnrollmentStatus()
    }
  }, [isAuthenticated, course])

  usePageTitle(
    loading ? null : error ? error.heading : course ? course.seo_title || course.title : 'Course Not Available'
  )

  // Add structured data for SEO when course is loaded
  useEffect(() => {
    if (course) {
      const schema = generateCourseSchema(course)
      injectStructuredData(schema)
      
      // Update meta description
      const metaDescription = document.querySelector('meta[name="description"]')
      if (metaDescription) {
        metaDescription.setAttribute('content', course.short_description)
      } else {
        const meta = document.createElement('meta')
        meta.name = 'description'
        meta.content = course.short_description
        document.head.appendChild(meta)
      }
    }
    
    // Cleanup
    return () => {
      const scripts = document.querySelectorAll('script[type="application/ld+json"][data-schema]')
      scripts.forEach(script => script.remove())
    }
  }, [course])

  const fetchCourse = async () => {
    try {
      setLoading(true)
      const response = await api.get(`/learning/courses/${courseSlug}/`)
      if (shownSlug.current !== courseSlug) return
      setCourse(response.data)

      // Set enrollment status if it's included in the course response
      if (response.data.enrollment_status) {
        setEnrollmentStatus(response.data.enrollment_status)
      }

      setError(null)
    } catch (err) {
      if (shownSlug.current !== courseSlug) return
      console.error('Error fetching course:', err)
      setError(
        err.response?.status === 404
          ? { heading: 'Course Not Found', text: 'Course not found.' }
          : { heading: 'Course Could Not Be Loaded', text: 'Failed to load course. Please try again later.' }
      )
    } finally {
      if (shownSlug.current === courseSlug) setLoading(false)
    }
  }

  const fetchExercises = async () => {
    try {
      const response = await api.get(`/learning/courses/${courseSlug}/exercises/`)
      if (shownSlug.current !== courseSlug) return
      setExercises(response.data.exercises || [])
    } catch (err) {
      if (shownSlug.current !== courseSlug) return
      console.error('Error fetching exercises:', err)
      setExercises([])
    }
  }

  const checkEnrollmentStatus = async () => {
    try {
      const response = await api.get(`/learning/courses/${courseSlug}/enrollment-status/`)
      if (shownSlug.current !== courseSlug) return
      setEnrollmentStatus(response.data)
    } catch (err) {
      if (shownSlug.current !== courseSlug) return
      console.error('Error checking enrollment status:', err)
      setEnrollmentStatus(null)
    }
  }

  const handleTabKeyDown = (event) => {
    // Alt or Cmd with an arrow is the browser's back and forward.
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const index = visibleTabs.findIndex((tab) => tab.id === openTab)
    let next
    if (event.key === 'ArrowRight') next = (index + 1) % visibleTabs.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + visibleTabs.length) % visibleTabs.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = visibleTabs.length - 1
    else return
    event.preventDefault()
    setActiveTab(visibleTabs[next].id)
    document.getElementById(tabDomId(visibleTabs[next].id))?.focus()
  }

  // The learner may have moved to another course since: then say which one this is about.
  const reportFailure = (message) => {
    alert(shownSlug.current === courseSlug ? message : `${course.title}: ${message}`)
  }

  const handleEnrollment = async () => {
    if (!isAuthenticated) {
      // Come back to this course after logging in
      navigate('/login', { state: { from: location } })
      return
    }

    try {
      setEnrollmentLoading(true)
      
      const response = await api.post(`/learning/courses/${courseSlug}/enroll/`)
      if (shownSlug.current !== courseSlug) return

      if (welcomeDue) {
        navigate(welcomeUrl)
        return
      }

      // Update enrollment status (backend returns enrollment object directly)
      setEnrollmentStatus({
        enrolled: true,
        enrollment: response.data.enrollment
      })

      // Refresh enrollment status to get latest data
      await checkEnrollmentStatus()

      // Show success message
      alert(response.data.message || 'Successfully enrolled in course!')
    } catch (err) {
      console.error('Error enrolling in course:', err)
      console.error('Error details:', err.response)
      console.error('Error response data:', err.response?.data)
      console.error('Error response status:', err.response?.status)
      
      const errorMessage = err.response?.data?.error || err.response?.data?.detail || 'Failed to enroll in course. Please try again.'
      reportFailure(errorMessage)
    } finally {
      setEnrollmentLoading(false)
    }
  }

  const handleUnenrollment = async () => {
    if (!confirm('Are you sure you want to unenroll from this course? Your progress will be saved.')) {
      return
    }

    try {
      setEnrollmentLoading(true)
      const response = await api.post(`/learning/courses/${courseSlug}/unenroll/`)
      if (shownSlug.current !== courseSlug) return

      // Update enrollment status
      setEnrollmentStatus({
        enrolled: false,
        enrollment: null
      })

      // Refresh enrollment status to get latest data
      await checkEnrollmentStatus()

      // Show success message
      alert(response.data.message || 'Successfully unenrolled from course.')
    } catch (err) {
      console.error('Error unenrolling from course:', err)
      reportFailure(err.response?.data?.error || 'Failed to unenroll from course. Please try again.')
    } finally {
      setEnrollmentLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="container-custom py-8">
        <div className="animate-pulse max-w-4xl mx-auto">
          <div className="h-6 bg-wash rounded-sm w-32 mb-4"></div>
          <div className="h-8 bg-wash rounded-sm w-3/4 mb-4"></div>
          <div className="h-4 bg-wash rounded-sm w-1/2 mb-8"></div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
              <div className="h-64 bg-wash rounded-sm"></div>
              <div className="space-y-4">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="h-4 bg-wash rounded-sm w-full"></div>
                ))}
              </div>
            </div>
            <div className="space-y-4">
              <div className="h-32 bg-wash rounded-sm"></div>
              <div className="h-48 bg-wash rounded-sm"></div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="container-custom py-8">
        <div className="max-w-4xl mx-auto text-center">
          <div className="bg-danger-wash border border-edge-strong rounded-lg p-8">
            <h1 className="text-2xl font-semibold text-danger mb-4">{error.heading}</h1>
            <p role="alert" className="text-muted mb-6">{error.text}</p>
            <Link
              to="/courses"
              className="inline-flex items-center space-x-2 px-4 py-2 bg-go text-on-go rounded-md hover:bg-go-hover active:bg-go-press transition-colors"
            >
              <ArrowRight className="h-4 w-4" />
              <span>Browse All Courses</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  // Guard clause - if course is still null after loading, show error
  if (!course) {
    return (
      <div className="container-custom py-8">
        <div className="max-w-4xl mx-auto text-center">
          <div className="bg-danger-wash border border-edge-strong rounded-lg p-8">
            <h1 className="text-2xl font-semibold text-danger mb-4">Course Not Available</h1>
            <p role="alert" className="text-muted mb-6">Unable to load course data.</p>
            <Link
              to="/courses"
              className="inline-flex items-center space-x-2 px-4 py-2 bg-go text-on-go rounded-md hover:bg-go-hover active:bg-go-press transition-colors"
            >
              <ArrowRight className="h-4 w-4" />
              <span>Browse All Courses</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const lessons = course.lessons || []
  const hasLessons = lessons.length > 0
  // Under the lessons, exercises sit beneath their own h3, so their titles drop a level.
  const ExerciseHeading = hasLessons ? 'h4' : 'h3'
  // An enrolled learner's main button: the first lesson before any is done, the next
  // lesson after that, and the first lesson again once every lesson is done.
  let lessonButton = null
  if (hasLessons) {
    if (!course.next_lesson) {
      lessonButton = { slug: lessons[0].slug, label: 'Review course' }
    } else if (lessons.some((lesson) => lesson.completed)) {
      lessonButton = { slug: course.next_lesson, label: 'Continue' }
    } else {
      lessonButton = { slug: course.next_lesson, label: 'Start course', toWelcome: welcomeDue }
    }
  }

  return (
    <div className="container-custom py-8">
      <div className="max-w-6xl mx-auto">
        {/* Breadcrumb */}
        <nav className="flex items-center space-x-2 text-sm text-muted mb-6">
          <Link to="/courses" className="hover:text-accent transition-colors">
            Courses
          </Link>
          <ChevronRight className="h-4 w-4" />
          <span className="text-strong">{course.title}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2">
            {/* Course Header */}
            <div className="mb-8">
              {/* Course Code and Featured Badge */}
              <div className="flex items-center space-x-3 mb-4">
                <span className="px-3 py-1 text-sm font-medium bg-wash text-accent rounded-sm">
                  {course.course_code}
                </span>
                {course.featured && (
                  <div className="flex items-center space-x-1 text-accent">
                    <Star className="h-4 w-4 fill-current" />
                    <span className="text-sm font-medium">Featured</span>
                  </div>
                )}
                {course.skill_level && (
                  <span className="inline-flex items-center gap-2 px-3 py-1 text-sm font-medium text-strong bg-chip border border-chip-edge rounded-sm">
                    <span aria-hidden="true" className="h-2 w-2 rounded-full bg-accent" style={{ backgroundColor: course.skill_level.color || undefined }} />
                    {course.skill_level.name}
                  </span>
                )}
              </div>

              {/* Title and Description */}
              <h1 id={TITLE_ID} className="text-4xl font-medium tracking-tight mb-4 text-strong">{course.title}</h1>
              <p className="text-xl text-muted mb-6">{course.short_description}</p>

              {/* Course Meta */}
              <div className="flex flex-wrap items-center gap-6 text-sm text-muted">
                {course.instructor && (
                  <div className="flex items-center space-x-2">
                    <User className="h-4 w-4" />
                    <span>Instructor: {course.instructor.name}</span>
                  </div>
                )}
                <div className="flex items-center space-x-2">
                  <BookOpen className="h-4 w-4" />
                  <span>{course.lesson_count ?? 0} {course.lesson_count === 1 ? 'lesson' : 'lessons'}</span>
                </div>
                {course.estimated_duration && (
                  <div className="flex items-center space-x-2">
                    <Clock className="h-4 w-4" />
                    <span>{course.estimated_duration}</span>
                  </div>
                )}
                <div className="flex items-center space-x-2">
                  <Award className="h-4 w-4" />
                  <span className="capitalize">{course.difficulty_level}</span>
                </div>
              </div>
            </div>

            {/* Course Image */}
            {course.course_image && (
              <div className="mb-8">
                <img 
                  src={course.course_image} 
                  alt={course.title}
                  className="w-full h-64 object-cover rounded-lg"
                />
              </div>
            )}

            {/* Tabs */}
            <div className="mb-6">
              <div className="border-b border-edge">
                <div
                  role="tablist"
                  aria-labelledby={TITLE_ID}
                  onKeyDown={handleTabKeyDown}
                  className="-mb-px flex space-x-8"
                >
                  {visibleTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      id={tabDomId(tab.id)}
                      aria-selected={openTab === tab.id}
                      aria-controls={PANEL_ID}
                      tabIndex={openTab === tab.id ? 0 : -1}
                      onClick={() => setActiveTab(tab.id)}
                      className={clsx(
                        'py-2 px-1 border-b-2 font-medium text-sm transition-colors',
                        openTab === tab.id
                          ? 'border-accent text-accent'
                          : 'border-transparent text-muted hover:text-strong hover:border-edge-strong'
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Tab Content: focusable, because Overview and Instructor may hold nothing that is */}
            <div
              role="tabpanel"
              id={PANEL_ID}
              aria-labelledby={tabDomId(openTab)}
              tabIndex={0}
              className="space-y-6 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus"
            >
              {openTab === 'overview' && (
                <>
                  {/* Course Description */}
                  <div>
                    <h2 className="text-2xl font-semibold mb-4">About This Course</h2>
                    <div
                      className="prose prose-lg max-w-none"
                      dangerouslySetInnerHTML={{ __html: sanitizeHTML(course.detailed_description, { mode: 'rich' }) }}
                    />
                  </div>

                  {/* Learning Objectives */}
                  {course.learning_objectives?.length > 0 && (
                    <div>
                      <h2 className="text-2xl font-semibold mb-4">What You'll Learn</h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {course.learning_objectives.map((objective, index) => (
                          <div key={index} className="flex items-start space-x-3">
                            <CheckCircle className="h-5 w-5 text-success mt-0.5 shrink-0" />
                            <div>
                              <h3 className="font-medium">{objective.title}</h3>
                              {objective.description && (
                                <p className="text-sm text-muted mt-1">{objective.description}</p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Prerequisites */}
                  {course.prerequisites && (
                    <div>
                      <h2 className="text-2xl font-semibold mb-4">Prerequisites</h2>
                      <div
                        className="prose max-w-none"
                        dangerouslySetInnerHTML={{ __html: sanitizeHTML(course.prerequisites, { mode: 'rich' }) }}
                      />
                    </div>
                  )}

                  {/* Course Features */}
                  {course.features?.length > 0 && (
                    <div>
                      <h2 className="text-2xl font-semibold mb-4">Course Features</h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {course.features.map((feature, index) => (
                          <div key={index} className="flex items-start space-x-3">
                            <div className="text-2xl">{feature.icon || '⭐'}</div>
                            <div>
                              <h3 className="font-semibold mb-1">{feature.title}</h3>
                              <p className="text-muted">{feature.description}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {openTab === 'curriculum' && (
                <div>
                  <h2 className="text-2xl font-semibold mb-4">Course Curriculum</h2>
                  
                  {hasLessons && (
                    <CourseLessons
                      courseSlug={courseSlug}
                      lessons={lessons}
                      chapters={course.chapters || []}
                      nextLesson={course.next_lesson ?? null}
                    />
                  )}

                  {/* Course Exercises */}
                  {hasLessons && exercises.length > 0 && (
                    <h3 className="text-xl font-semibold mt-8 mb-4">Exercises</h3>
                  )}
                  <div className="space-y-4">
                    {exercises.map((exercise, index) => {
                      const isFirstExercise = index === 0
                      const canAccess = enrollmentStatus?.enrolled && (isFirstExercise || !exercise.require_sequential)
                      const isLocked = !isFirstExercise && exercise.require_sequential && !enrollmentStatus?.enrolled

                      return (
                        <div
                          key={exercise.id}
                          className={clsx(
                            "border border-edge rounded-lg p-4 transition-colors",
                            canAccess ? "hover:bg-wash/30" : "opacity-60"
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-3">
                              <div className="w-8 h-8 bg-wash text-accent rounded-full flex items-center justify-center text-sm font-medium">
                                {exercise.sequence_number || index + 1}
                              </div>
                              <div>
                                <div className="flex items-center space-x-2">
                                  <ExerciseHeading className="font-semibold">{exercise.title}</ExerciseHeading>
                                  {exercise.type === 'step_based' && (
                                    <span className="text-xs bg-info-wash text-accent px-2 py-0.5 rounded-sm">
                                      {exercise.step_count} steps
                                    </span>
                                  )}
                                  <span className={clsx(
                                    "text-xs px-2 py-0.5 rounded-sm",
                                    exercise.difficulty === 'easy' && "bg-success-wash text-success",
                                    exercise.difficulty === 'medium' && "bg-wash-strong text-strong",
                                    exercise.difficulty === 'hard' && "bg-danger-wash text-danger"
                                  )}>
                                    {exercise.difficulty}
                                  </span>
                                </div>
                                <p className="text-sm text-muted">{exercise.points} points</p>
                              </div>
                            </div>
                            <div className="flex items-center space-x-4">
                              {exercise.estimated_time && (
                                <div className="text-sm text-muted flex items-center space-x-1">
                                  <Clock className="h-4 w-4" />
                                  <span>{exercise.estimated_time} min</span>
                                </div>
                              )}
                              {canAccess ? (
                                <Link
                                  to={`/exercises/${exercise.slug}`}
                                  className="btn-secondary text-sm"
                                >
                                  {isFirstExercise ? 'Start Exercise' : 'Continue'}
                                </Link>
                              ) : isLocked ? (
                                <div className="flex items-center space-x-2 text-sm text-muted">
                                  <Lock className="h-4 w-4" />
                                  <span>Complete previous exercises</span>
                                </div>
                              ) : (
                                <span className="text-sm text-muted">
                                  {course.is_free ? 'Enroll to access' : course.price ? 'Purchase required' : null}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {openTab === 'instructor' && (
                <div>
                  <h2 className="text-2xl font-semibold mb-4">Meet Your Instructor</h2>
                  <div className="bg-panel border border-edge rounded-lg p-6">
                    <div className="flex items-start space-x-4">
                      <div className="w-16 h-16 bg-wash text-accent rounded-full flex items-center justify-center text-xl font-semibold">
                        {course.instructor.name.charAt(0)}
                      </div>
                      <div>
                        <h3 className="text-xl font-semibold">{course.instructor.name}</h3>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Enrollment Card */}
            <div className="bg-panel border border-edge rounded-lg p-6">
              <div className="text-center mb-6">
                {!course.is_free && course.price && <div className="text-3xl font-bold text-accent mb-2">${course.price}</div>}
                {course.enrollment_limit && (
                  <p className="text-sm text-muted">
                    Limited to {course.enrollment_limit} students
                  </p>
                )}
              </div>

              {/* Enrollment Button */}
              {!isAuthenticated ? (
                <Link 
                  to="/login"
                  state={{ from: location }} 
                  className="w-full btn-primary mb-4 text-center inline-block"
                >
                  Login to Enroll
                </Link>
              ) : enrollmentStatus?.enrolled ? (
                <div className="space-y-3 mb-4">
                  <div className="w-full bg-success-wash text-success border border-edge-strong py-3 px-4 rounded-lg text-center font-medium">
                    ✓ Enrolled
                  </div>
                  
                  {/* Main button: the next lesson, or the first exercise for a course with no lessons */}
                  {lessonButton ? (
                    <Link
                      to={lessonButton.toWelcome ? welcomeUrl : `/courses/${courseSlug}/lessons/${lessonButton.slug}`}
                      className="w-full btn-primary mb-2 text-center inline-block"
                    >
                      {lessonButton.label}
                    </Link>
                  ) : exercises.length > 0 && (
                    <Link
                      to={exercises[0].type === 'step_based' ? `/step-exercises/${exercises[0].slug}` : `/exercises/${exercises[0].slug}`}
                      className="w-full btn-primary mb-2 text-center inline-block"
                    >
                      {enrollmentStatus.enrollment?.progress_percentage > 0 ? 'Continue Learning' : 'Start Course'}
                    </Link>
                  )}
                  
                  <button 
                    onClick={handleUnenrollment}
                    disabled={enrollmentLoading}
                    className="w-full btn-secondary text-sm"
                  >
                    {enrollmentLoading ? 'Processing...' : 'Unenroll'}
                  </button>
                  {enrollmentStatus.enrollment && (
                    <div className="text-sm text-muted text-center">
                      Progress: {enrollmentStatus.enrollment.progress_percentage}%
                    </div>
                  )}
                </div>
              ) : (
                <button 
                  onClick={handleEnrollment}
                  disabled={enrollmentLoading}
                  className="w-full btn-primary mb-4"
                >
                  {enrollmentLoading 
                    ? 'Processing...' 
                    : 'Enroll Now'
                  }
                </button>
              )}

              {isAuthenticated && hasWelcome && (
                <Link
                  to={welcomeUrl}
                  className="mb-4 flex min-h-11 items-center justify-center rounded-sm text-center text-accent underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  {welcomeCopy.howItWorks}
                </Link>
              )}

              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted">Lessons</span>
                  <span>{course.lesson_count ?? 0}</span>
                </div>
                {course.estimated_duration && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Duration</span>
                    <span>{course.estimated_duration}</span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-muted">Difficulty</span>
                  <span className="capitalize">{course.difficulty_level}</span>
                </div>
                {course.skill_level && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Skill Level</span>
                    <span>{course.skill_level.name}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Categories */}
            {course.categories?.length > 0 && (
              <div className="bg-panel border border-edge rounded-lg p-6">
                <h3 className="font-semibold mb-4">Categories</h3>
                <div className="flex flex-wrap gap-2">
                  {course.categories.map((category) => (
                    <span
                      key={category.slug}
                      className="inline-flex items-center gap-2 px-3 py-1 text-sm text-strong bg-chip border border-chip-edge rounded-full"
                    >
                      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-accent" style={{ backgroundColor: category.color || undefined }} />
                      {category.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Tags */}
            {course.tags?.length > 0 && (
              <div className="bg-panel border border-edge rounded-lg p-6">
                <h3 className="font-semibold mb-4">Tags</h3>
                <div className="flex flex-wrap gap-2">
                  {course.tags.map((tag, index) => (
                    <span
                      key={index}
                      className="px-3 py-1 text-sm bg-wash text-muted rounded-full"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Related Courses */}
            {course.related_courses?.length > 0 && (
              <div className="bg-panel border border-edge rounded-lg p-6">
                <h3 className="font-semibold mb-4">Related Courses</h3>
                <div className="space-y-4">
                  {course.related_courses.map((related) => (
                    <div key={related.id} className="border border-edge rounded-lg p-4">
                      {related.course_image && (
                        <img 
                          src={related.course_image} 
                          alt={related.title}
                          className="w-full h-24 object-cover rounded-sm mb-3"
                        />
                      )}
                      <h4 className="font-medium mb-2">
                        <Link 
                          to={`/learning/courses/${related.slug}`}
                          className="hover:text-accent transition-colors"
                        >
                          {related.title}
                        </Link>
                      </h4>
                      <p className="text-sm text-muted mb-2 line-clamp-2">
                        {related.short_description}
                      </p>
                      <div className="text-sm text-muted capitalize">
                        {related.difficulty_level}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}