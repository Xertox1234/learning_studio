import { useEffect, useRef } from 'react'
import type { Gesture } from './avatarMachine'
import { type AvatarScene, createAvatarScene } from './avatarScene'
import type { Expression } from './visorPresets'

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
  onReady: () => void
  onError: () => void
}

/** The live 3D robot. Loaded on demand: this file pulls in three.js. */
export default function TutorAvatarCanvas({ expression, gesture, speaking, paused, onReady, onError }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<AvatarScene | null>(null)
  // The scene is created once. It reads the newest props when it is ready,
  // and the effects below pass on every later change.
  const latest = useRef({ expression, speaking, paused, onReady, onError })
  useEffect(() => {
    latest.current = { expression, speaking, paused, onReady, onError }
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let cancelled = false
    createAvatarScene(canvas)
      .then((scene) => {
        if (cancelled) {
          scene.dispose()
          return
        }
        sceneRef.current = scene
        scene.setExpression(latest.current.expression)
        scene.setSpeaking(latest.current.speaking)
        scene.setPaused(latest.current.paused)
        latest.current.onReady()
      })
      .catch(() => {
        if (!cancelled) latest.current.onError()
      })
    return () => {
      cancelled = true
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [])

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

  return <canvas ref={canvasRef} className="tutor-avatar__canvas" aria-hidden="true" />
}
