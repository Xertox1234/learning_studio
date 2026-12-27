import { useEffect, useState, type RefObject } from 'react'
import { prefersReducedMotion, savesData } from '../../utils/playback'

/**
 * Starts a film by itself, or says it needs a press.
 *
 * 'polite': not when the learner asked for less motion or to save data.
 * 'asked': the learner just pressed a button to watch it, so whatever they set.
 */
export function useFilmStart(film: RefObject<HTMLVideoElement | null>, start: 'polite' | 'asked') {
  const [startsItself] = useState(() => start === 'asked' || !(prefersReducedMotion() || savesData()))
  const [needsPress, setNeedsPress] = useState(!startsItself)

  // Run straight after the press that brought the film, so the browser allows its sound.
  useEffect(() => {
    if (!startsItself) return
    film.current?.play()?.catch((error: unknown) => {
      // Refused. An AbortError only means the film was stopped or taken off the page first.
      if (error instanceof DOMException && error.name === 'NotAllowedError') setNeedsPress(true)
    })
  }, [film, startsItself])

  const play = () => {
    // The button goes once the film plays; focus moves to the film's own controls.
    film.current?.focus()
    film.current?.play()?.catch(() => {})
  }

  return { startsItself, needsPress, setNeedsPress, play }
}
