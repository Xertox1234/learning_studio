import React, { useState, useEffect, useId, useRef } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { api } from '../utils/api'
import { useAuth } from '../contexts/AuthContext'
import { usePageTitle } from '../utils/usePageTitle'
import { excerpt } from '../utils/excerpt'
import { 
  Search, 
  Filter, 
  BookOpen, 
  Clock, 
  Trophy, 
  Target,
  Code,
  ChevronRight,
  ChevronDown,
  Users,
  Calendar,
  CheckCircle
} from 'lucide-react'

const WagtailExerciseListPage = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const { key: locationKey } = useLocation()
  const { isAuthenticated } = useAuth()
  
  usePageTitle('Exercises')
  const [exercises, setExercises] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const latestRequest = useRef(0)
  const fieldId = useId()
  // Takes focus when a button inside it goes away once pressed.
  const results = useRef(null)
  const [pagination, setPagination] = useState({})
  
  // The address holds the search and the filters. Only the text being typed is
  // kept here, until it is submitted.
  const currentSearch = searchParams.get('search') || ''
  const selectedDifficulty = searchParams.get('difficulty') || ''
  const selectedType = searchParams.get('type') || ''
  const selectedLanguage = searchParams.get('language') || ''
  const [searchQuery, setSearchQuery] = useState(currentSearch)
  // Every move, Back and Forward included, puts the address's search in the box.
  // The key changes even when the move lands on the same search. Set while
  // rendering, not in an effect, so the old text is never shown first.
  const [searchBoxKey, setSearchBoxKey] = useState(locationKey)
  if (searchBoxKey !== locationKey) {
    setSearchBoxKey(locationKey)
    setSearchQuery(currentSearch)
  }
  const [showFilters, setShowFilters] = useState(false)

  // Fetch exercises
  const fetchExercises = async () => {
    // Only the newest request may change the page: an older answer can arrive late.
    const request = ++latestRequest.current
    try {
      setLoading(true)
      setError(null)
      
      const { data } = await api.get('/wagtail/exercises/', {
        params: {
          page: searchParams.get('page') || '1',
          page_size: 12,
          search: currentSearch || undefined,
          difficulty: selectedDifficulty || undefined,
          type: selectedType || undefined,
          language: selectedLanguage || undefined
        }
      })
      if (request !== latestRequest.current) return
      setExercises(data.exercises || [])
      setPagination(data.pagination || {})
    } catch (err) {
      if (request !== latestRequest.current) return
      console.error('Failed to fetch exercises:', err)
      setError('Please try again later.')
    } finally {
      if (request === latestRequest.current) setLoading(false)
    }
  }

  // Initial load and search param changes
  useEffect(() => {
    fetchExercises()
  }, [searchParams])

  // Handle search
  const handleSearch = (e) => {
    e.preventDefault()
    updateSearchParams({ search: searchQuery.trim(), page: 1 })
  }

  // Update URL search parameters
  const updateSearchParams = (newParams) => {
    const params = new URLSearchParams(searchParams)
    
    Object.entries(newParams).forEach(([key, value]) => {
      if (value) {
        params.set(key, value)
      } else {
        params.delete(key)
      }
    })
    
    setSearchParams(params)
  }

  // Handle filter changes. Text typed but not yet submitted goes along, so that
  // choosing a filter does not throw it away.
  const handleFilterChange = (filterType, value) => {
    updateSearchParams({ search: searchQuery.trim(), [filterType]: value, page: 1 })
  }

  // Clear all filters
  const hasFilters = Boolean(currentSearch || selectedDifficulty || selectedType || selectedLanguage)

  const clearFilters = () => {
    setSearchParams({})
  }

  // Handle pagination
  const handlePageChange = (page) => {
    // The buttons stay while the next page loads, to keep keyboard focus. Until
    // then they still speak of the page before.
    if (loading) return
    updateSearchParams({ page })
  }

  // What a screen reader says when the list changes. "Loading" comes between two
  // results, so the same count is said again.
  const count = pagination.total_count ?? exercises.length
  const found = loading
    ? 'Loading exercises...'
    : error
    ? ''
    : `${count} ${count === 1 ? 'exercise' : 'exercises'} found.` +
      (pagination.total_pages > 1 ? ` Page ${pagination.current_page} of ${pagination.total_pages}.` : '')

  // Render exercise card
  const renderExerciseCard = (exercise) => (
    <Link
      key={exercise.id}
      to={`/exercises/${exercise.slug}`}
      className="group bg-panel rounded-2xl overflow-hidden border border-edge hover:border-edge-strong transition-colors duration-200"
    >
      <div className="p-6">
        {/* Exercise Type & Difficulty Badges */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 bg-info-wash text-accent rounded-full text-sm font-medium capitalize">
              {exercise.exercise_type.replace('_', ' ')}
            </span>
            <span className={`px-3 py-1 rounded-full text-sm font-medium ${
              exercise.difficulty === 'easy' ? 'bg-success-wash text-success' :
              exercise.difficulty === 'medium' ? 'bg-wash-strong text-strong' :
              'bg-danger-wash text-danger'
            }`}>
              {exercise.difficulty.charAt(0).toUpperCase() + exercise.difficulty.slice(1)}
            </span>
          </div>
          
          <div className={`p-2 rounded-lg ${
            exercise.difficulty === 'easy' ? 'bg-success-wash ' :
            exercise.difficulty === 'medium' ? 'bg-wash-strong ' :
            'bg-danger-wash '
          }`}>
            <Target className={`w-4 h-4 ${
              exercise.difficulty === 'easy' ? 'text-success ' :
              exercise.difficulty === 'medium' ? 'text-strong ' :
              'text-danger '
            }`} />
          </div>
        </div>

        {/* Title */}
        <h2 className="text-xl font-semibold text-strong mb-3 group-hover:text-accent transition-colors">
          {exercise.title}
        </h2>

        {/* Description */}
        <p className="text-muted mb-4 line-clamp-2">
          {excerpt(exercise.description)}
        </p>

        {/* Exercise Stats */}
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div className="text-center">
            <div className="flex items-center justify-center mb-1">
              <Trophy className="w-4 h-4 text-accent" />
            </div>
            <div className="text-sm font-semibold text-strong">
              {exercise.points}
            </div>
            <div className="text-xs text-muted">points</div>
          </div>
          
          <div className="text-center">
            <div className="flex items-center justify-center mb-1">
              <Code className="w-4 h-4 text-accent" />
            </div>
            <div className="text-sm font-semibold text-strong capitalize">
              {exercise.programming_language}
            </div>
            <div className="text-xs text-muted">language</div>
          </div>
        </div>

        {/* Context Information */}
        {(exercise.lesson_title || exercise.course_title) && (
          <div className="border-t border-edge pt-3 mt-4">
            <div className="flex items-center text-sm text-muted">
              <BookOpen className="w-3 h-3 mr-1" />
              {exercise.course_title && (
                <span>{exercise.course_title}</span>
              )}
              {exercise.lesson_title && exercise.course_title && <span className="mx-1">•</span>}
              {exercise.lesson_title && (
                <span>{exercise.lesson_title}</span>
              )}
            </div>
          </div>
        )}

        {/* Special indicators */}
        <div className="flex items-center justify-between mt-4">
          <div className="flex items-center space-x-2">
            {exercise.has_template && (
              <span className="inline-flex items-center px-2 py-1 bg-info-wash text-accent text-xs rounded-full">
                Fill-in-blank
              </span>
            )}
            {exercise.has_hints && (
              <span className="inline-flex items-center px-2 py-1 bg-wash text-default text-xs rounded-full">
                Hints available
              </span>
            )}
          </div>
          
          <ChevronRight className="w-5 h-5 text-muted group-hover:text-accent group-hover:translate-x-1 transition-all duration-200" />
        </div>
      </div>
    </Link>
  )

  // Render step-based exercise card
  const renderStepExerciseCard = (exercise) => (
    <Link
      key={exercise.id}
      to={`/step-exercises/${exercise.slug}`}
      className="group bg-panel rounded-2xl overflow-hidden border border-edge hover:border-edge-strong transition-colors duration-200"
    >
      <div className="p-6">
        {/* Step-based indicator */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 bg-info-wash text-accent rounded-full text-sm font-medium">
              Multi-step
            </span>
            <span className="px-3 py-1 bg-info-wash text-accent rounded-full text-sm font-medium">
              {exercise.step_count} steps
            </span>
            <span className={`px-3 py-1 rounded-full text-sm font-medium ${
              exercise.difficulty === 'easy' ? 'bg-success-wash text-success' :
              exercise.difficulty === 'medium' ? 'bg-wash-strong text-strong' :
              'bg-danger-wash text-danger'
            }`}>
              {exercise.difficulty.charAt(0).toUpperCase() + exercise.difficulty.slice(1)}
            </span>
          </div>
          
          <Users className="w-5 h-5 text-accent" />
        </div>

        {/* Title */}
        <h2 className="text-xl font-semibold text-strong mb-3 group-hover:text-accent transition-colors">
          {exercise.title}
        </h2>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div className="text-center">
            <div className="flex items-center justify-center mb-1">
              <Trophy className="w-4 h-4 text-accent" />
            </div>
            <div className="text-sm font-semibold text-strong">
              {exercise.points}
            </div>
            <div className="text-xs text-muted">total points</div>
          </div>
          
          <div className="text-center">
            <div className="flex items-center justify-center mb-1">
              <Clock className="w-4 h-4 text-accent" />
            </div>
            <div className="text-sm font-semibold text-strong">
              {exercise.estimated_time}m
            </div>
            <div className="text-xs text-muted">estimated</div>
          </div>
        </div>

        {/* Progressive indicator */}
        {exercise.require_sequential && (
          <div className="flex items-center text-sm text-accent mb-4">
            <CheckCircle className="w-4 h-4 mr-2" />
            <span>Sequential completion required</span>
          </div>
        )}

        {/* Context Information */}
        {(exercise.lesson_title || exercise.course_title) && (
          <div className="border-t border-edge pt-3 mt-4">
            <div className="flex items-center text-sm text-muted">
              <BookOpen className="w-3 h-3 mr-1" />
              {exercise.course_title && (
                <span>{exercise.course_title}</span>
              )}
              {exercise.lesson_title && exercise.course_title && <span className="mx-1">•</span>}
              {exercise.lesson_title && (
                <span>{exercise.lesson_title}</span>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end mt-4">
          <ChevronRight className="w-5 h-5 text-muted group-hover:text-accent group-hover:translate-x-1 transition-all duration-200" />
        </div>
      </div>
    </Link>
  )

  return (
    <div className="min-h-dvh bg-canvas">
      <div className="container-custom py-8">
        {/* Hero Section */}
        <div className="mb-8">
          <h1 className="text-4xl font-medium tracking-tight text-strong mb-3">
            Exercises
          </h1>
          <p className="text-lg text-default max-w-2xl">
            Lessons teach the idea. Exercises are where you use it until it sticks.
          </p>
        </div>

        {/* Search and Filters */}
        <div className="bg-panel rounded-2xl shadow-lg p-6 mb-8 border border-edge">
          <div className="flex flex-col lg:flex-row lg:items-center gap-4">
            {/* Search Bar */}
            <form onSubmit={handleSearch} className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted w-5 h-5" />
                <label htmlFor={`${fieldId}-search`} className="sr-only">
                  Search exercises
                </label>
                <input
                  id={`${fieldId}-search`}
                  type="text"
                  placeholder="Search exercises..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-lg border border-chip-edge bg-chip text-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus transition-colors"
                />
              </div>
            </form>

            {/* Filter Toggle */}
            <button
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              className="inline-flex items-center px-4 py-3 bg-chip border border-chip-edge text-strong rounded-lg hover:bg-wash-strong transition-colors"
            >
              <Filter className="w-5 h-5 mr-2" />
              Filters
              <ChevronDown className={`w-4 h-4 ml-2 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {/* Filters */}
          {showFilters && (
            <div className="mt-6 pt-6 border-t border-edge">
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
                <div>
                  <label htmlFor={`${fieldId}-difficulty`} className="block text-sm font-medium text-default mb-2">
                    Difficulty
                  </label>
                  <select
                    id={`${fieldId}-difficulty`}
                    value={selectedDifficulty}
                    onChange={(e) => handleFilterChange('difficulty', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-chip-edge bg-chip text-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <option value="">All levels</option>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>

                <div>
                  <label htmlFor={`${fieldId}-type`} className="block text-sm font-medium text-default mb-2">
                    Exercise Type
                  </label>
                  <select
                    id={`${fieldId}-type`}
                    value={selectedType}
                    onChange={(e) => handleFilterChange('type', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-chip-edge bg-chip text-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <option value="">All types</option>
                    <option value="coding">Coding Exercise</option>
                    <option value="fill_blank">Fill in the Blanks</option>
                    <option value="multiple_choice">Multiple Choice</option>
                    <option value="project">Project Exercise</option>
                  </select>
                </div>

                <div>
                  <label htmlFor={`${fieldId}-language`} className="block text-sm font-medium text-default mb-2">
                    Language
                  </label>
                  <select
                    id={`${fieldId}-language`}
                    value={selectedLanguage}
                    onChange={(e) => handleFilterChange('language', e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-chip-edge bg-chip text-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <option value="">All languages</option>
                    <option value="python">Python</option>
                    <option value="javascript">JavaScript</option>
                    <option value="html">HTML</option>
                    <option value="css">CSS</option>
                    <option value="sql">SQL</option>
                  </select>
                </div>

                <div className="flex items-end">
                  <button
                    onClick={clearFilters}
                    className="w-full px-4 py-2 bg-chip border border-chip-edge text-strong rounded-lg hover:bg-wash-strong transition-colors"
                  >
                    Clear Filters
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Always in the page, so a screen reader announces the text when it arrives */}
        <p role="status" className="sr-only">{found}</p>

        <section ref={results} tabIndex={-1} aria-label="Exercise results" aria-busy={loading} className="outline-none">
          {/* Loading State */}
          {loading && (
            <div className="text-center py-12">
              <div className="inline-flex items-center space-x-2">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent"></div>
                <span aria-hidden="true" className="text-muted">Loading exercises...</span>
              </div>
            </div>
          )}

          {/* Error State */}
          {error && (
            <div role="alert" className="text-center py-12">
              <div className="bg-danger-wash border border-edge-strong rounded-2xl p-8 max-w-md mx-auto">
                <h2 className="text-lg font-semibold text-danger mb-2">
                  Failed to load exercises
                </h2>
                <p className="text-danger mb-4">{error}</p>
                <button
                  onClick={() => {
                    results.current?.focus({ preventScroll: true })
                    fetchExercises()
                  }}
                  className="px-4 py-2 bg-go text-on-go rounded-lg hover:bg-go-hover transition-colors"
                >
                  Try Again
                </button>
              </div>
            </div>
          )}

          {/* Exercises Grid */}
          {!loading && !error && (
            <>
              {exercises.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {exercises.map((exercise) => (
                    exercise.type === 'step_based' 
                      ? renderStepExerciseCard(exercise)
                      : renderExerciseCard(exercise)
                  ))}
                </div>
              ) : (
                <div className="text-center py-12">
                  <BookOpen className="mx-auto h-16 w-16 text-muted mb-4" />
                  <h2 className="text-xl font-medium text-strong mb-2">
                    {hasFilters ? 'No exercises match' : 'No exercises yet'}
                  </h2>
                  {hasFilters ? (
                    <>
                      <p className="text-muted mb-4">
                        Try a different search, or clear the filters.
                      </p>
                      <button
                        onClick={() => {
                          results.current?.focus({ preventScroll: true })
                          clearFilters()
                        }}
                        className="px-4 py-2 bg-go text-on-go rounded-lg hover:bg-go-hover transition-colors"
                      >
                        Clear all filters
                      </button>
                    </>
                  ) : (
                    <p className="text-muted">
                      Lessons have practice built in.{' '}
                      <Link to="/courses" className="text-accent underline underline-offset-4">
                        See the courses
                      </Link>
                    </p>
                  )}
                </div>
              )}
            </>
          )}

          {/* Pagination: also while the next page loads, or the button pressed would drop keyboard focus */}
          {pagination.total_pages > 1 && (
            <nav aria-label="Exercise pages" className="mt-12 flex justify-center">
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => pagination.has_previous && handlePageChange(pagination.current_page - 1)}
                  // Not `disabled`, which would drop keyboard focus.
                  aria-disabled={!pagination.has_previous}
                  className="px-4 py-2 text-muted hover:text-strong aria-disabled:opacity-50 aria-disabled:cursor-not-allowed"
                >
                  Previous
                </button>

                {[...Array(pagination.total_pages)].map((_, i) => (
                  <button
                    key={i + 1}
                    onClick={() => handlePageChange(i + 1)}
                    aria-current={pagination.current_page === i + 1 ? 'page' : undefined}
                    className={`px-4 py-2 rounded-lg ${
                      pagination.current_page === i + 1
                        ? 'bg-go text-on-go'
                        : 'text-muted hover:bg-wash'
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}

                <button
                  onClick={() => pagination.has_next && handlePageChange(pagination.current_page + 1)}
                  aria-disabled={!pagination.has_next}
                  className="px-4 py-2 text-muted hover:text-strong aria-disabled:opacity-50 aria-disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </nav>
          )}
        </section>
      </div>
    </div>
  )
}

export default WagtailExerciseListPage