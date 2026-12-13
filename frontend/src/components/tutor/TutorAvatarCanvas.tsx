import { useEffect, useRef } from 'react'
import { type Framing, gazeReach, gazeToward } from './avatarMachine'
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
  /**
   * The character attends to the learner: its eyes, and a little after them its
   * body, turn toward the mouse or finger, and toward what the learner types in.
   */
  followPointer?: boolean
  /**
   * Where the character looks when nothing else has its attention, e.g. the
   * lesson it stands beside. Without it, it looks straight ahead.
   */
  restAt?: () => DOMRect | null | undefined
  /** Changing either of these builds the scene again. */
  framing?: Framing
  character?: Character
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
  restAt,
  framing = 'full',
  character = 'robot',
  onReady,
  onError,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<AvatarScene | null>(null)
  // The scene is created once per framing and character. It reads the newest props when it is ready,
  // and the effects below pass on every later change.
  const latest = useRef({ expression, gesture, speaking, paused, restAt, onReady, onError })
  useEffect(() => {
    latest.current = { expression, gesture, speaking, paused, restAt, onReady, onError }
  })
  // Set while the character follows the learner: turns it to where it rests.
  const restRef = useRef<(() => void) | null>(null)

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
        // A gesture asked for while the model was loading plays now.
        if (latest.current.gesture) scene.playGesture(latest.current.gesture.name)
        restRef.current?.()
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
    if (!followPointer) return
    const lookAt = (pointX: number, pointY: number): void => {
      const host = hostRef.current
      if (!host) return
      const box = host.getBoundingClientRect()
      const reach = gazeReach(box.height, window.innerWidth, window.innerHeight)
      const [x, y] = gazeToward(box, pointX, pointY, reach)
      sceneRef.current?.setGaze(x, y)
    }
    const lookAhead = (): void => sceneRef.current?.setGaze(0, 0)
    // Nothing has its attention: it looks at the part of its resting place that is on screen.
    const rest = (): void => {
      const area = latest.current.restAt?.()
      if (!area || area.width <= 0 || area.height <= 0) return lookAhead()
      const left = Math.max(area.left, 0)
      const right = Math.min(area.right, window.innerWidth)
      const top = Math.max(area.top, 0)
      const bottom = Math.min(area.bottom, window.innerHeight)
      if (right <= left || bottom <= top) return lookAhead()
      lookAt((left + right) / 2, (top + bottom) / 2)
    }
    const followMouse = (event: PointerEvent): void => lookAt(event.clientX, event.clientY)
    // The learner is at the keyboard, where the pointer says nothing: look at
    // the text cursor, or at the field when the browser gives it no box.
    const followTyping = (): void => {
      const field = document.activeElement
      if (!field || field === document.body || hostRef.current?.contains(field)) return
      let box = field.getBoundingClientRect()
      const selection = window.getSelection()
      if (selection && selection.rangeCount > 0 && field.contains(selection.focusNode)) {
        const range = selection.getRangeAt(0)
        const caret = typeof range.getBoundingClientRect === 'function' ? range.getBoundingClientRect() : null
        if (caret && caret.height > 0) box = caret
      }
      if (box.width <= 0 && box.height <= 0) return
      lookAt(box.left + box.width / 2, box.top + box.height / 2)
    }
    window.addEventListener('pointermove', followMouse, { passive: true })
    document.addEventListener('focusin', followTyping)
    document.addEventListener('input', followTyping)
    // The pointer left the page, or the learner another window: back to rest.
    document.documentElement.addEventListener('pointerleave', rest)
    window.addEventListener('blur', rest)
    restRef.current = rest
    // With a place to rest it looks there from the start, not into space.
    if (latest.current.restAt) rest()
    return () => {
      window.removeEventListener('pointermove', followMouse)
      document.removeEventListener('focusin', followTyping)
      document.removeEventListener('input', followTyping)
      document.documentElement.removeEventListener('pointerleave', rest)
      window.removeEventListener('blur', rest)
      restRef.current = null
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
