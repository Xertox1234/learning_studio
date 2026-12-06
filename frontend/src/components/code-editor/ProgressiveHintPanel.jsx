import React, { useState, useEffect, useCallback } from 'react'
import { ChevronRight, Lightbulb, Clock, Eye, CheckCircle } from 'lucide-react'
import { sanitizeHTML } from '../../utils/sanitize'

const ProgressiveHintPanel = ({
  exerciseData,
  currentAnswers = {},
  startTime,
  wrongAttempts = 0,
  onHintRequested = () => {}
}) => {
  const [currentHintLevel, setCurrentHintLevel] = useState(0)
  const [hintsRevealed, setHintsRevealed] = useState([])
  const [autoHintTriggered, setAutoHintTriggered] = useState(false)
  const [timeSpent, setTimeSpent] = useState(0)
  // A caller that keeps no clock of its own is timed from when the panel appears.
  const [mountTime] = useState(() => Date.now())
  const startedAt = startTime ?? mountTime

  // Internal timer for tracking time (doesn't affect parent component)
  useEffect(() => {
    // Calculate initial elapsed time
    const initialElapsed = Math.floor((Date.now() - startedAt) / 1000)
    setTimeSpent(initialElapsed)

    // Update every second
    const timer = setInterval(() => {
      const newElapsed = Math.floor((Date.now() - startedAt) / 1000)
      setTimeSpent(newElapsed)
    }, 1000)

    return () => clearInterval(timer)
  }, [startedAt])

  // Progressive hint structure - each exercise should define these levels
  const getProgressiveHints = () => {
    const hints = exerciseData?.progressiveHints || exerciseData?.hints || []
    
    // If exercise doesn't have progressive hints, create them from regular hints
    if (!exerciseData?.progressiveHints && hints.length > 0) {
      return [
        {
          level: 1,
          type: 'conceptual',
          title: 'Think About It',
          content: hints[0] || 'Break this problem down into smaller steps.',
          triggerTime: 30, // 30 seconds
          triggerAttempts: 0
        },
        {
          level: 2, 
          type: 'approach',
          title: 'Approach Hint',
          content: hints[1] || 'Consider what operation or method you need to use.',
          triggerTime: 90, // 1.5 minutes
          triggerAttempts: 2
        },
        {
          level: 3,
          type: 'structure', 
          title: 'Code Structure',
          content: hints[2] || 'Think about the syntax and structure needed.',
          triggerTime: 180, // 3 minutes
          triggerAttempts: 3
        },
        {
          level: 4,
          type: 'near-solution',
          title: 'Almost There',
          content: 'You\'re close! Check the specific values you\'re using.',
          triggerTime: 300, // 5 minutes
          triggerAttempts: 5
        },
        {
          level: 5,
          type: 'solution',
          title: 'Complete Solution',
          content: 'Here\'s the complete solution with explanation.',
          triggerTime: 420, // 7 minutes
          triggerAttempts: 7
        }
      ]
    }
    
    return hints
  }

  const progressiveHints = getProgressiveHints()
  const maxHintLevel = progressiveHints.length

  // Memoize handleRevealHint to prevent unnecessary effect re-runs
  const handleRevealHint = useCallback((level) => {
    const hint = progressiveHints.find(h => h.level === level)
    if (hint && !hintsRevealed.includes(level)) {
      setHintsRevealed([...hintsRevealed, level])
      setCurrentHintLevel(Math.max(currentHintLevel, level))
      onHintRequested(hint)
    }
  }, [progressiveHints, hintsRevealed, currentHintLevel, onHintRequested])

  // Auto-trigger hints based on time and attempts
  useEffect(() => {
    if (autoHintTriggered || progressiveHints.length === 0) return

    const currentHint = progressiveHints[currentHintLevel]
    if (!currentHint) return

    const shouldTrigger = (
      (timeSpent >= currentHint.triggerTime) ||
      (wrongAttempts >= currentHint.triggerAttempts)
    ) && !hintsRevealed.includes(currentHint.level)

    if (shouldTrigger) {
      setAutoHintTriggered(true)
      // Auto-reveal first hint, but let user control the rest
      if (currentHintLevel === 0) {
        handleRevealHint(currentHint.level)
      }
    }
  }, [timeSpent, wrongAttempts, currentHintLevel, hintsRevealed, autoHintTriggered, progressiveHints, handleRevealHint])

  const getNextHintLevel = () => {
    const revealedLevels = hintsRevealed.length
    return Math.min(revealedLevels + 1, maxHintLevel)
  }

  const canRequestNextHint = () => {
    return hintsRevealed.length < maxHintLevel
  }

  const getHintIcon = (type) => {
    switch (type) {
      case 'conceptual': return <Lightbulb className="w-4 h-4 text-accent" />
      case 'approach': return <ChevronRight className="w-4 h-4 text-accent" />
      case 'structure': return <Eye className="w-4 h-4 text-accent" />
      case 'near-solution': return <Clock className="w-4 h-4 text-accent" />
      case 'solution': return <CheckCircle className="w-4 h-4 text-success" />
      default: return <Lightbulb className="w-4 h-4 text-muted" />
    }
  }

  if (!progressiveHints || progressiveHints.length === 0) {
    return null
  }

  return (
    <div className="progressive-hints bg-info-wash p-4 rounded-lg border border-edge">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <Lightbulb className="w-5 h-5 text-accent" />
          <h4 className="text-lg font-semibold text-accent">
            Smart Hints
          </h4>
        </div>
        
        {/* Progress indicator */}
        <div className="flex items-center space-x-2 text-sm text-accent">
          <span>Level {hintsRevealed.length}/{maxHintLevel}</span>
          <div className="w-20 h-2 bg-wash-strong rounded-full overflow-hidden">
            <div 
              className="h-full bg-go transition-all duration-500"
              style={{ width: `${(hintsRevealed.length / maxHintLevel) * 100}%` }}
            />
          </div>
        </div>
      </div>

      {/* Revealed hints */}
      <div className="space-y-3 mb-4">
        {progressiveHints
          .filter(hint => hintsRevealed.includes(hint.level))
          .map((hint, index) => (
            <div 
              key={hint.level}
              className="hint-card bg-panel p-3 rounded-lg border border-edge shadow-xs animate-in slide-in-from-right duration-300"
              style={{ animationDelay: `${index * 100}ms` }}
            >
              <div className="flex items-start space-x-3">
                <div className="shrink-0 mt-0.5">
                  {getHintIcon(hint.type)}
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <h5 className="text-sm font-medium text-strong">
                      {hint.title}
                    </h5>
                    <span className="text-xs text-muted">
                      Level {hint.level}
                    </span>
                  </div>
                  {hint.plain ? (
                    // Plain text: shown as written, line breaks kept.
                    <p className="text-sm text-default whitespace-pre-line">
                      {hint.content}
                    </p>
                  ) : (
                    <div
                      className="text-sm text-default prose prose-sm max-w-none"
                      dangerouslySetInnerHTML={{ __html: sanitizeHTML(hint.content, { mode: 'rich' }) }}
                    />
                  )}
                  
                  {/* Show solution for level 5 */}
                  {hint.level === 5 && exerciseData?.solutions && (
                    <div className="mt-2 p-2 bg-wash rounded-sm border">
                      <p className="text-xs font-medium text-muted mb-1">
                        Complete Solution:
                      </p>
                      {Object.entries(exerciseData.solutions).map(([blankId, solution]) => (
                        <div key={blankId} className="text-xs text-default">
                          <span className="font-mono text-accent">
                            BLANK_{blankId}
                          </span>
                          {' = '}
                          <span className="font-mono text-success">
                            {solution}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
      </div>

      {/* Next hint button */}
      {canRequestNextHint() && (
        <div className="flex justify-center">
          <button
            onClick={() => handleRevealHint(getNextHintLevel())}
            className="px-4 py-2 bg-go text-on-go rounded-lg hover:bg-go-hover transition-all duration-200 flex items-center space-x-2 shadow-lg hover:shadow-xl"
          >
            <Lightbulb className="w-4 h-4" />
            <span>Get Next Hint (Level {getNextHintLevel()})</span>
          </button>
        </div>
      )}

      {/* Auto-hint indicator */}
      {!autoHintTriggered && hintsRevealed.length === 0 && progressiveHints[0] && (
        <div className="mt-3 text-xs text-center text-muted">
          {timeSpent < progressiveHints[0].triggerTime ? (
            <>Automatic hint in {progressiveHints[0].triggerTime - timeSpent} seconds</>
          ) : wrongAttempts < progressiveHints[0].triggerAttempts ? (
            <>Automatic hint after {progressiveHints[0].triggerAttempts - wrongAttempts} more attempts</>
          ) : null}
        </div>
      )}
    </div>
  )
}

export default ProgressiveHintPanel