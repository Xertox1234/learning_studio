// Which clip plays, and what the avatar falls back to. No three.js here, so
// these rules can be tested without a graphics context.

/** Clip names, exactly as art/robot/build_robot.py exports them. */
export type Clip = 'idle' | 'wave' | 'think' | 'point' | 'nod' | 'happy_hop' | 'turn_point_up'

export type Gesture = Exclude<Clip, 'idle'>

export const GESTURES: readonly Gesture[] = [
  'wave',
  'think',
  'point',
  'nod',
  'happy_hop',
  'turn_point_up',
]

export const REST_CLIP: Clip = 'idle'

export const CROSSFADE_SECONDS = 0.25

export function isGesture(value: unknown): value is Gesture {
  return typeof value === 'string' && (GESTURES as readonly string[]).includes(value)
}

/** Only the resting clip repeats; a gesture plays once and hands back to it. */
export function loops(clip: Clip): boolean {
  return clip === REST_CLIP
}

/** The clip to play once `finished` has run to its end. */
export function clipAfter(finished: Clip): Clip {
  return loops(finished) ? finished : REST_CLIP
}

export type AvatarMode = 'live' | 'portrait'

/**
 * The live 3D robot needs WebGL and a learner who has not asked for reduced
 * motion. Everyone else gets the still portrait.
 */
export function chooseMode(env: { reducedMotion: boolean; webgl: boolean }): AvatarMode {
  return env.webgl && !env.reducedMotion ? 'live' : 'portrait'
}

/** Seconds until the next blink, from a random number in 0–1. */
export function blinkDelay(random: number): number {
  return 2.5 + 3.5 * Math.min(1, Math.max(0, random))
}

export const BLINK_SECONDS = 0.14

/** Eye openness (0–1) at `t` seconds into a blink: shut at the middle. */
export function blinkOpenness(t: number): number {
  if (t <= 0 || t >= BLINK_SECONDS) return 1
  return Math.abs(t / BLINK_SECONDS - 0.5) * 2
}
