import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import floaterPortraitUrl from '@/assets/tutor/floater-portrait.webp'
import joePortraitUrl from '@/assets/tutor/joe-portrait.webp'
import orbPortraitUrl from '@/assets/tutor/orb-portrait.webp'
import robotPortraitUrl from '@/assets/tutor/robot-portrait.webp'
import shardPortraitUrl from '@/assets/tutor/shard-portrait.webp'
import { chooseMode, type Framing } from './avatarMachine'
import { type Character, CHARACTER_SPECS } from './characters'
import { hasWebGL } from './webglProbe'
import type { GestureRequest } from './TutorAvatarCanvas'
import type { Expression } from './faces'
import './tutor-avatar.css'

const TutorAvatarCanvas = lazy(() => import('./TutorAvatarCanvas'))

const PORTRAITS: Record<Character, string> = {
  robot: robotPortraitUrl,
  floater: floaterPortraitUrl,
  orb: orbPortraitUrl,
  shard: shardPortraitUrl,
  joe: joePortraitUrl,
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION).matches
}

interface Props {
  expression?: Expression
  /** Plays a gesture once. Give a new `id` to play the same one again. */
  gesture?: GestureRequest
  /** 0 to 1: how strongly the visor pulses while the tutor "speaks". */
  speaking?: number
  /** Which robot to draw. */
  character?: Character
  /** What a screen reader announces for the picture; each character has its own by default. */
  label?: string
  /** `bust` shows head and chest, for small spots. */
  framing?: Framing
  /** Holds the live robot still, as it stands. */
  paused?: boolean
  /** The live robot's eyes follow the mouse or finger around the page. */
  followPointer?: boolean
  /** Overrides the character's glow strength (the test bench's slider). */
  glow?: number
  /** Told the live character's own glow strength when it is ready (undefined: no glow). */
  onGlow?: (strength: number | undefined) => void
  className?: string
}

/**
 * The tutor robot. It shows a still portrait at once, then swaps in the live
 * 3D robot when that has loaded. Learners who ask for reduced motion, and
 * browsers without WebGL, keep the portrait.
 */
export default function TutorAvatar({
  expression = 'neutral',
  gesture,
  speaking = 0,
  character = 'robot',
  label = CHARACTER_SPECS[character].label,
  framing = 'full',
  paused = false,
  followPointer = false,
  glow,
  onGlow,
  className,
}: Props) {
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion)
  const [webgl, setWebgl] = useState(hasWebGL)
  const [ready, setReady] = useState(false)
  // The robot that was ready is gone when the character changes; the next one loads afresh.
  const [readyCharacter, setReadyCharacter] = useState(character)
  if (readyCharacter !== character) {
    setReadyCharacter(character)
    setReady(false)
    // One character's model failing to load says nothing about the next one's.
    setWebgl(hasWebGL())
  }
  const [onScreen, setOnScreen] = useState(true)
  const [tabVisible, setTabVisible] = useState(() => document.visibilityState !== 'hidden')
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia(REDUCED_MOTION)
    const update = (): void => setReducedMotion(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const update = (): void => setTabVisible(document.visibilityState !== 'hidden')
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  useEffect(() => {
    const root = rootRef.current
    if (!root || typeof IntersectionObserver !== 'function') return
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting))
    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  const mode = chooseMode({ reducedMotion, webgl })
  const live = mode === 'live'
  // A robot that was ready before live mode ended is gone; the next one loads afresh.
  const [readyFor, setReadyFor] = useState(live)
  if (readyFor !== live) {
    setReadyFor(live)
    if (!live) setReady(false)
  }
  const showPortrait = !live || !ready

  return (
    <div
      ref={rootRef}
      className={['tutor-avatar', className].filter(Boolean).join(' ')}
      role="img"
      aria-label={label}
      data-mode={mode}
      data-framing={framing}
      data-character={character}
    >
      <img
        className="tutor-avatar__portrait"
        src={PORTRAITS[character]}
        alt=""
        aria-hidden="true"
        data-hidden={showPortrait ? undefined : 'true'}
      />
      {live && (
        <Suspense fallback={null}>
          <div className="tutor-avatar__live" data-ready={ready ? 'true' : undefined}>
            <TutorAvatarCanvas
              expression={expression}
              gesture={gesture}
              speaking={speaking}
              paused={paused || !onScreen || !tabVisible}
              followPointer={followPointer && onScreen && tabVisible}
              framing={framing}
              character={character}
              glow={glow}
              onGlow={onGlow}
              onReady={() => setReady(true)}
              onError={() => {
                setReady(false)
                setWebgl(false)
              }}
            />
          </div>
        </Suspense>
      )}
    </div>
  )
}
