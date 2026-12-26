import { useLayoutEffect, useRef, useState } from 'react'
import { Ellipsis, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import type { VoiceLine } from './lessonVoice'
import type { TutorVoice } from './useTutorVoice'

/** The line's words, with the ones that light up a part of the card marked while they do. */
function Words({ line, mark }: { line: VoiceLine; mark: number | null }) {
  const lit = mark === null ? undefined : line.marks[mark]
  if (!lit) return <p className="sp-said">{line.text}</p>
  return (
    <p className="sp-said">
      {line.text.slice(0, lit.start)}
      <mark>{line.text.slice(lit.start, lit.end)}</mark>
      {line.text.slice(lit.end)}
    </p>
  )
}

/**
 * The talking tutor beside the card: what he says, his buttons, and himself. On a
 * narrow screen, a strip under the header. `node` holds the robot, which moves here
 * from the footer (StepTutor.tsx). His words are announced only while he cannot be heard.
 */
export default function TutorColumn({ voice, name, node, asking, silent, onStrip, onAskPlace }: {
  voice: TutorVoice
  name: string
  node: HTMLElement
  /** The chat is open. In the wide column it takes the place of his words. */
  asking: boolean
  /** He has no words for this card: no buttons for them either. */
  silent: boolean
  /** Told whether he stands in the strip, where there is room for his head only. Keep it the same function. */
  onStrip: (strip: boolean) => void
  /** Given when there is a chat: gets the place for its button (TutorChat.tsx), used in the wide column. */
  onAskPlace?: (place: HTMLElement | null) => void
}) {
  const { line, mark, blocked, sound, still } = voice
  const [more, setMore] = useState(false)
  const column = useRef<HTMLElement>(null)
  const stand = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    stand.current?.appendChild(node)
    return () => node.remove()
  }, [node])
  // What is scrolled to on the card must stop below the strip, whose height goes with his
  // words. The wide column has no height of its own, so there this is 0.
  useLayoutEffect(() => {
    const element = column.current
    const player = element?.closest<HTMLElement>('.sp-player')
    if (!element || !player) return
    const measure = (): void => {
      const height = Math.round(element.getBoundingClientRect().height)
      player.style.setProperty('--sp-strip-h', `${height}px`)
      onStrip(height > 0)
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(element)
    return () => {
      observer?.disconnect()
      player.style.removeProperty('--sp-strip-h')
    }
  }, [onStrip])

  return (
    <aside ref={column} className={`sp-column${asking ? ' is-asking' : ''}`} aria-label={`${name}, your tutor`}>
      <div className="sp-column-in">
        <div className={`sp-bubble${line ? '' : ' sp-bubble-empty'}`}>
          {line && <Words line={line} mark={mark} />}
          {/* A copy of its own: the words above change again and again as parts of them light up.
              Off while the chat is open, which reads its own words out. */}
          <p className="sr-only sp-said-aloud" aria-live={asking ? 'off' : 'polite'}>
            {!sound || blocked ? line?.text : null}
          </p>
          <div className={`sp-voice-buttons${silent ? ' is-silent' : more ? ' is-more' : ''}`}>
            {silent ? null : blocked ? (
              <button type="button" className="sp-voice-play" onClick={voice.again}>
                <Play aria-hidden />
                <span>Hear {name}</span>
              </button>
            ) : (
              <button type="button" aria-label="Sound" aria-pressed={sound} title={sound ? 'Turn the sound off' : 'Turn the sound on'} onClick={() => voice.setSound(!sound)}>
                {sound ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
              </button>
            )}
            {/* On a narrow screen the next two stand behind this one. */}
            {!silent && (
              <button type="button" className="sp-voice-more" aria-label="More" aria-expanded={more} title="More" onClick={() => setMore(!more)}>
                <Ellipsis aria-hidden />
              </button>
            )}
            {!blocked && !silent && (
              <button type="button" className="sp-voice-extra" aria-label="Say it again" title="Say it again" disabled={!line} onClick={voice.again}>
                <RotateCcw aria-hidden />
              </button>
            )}
            <button type="button" className="sp-voice-extra sp-voice-still" aria-label="Hold still" aria-pressed={still} title={still ? 'Let him move' : 'Hold still'} onClick={() => voice.setStill(!still)}>
              {still ? <Play aria-hidden /> : <Pause aria-hidden />}
            </button>
            {onAskPlace && <span ref={onAskPlace} className="sp-ask-place" data-tour="tutor" />}
          </div>
        </div>
        <div ref={stand} className="sp-column-stand" />
      </div>
    </aside>
  )
}
