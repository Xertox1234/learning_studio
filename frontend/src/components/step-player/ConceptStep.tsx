import { useMemo } from 'react'
import { conceptFrameSrc } from './conceptFrame'
import StepFooter, { type Primary } from './StepFooter'

export interface ConceptValue {
  title?: string
  intro?: string
  /** The lesson's frame address, `/concept-frame/<slug>/?v=…`; '' once the lesson is deleted. */
  src?: string
  /** The narration, one line per step. */
  transcript?: string[]
}

/**
 * A Visualize explainer in a sandboxed frame. The frame's own page is served
 * with `sandbox allow-scripts` (apps/blog/views.py), and the iframe says the
 * same: no same-origin, so the lesson cannot reach the learner's session.
 * No points: the card is passed like a reading card.
 */
export default function ConceptStep({
  value,
  isDark,
  onNext,
}: {
  value: ConceptValue
  isDark: boolean
  onNext: () => void
}) {
  const primary: Primary = useMemo(() => ({ label: 'Continue', enabled: true, run: onNext }), [onNext])
  const title = value.title?.trim() || 'Explainer'
  const transcript = (value.transcript ?? []).filter((line) => line.trim() !== '')
  // The theme is read once, when the card opens: a reload on a theme change would restart the lesson.
  const src = useMemo(() => conceptFrameSrc(value.src, isDark), [value.src]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <section className="sp-card sp-concept">
        {/* The lesson draws its own title; this one names the card for screen readers. */}
        <h2 className="sr-only">{title}</h2>
        {value.intro ? <p className="sp-concept-intro">{value.intro}</p> : null}
        {src ? (
          <div className="sp-concept-frame">
            <iframe
              src={src}
              title={`${title}: animated explainer`}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              loading="lazy"
            />
          </div>
        ) : (
          <p className="sp-notice" role="note">
            This explainer can't be shown right now.
          </p>
        )}
        {transcript.length > 0 ? (
          <details className="sp-concept-transcript">
            <summary>Read the transcript</summary>
            <ol>
              {transcript.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
          </details>
        ) : null}
      </section>
      <StepFooter status="reading" explanation={null} primary={primary} />
    </>
  )
}
