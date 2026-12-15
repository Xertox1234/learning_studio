import { useEffect, useRef } from 'react'
import { type Framing, gazeToward } from './avatarMachine'
import { type AvatarScene, createAvatarScene } from './avatarScene'
import type { AnyGesture, Character } from './characters'
import type { Expression } from './faces'

export interface GestureRequest {
  /** A gesture the character has no clip for plays its nearest one. */
  name: AnyGesture
  /** Change this to play the same gesture again. */
  id: number
}

interface Props {
  expression: Expression
  gesture?: GestureRequest
  speaking: number
  paused: boolean
  /** The eyes turn toward the mouse or finger, wherever it is on the page. */
  followPointer?: boolean
  /** Changing either of these builds the scene again. */
  framing?: Framing
  character?: Character
  /** Overrides the character's glow strength. */
  glow?: number
  /** Told the character's own glow strength once it is ready (undefined: no glow). */
  onGlow?: (strength: number | undefined) => void
  onReady: () => void
  onError: () => void
}

/** The live 3D robot. Loaded on demand: this file pulls in three.js. */
export default function TutorAvatarCanvas({
  expression,
  gesture,
  speaking,
  paused,
  followPointer = false,
  framing = 'full',
  character = 'robot',
  glow,
  onGlow,
  onReady,
  onError,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<AvatarScene | null>(null)
  // The scene is created once per framing and character. It reads the newest props when it is ready,
  // and the effects below pass on every later change.
  const latest = useRef({ expression, gesture, speaking, paused, glow, onGlow, onReady, onError })
  useEffect(() => {
    latest.current = { expression, gesture, speaking, paused, glow, onGlow, onReady, onError }
  })

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    // Each scene gets a canvas of its own. Releasing a scene gives up its
    // graphics context, which must not be one a newer scene is drawing on.
    const canvas = document.createElement('canvas')
    canvas.className = 'tutor-avatar__canvas'
    canvas.setAttribute('aria-hidden', 'true')
    host.appendChild(canvas)
    let cancelled = false
    createAvatarScene(canvas, framing, character)
      .then((scene) => {
        if (cancelled) {
          scene.dispose()
          return
        }
        sceneRef.current = scene
        scene.setExpression(latest.current.expression)
        scene.setSpeaking(latest.current.speaking)
        scene.setPaused(latest.current.paused)
        latest.current.onGlow?.(scene.glow)
        if (latest.current.glow !== undefined) scene.setGlow(latest.current.glow)
        // A gesture asked for while the model was loading plays now.
        if (latest.current.gesture) scene.playGesture(latest.current.gesture.name)
        latest.current.onReady()
      })
      .catch(() => {
        if (!cancelled) latest.current.onError()
      })
    return () => {
      cancelled = true
      sceneRef.current?.dispose()
      sceneRef.current = null
      canvas.remove()
    }
  }, [framing, character])

  useEffect(() => {
    sceneRef.current?.setExpression(expression)
  }, [expression])

  useEffect(() => {
    sceneRef.current?.setSpeaking(speaking)
  }, [speaking])

  useEffect(() => {
    sceneRef.current?.setPaused(paused)
  }, [paused])

  useEffect(() => {
    const scene = sceneRef.current
    if (scene) scene.setGlow(glow ?? scene.glow ?? 0)
  }, [glow])

  useEffect(() => {
    if (!followPointer) return
    const look = (event: PointerEvent): void => {
      const host = hostRef.current
      if (!host) return
      const [x, y] = gazeToward(host.getBoundingClientRect(), event.clientX, event.clientY)
      sceneRef.current?.setGaze(x, y)
    }
    const lookAhead = (): void => sceneRef.current?.setGaze(0, 0)
    window.addEventListener('pointermove', look, { passive: true })
    // The pointer left the page: look straight ahead again.
    document.documentElement.addEventListener('pointerleave', lookAhead)
    return () => {
      window.removeEventListener('pointermove', look)
      document.documentElement.removeEventListener('pointerleave', lookAhead)
      lookAhead()
    }
  }, [followPointer])

  const gestureName = gesture?.name
  const gestureId = gesture?.id
  useEffect(() => {
    if (gestureName !== undefined) sceneRef.current?.playGesture(gestureName)
  }, [gestureName, gestureId])

  return <div ref={hostRef} className="tutor-avatar__host" />
}
