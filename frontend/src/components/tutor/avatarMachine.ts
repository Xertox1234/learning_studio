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

export const CROSSFADE_SECONDS = 0.25

export function isGesture(value: unknown): value is Gesture {
  return typeof value === 'string' && (GESTURES as readonly string[]).includes(value)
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
 * A robot drawn small would turn all the way for anything further off than
 * its own height, which is most of the page. So the distance for a full turn
 * is never less than this share of the window's diagonal.
 */
const FULL_TURN_OF_WINDOW = 0.4

/** How far away a point must be to turn the eyes of a robot this tall all the way, in pixels. */
export function gazeReach(boxHeight: number, windowWidth: number, windowHeight: number): number {
  return Math.max(boxHeight * FULL_TURN, Math.hypot(windowWidth, windowHeight) * FULL_TURN_OF_WINDOW)
}

/**
 * Which way the eyes turn (-1 to 1 each, right and down positive) to look
 * from the robot drawn in `box` toward a point in the window. A point `reach`
 * pixels away turns them all the way; left out, that is 1.2 robot-heights.
 */
export function gazeToward(
  box: { left: number; top: number; width: number; height: number },
  pointX: number,
  pointY: number,
  reach: number = box.height * FULL_TURN,
): [number, number] {
  if (box.height <= 0 || reach <= 0) return [0, 0]
  const clamp = (value: number): number => Math.min(1, Math.max(-1, value))
  return [
    clamp((pointX - (box.left + box.width / 2)) / reach),
    clamp((pointY - (box.top + box.height * HEAD_AT)) / reach),
  ]
}
