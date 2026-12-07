import { useEffect, useRef } from 'react'
import type { Framing, Gesture } from './avatarMachine'
import { type AvatarScene, createAvatarScene } from './avatarScene'
import type { Expression } from './faces'

export interface GestureRequest {
  name: Gesture
  /** Change this to play the same gesture again. */
  id: number
}

interface Props {
  expression: Expression
  gesture?: GestureRequest
  speaking: number
  paused: boolean
  /** Changing it builds the scene again. */
  framing?: Framing
  onReady: () => void
  onError: () => void
}

/** The live 3D robot. Loaded on demand: this file pulls in three.js. */
export default function TutorAvatarCanvas({
  expression,
  gesture,
  speaking,
  paused,
  framing = 'full',
  onReady,
  onError,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<AvatarScene | null>(null)
  // The scene is created once per framing. It reads the newest props when it is ready,
  // and the effects below pass on every later change.
  const latest = useRef({ expression, gesture, speaking, paused, onReady, onError })
  useEffect(() => {
    latest.current = { expression, gesture, speaking, paused, onReady, onError }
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
    createAvatarScene(canvas, framing)
      .then((scene) => {
        if (cancelled) {
          scene.dispose()
          return
        }
        sceneRef.current = scene
        scene.setExpression(latest.current.expression)
        scene.setSpeaking(latest.current.speaking)
        scene.setPaused(latest.current.paused)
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
  }, [framing])

  useEffect(() => {
    sceneRef.current?.setExpression(expression)
  }, [expression])

  useEffect(() => {
    sceneRef.current?.setSpeaking(speaking)
  }, [speaking])

  useEffect(() => {
    sceneRef.current?.setPaused(paused)
  }, [paused])

  const gestureName = gesture?.name
  const gestureId = gesture?.id
  useEffect(() => {
    if (gestureName !== undefined) sceneRef.current?.playGesture(gestureName)
  }, [gestureName, gestureId])

  return <div ref={hostRef} className="tutor-avatar__host" />
}
