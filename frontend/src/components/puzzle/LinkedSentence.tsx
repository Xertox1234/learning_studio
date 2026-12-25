import { useEffect, useState } from 'react'
import type { Sentence } from './pageSentence'

/** How long the learner must have stopped typing or picking before the sentence is read out. */
export const SPEAK_AFTER_MS = 900

interface Props {
  sentence: Sentence | null
  /** The same for a screen reader, with the element's name after a pick. */
  spoken: string
}

/** What the selected element does now: on screen at once, read out when things have settled. */
export default function LinkedSentence({ sentence, spoken }: Props) {
  const [said, setSaid] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => setSaid(spoken), SPEAK_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [spoken])

  return (
    <div className="pz-say">
      <p>
        {sentence?.map((part, i) => (typeof part === 'string' ? part : <code key={i}>{part.code}</code>))}
      </p>
      <span className="pz-say-aloud" role="status">
        {said}
      </span>
    </div>
  )
}
