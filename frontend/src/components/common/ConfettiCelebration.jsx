import React, { useState, useEffect, useRef } from 'react'
import ConfettiExplosion from 'react-confetti-explosion'
import { Trophy, Award, CheckCircle } from 'lucide-react'

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * ConfettiCelebration - Celebratory component with confetti animation
 * Used for course completion, quiz success, and other achievements
 *
 * Keep it in the page and switch `isVisible`: its live region must be there
 * before its text for a screen reader to say it. It never takes focus. With
 * `autoHide` it owns the closing timer, and calls `onComplete` once, when it
 * closes; `onComplete` need not be a stable function. When the visitor asks for
 * less motion there is no burst, only the pop-up.
 */
const ConfettiCelebration = ({
  isVisible = false,
  onComplete,
  title = "Congratulations!",
  message = "You've completed the course successfully!",
  type = "course", // course, quiz, lesson, exercise, achievement
  autoHide = true,
  autoHideDelay = 5000,
  onWatchFilm = undefined, // given, a "Watch the film" button that calls it
  className = ""
}) => {
  const [showConfetti, setShowConfetti] = useState(false)
  const [showModal, setShowModal] = useState(false)

  const [reducedMotion, setReducedMotion] = useState(false)
  const onCompleteRef = useRef(onComplete)
  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  // "Continue Learning" reports back a moment after it closes the pop-up.
  const continueTimer = useRef(null)
  useEffect(() => () => clearTimeout(continueTimer.current), [])

  // Start celebration when component becomes visible
  useEffect(() => {
    if (!isVisible) return
    const lessMotion = prefersReducedMotion()
    setReducedMotion(lessMotion)
    setShowConfetti(!lessMotion)
    setShowModal(true)
  }, [isVisible])

  // Closes by itself, or earlier with Escape or a click beside the pop-up.
  const close = () => {
    setShowModal(false)
    onCompleteRef.current?.()
  }
  const closesByItself = isVisible && showModal && autoHide
  useEffect(() => {
    if (!closesByItself) return
    const timer = setTimeout(close, autoHideDelay)
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      // This Escape is for the pop-up alone, not also for an open tutor chat.
      event.preventDefault()
      close()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [closesByItself, autoHideDelay])

  // Handle confetti completion
  const handleConfettiComplete = () => {
    setShowConfetti(false)
  }

  // Get celebration icon based on type
  const getCelebrationIcon = () => {
    switch (type) {
      case 'course':
        return <Trophy className="h-16 w-16 text-syntax-number" />
      case 'quiz':
        return <Award className="h-16 w-16 text-accent" />
      case 'lesson':
        return <CheckCircle className="h-16 w-16 text-success" />
      default:
        return <Trophy className="h-16 w-16 text-syntax-number" />
    }
  }

  // Get celebration colors based on type. The palette is read from the theme
  // roles when the burst is drawn, so it follows Light, Dark and Ultra Dark.
  const getConfettiProps = () => {
    const root = getComputedStyle(document.documentElement)
    const role = (name) => root.getPropertyValue(`--t-${name}`).trim()
    const accent = role('accent')
    const success = role('ok')
    const go = role('go')
    const gold = role('syntax-number')
    switch (type) {
      case 'course':
        return {
          particleCount: 200,
          spread: 180,
          colors: [gold, accent, success, go],
          duration: 3000,
        }
      case 'quiz':
        return {
          particleCount: 150,
          spread: 160,
          colors: [go, accent, success, gold],
          duration: 2500,
        }
      case 'lesson':
        return {
          particleCount: 100,
          spread: 120,
          colors: [success, accent, go],
          duration: 2000,
        }
      default:
        return {
          particleCount: 200,
          spread: 180,
          colors: [gold, accent, success, go],
          duration: 3000,
        }
    }
  }

  return (
    <div className={`confetti-celebration ${className}`} aria-live={autoHide ? 'polite' : undefined}>
      {/* Confetti Animation */}
      {isVisible && showConfetti && (
        <div className="fixed inset-0 pointer-events-none z-50 flex items-center justify-center">
          <ConfettiExplosion
            {...getConfettiProps()}
            onComplete={handleConfettiComplete}
          />
        </div>
      )}

      {/* Celebration Modal */}
      {isVisible && showModal && (
        <div className="fixed inset-0 z-40 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4 text-center">
            {/* Background overlay */}
            <div 
              className={`fixed inset-0 transition-opacity duration-300 ${
                showModal ? 'opacity-75' : 'opacity-0'
              } bg-footer`}
              // The press would take keyboard focus from the page behind.
              onMouseDown={(event) => autoHide && event.preventDefault()}
              onClick={() => (autoHide ? close() : setShowModal(false))}
            />
            
            {/* Modal panel */}
            <div className={`relative transform overflow-hidden rounded-2xl shadow-2xl transition-all duration-500 ${
              showModal ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
            } bg-panel-raised border border-edge-strong px-8 py-10 text-center max-w-md w-full mx-4`}>
              
              {/* Celebration Icon */}
              <div className="mb-6 flex justify-center motion-safe:animate-bounce">
                {getCelebrationIcon()}
              </div>

              {/* Title */}
              <h2 className="text-3xl font-bold mb-4 text-strong">
                {title}
              </h2>

              {/* Message */}
              <p className="text-lg mb-8 leading-relaxed text-default">
                {message}
              </p>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                {!autoHide && (
                  <button
                    onClick={() => {
                      setShowModal(false)
                      continueTimer.current = setTimeout(() => onCompleteRef.current?.(), 300)
                    }}
                    className={`px-6 py-3 rounded-lg font-medium transition-all duration-200 bg-go hover:bg-go-hover active:bg-go-press text-on-go transform hover:scale-105 shadow-lg hover:shadow-xl`}
                  >
                    Continue Learning
                  </button>
                )}

                {onWatchFilm && (
                  <button
                    type="button"
                    onClick={onWatchFilm}
                    className="px-6 py-3 rounded-lg font-medium transition-all duration-200 bg-wash hover:bg-wash-strong text-strong border border-chip-edge transform hover:scale-105 shadow-lg hover:shadow-xl"
                  >
                    Watch the film
                  </button>
                )}

                {type === 'course' && (
                  <button
                    onClick={() => {
                      // Could trigger certificate download or sharing
                      console.log('Certificate action triggered')
                    }}
                    className={`px-6 py-3 rounded-lg font-medium transition-all duration-200 bg-wash hover:bg-wash-strong text-strong border border-chip-edge transform hover:scale-105 shadow-lg hover:shadow-xl`}
                  >
                    View Certificate
                  </button>
                )}
              </div>

              {/* Progress indicator for auto-hide */}
              {autoHide && (
                <div className="mt-6">
                  <div className="w-full h-1 rounded-full overflow-hidden bg-wash-strong">
                    <div 
                      className="h-full bg-go motion-safe:animate-pulse"
                      style={reducedMotion ? undefined : { animation: `shrink ${autoHideDelay}ms linear` }}
                    />
                  </div>
                  <p className="text-xs mt-2 text-muted">
                    This will close automatically...
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {isVisible && (
        <style>{`
          @keyframes shrink {
            from { width: 100%; }
            to { width: 0%; }
          }
        `}</style>
      )}
    </div>
  )
}

export default ConfettiCelebration
