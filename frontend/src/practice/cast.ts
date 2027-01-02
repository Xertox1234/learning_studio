import { type Character, CHARACTER_SPECS } from '@/components/tutor/characters'
import type { AvatarScene } from '@/components/tutor/avatarScene'
import { PORTRAITS } from '@/components/tutor/portraits'
import type { Clock } from './clock'
import type { Line, Who } from './script'

// Who stands beside the words. One is on stage and moves; the next is loaded ahead and waits.

export interface Cast {
  /** Loads this one ahead. Never fails: without 3D a portrait stands there. */
  call(who: Who): Promise<void>
  /** This one comes on, and whoever was there leaves. */
  enter(who: Who): Promise<void>
  /** The face and the gesture this line asks for. */
  act(line: Line): void
  /** Turns the eyes, as setGaze does. */
  look(x: number, y: number): void
}

const MODEL: Record<Who, Character> = { alto: 'robot', orb: 'orb', shard: 'shard', joe: 'joe' }
/** These two have no mouth: they glow with their voice instead. */
const GLOWS: readonly Who[] = ['orb', 'shard']
/** Their own glow is too much on a dark sky; lessons keep it. */
const LESS_GLOW: Partial<Record<Who, number>> = { alto: 0.12, shard: 0.18 }
const LEAVE_MS = 500
/** How long a session waits for a model it needs now: a download can stand still without failing. */
export const LATE_MS = 8000

interface Actor {
  who: Who
  element: HTMLElement
  scene: AvatarScene | null
}

export function createCast(
  host: HTMLElement,
  clock: Clock,
  mouth: () => readonly [number, number],
  still: boolean,
): Cast {
  const actors = new Map<Who, Promise<Actor>>()
  let on: Actor | null = null

  clock.watch((paused) => on?.scene?.setPaused(paused))

  const portrait = (who: Who): Actor => {
    const element = document.createElement('img')
    element.src = PORTRAITS[MODEL[who]]
    element.alt = CHARACTER_SPECS[MODEL[who]].name
    host.append(element)
    return { who, element, scene: null }
  }
  const dismiss = (actor: Actor): void => {
    actor.scene?.dispose()
    actor.element.remove()
  }
  const load = async (who: Who): Promise<Actor> => {
    const canvas = document.createElement('canvas')
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', CHARACTER_SPECS[MODEL[who]].name)
    host.append(canvas)
    try {
      const { createAvatarScene } = await import('@/components/tutor/avatarScene')
      const scene = await createAvatarScene(canvas, 'full', MODEL[who])
      scene.setPaused(true)
      const less = LESS_GLOW[who]
      if (less !== undefined) scene.setGlow(less)
      if (!GLOWS.includes(who)) scene.setMouth(mouth)
      if (still) scene.setBodyStill(true)
      return { who, element: canvas, scene }
    } catch (error) {
      console.warn('A portrait instead of 3D:', error)
      canvas.remove()
      return portrait(who)
    }
  }
  const get = (who: Who): Promise<Actor> => {
    let actor = actors.get(who)
    if (!actor) actors.set(who, (actor = load(who)))
    return actor
  }

  /** This one, or after a while a portrait in its place. */
  const getInTime = (who: Who): Promise<Actor> =>
    new Promise((resolve) => {
      const coming = get(who)
      const timer = window.setTimeout(() => {
        const instead = portrait(who)
        actors.set(who, Promise.resolve(instead))
        void coming.then(dismiss)
        resolve(instead)
      }, LATE_MS)
      void coming.then((actor) => {
        window.clearTimeout(timer)
        resolve(actor)
      })
    })

  /** The glow follows the voice: up at once, down slowly, so it holds between two words. */
  const glow = (actor: Actor): void => {
    let level = 0
    const frame = (): void => {
      if (on !== actor) return
      const [open] = mouth()
      level += (open - level) * (open > level ? 0.35 : 0.12)
      actor.scene?.setSpeaking(level)
      requestAnimationFrame(frame)
    }
    frame()
  }

  return {
    async call(who) {
      await get(who)
    },
    async enter(who) {
      const actor = await getInTime(who)
      if (on === actor) return
      const left = on
      on = actor
      actor.element.className = 'on'
      actor.scene?.setPaused(clock.paused)
      if (actor.scene && GLOWS.includes(who)) glow(actor)
      if (!left) return
      actors.delete(left.who)
      left.element.className = 'off'
      window.setTimeout(() => dismiss(left), LEAVE_MS)
    },
    act(line) {
      on?.scene?.setExpression(line.mood ?? 'neutral')
      if (line.gesture) on?.scene?.playGesture(line.gesture)
    },
    look(x, y) {
      on?.scene?.setGaze(x, y, true)
    },
  }
}
