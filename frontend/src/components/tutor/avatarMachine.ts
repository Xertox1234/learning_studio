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

/** How much of the robot the picture shows: all of it, or head and chest for small spots. */
export type Framing = 'full' | 'bust'

/** The head sits this far down the robot's box, as a fraction of its height. */
const HEAD_AT = 0.26
/** A pointer this many robot-heights away turns the eyes all the way. */
const FULL_TURN = 1.2

/**
 * Which way the eyes turn (-1 to 1 each, right and down positive) to look
 * from the robot drawn in `box` toward a point in the window.
 */
export function gazeToward(
  box: { left: number; top: number; width: number; height: number },
  pointX: number,
  pointY: number,
): [number, number] {
  if (box.height <= 0) return [0, 0]
  const reach = box.height * FULL_TURN
  const clamp = (value: number): number => Math.min(1, Math.max(-1, value))
  return [
    clamp((pointX - (box.left + box.width / 2)) / reach),
    clamp((pointY - (box.top + box.height * HEAD_AT)) / reach),
  ]
}
