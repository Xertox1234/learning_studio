import {
  type Expression,
  FACE_COLORS,
  FACES,
  type Face,
  SCREEN_OFF,
  SCREEN_SCANLINE,
} from './faces'

// Paints the robot's face onto a 2D canvas. The 3D scene uses that canvas as
// the glowing picture on the face screen.

export interface ScreenLayout {
  /** Width of the screen divided by its height. */
  uvAspect: number
  /** Distance of each eye from the centre line, as a fraction of the width. */
  eyeU: number
  /** Height of the eye row above the bottom edge, as a fraction of the height. */
  eyeV: number
  /** Half-height of an eye, as a fraction of the screen's height. */
  eyeRadiusV: number
}

export const SWAP_SECONDS = 0.16
export const BLINK_SECONDS = 0.14
/** How far the eyes can move toward where they look, in eye half-heights. */
export const GAZE_REACH = { x: 0.5, y: 0.34 }
/** Seconds for the eyes to cover about two thirds of the way to a new point. */
const GAZE_SECONDS = 0.09
/** Closer than this to the target counts as there. */
const GAZE_REST = 0.004
/** Icons fill more of the screen than a pair of eyes does. */
const ICON_SCALE = 1.25

/**
 * How open the face is (0 shut, 1 open) at `t` seconds into a squash that
 * lasts `duration`: it shuts at the middle and opens again.
 */
export function squash(t: number, duration: number): number {
  if (t <= 0 || t >= duration) return 1
  return Math.abs(t / duration - 0.5) * 2
}

/** Seconds until the next blink, from a random number in 0–1. */
export function blinkDelay(random: number): number {
  return 2.5 + 3.5 * Math.min(1, Math.max(0, random))
}

export interface FaceScreen {
  setExpression(expression: Expression): void
  /**
   * Turns the eyes toward a point. `x` and `y` run from -1 to 1: right and
   * down on the screen are positive, and 0, 0 looks straight ahead. Icons
   * and the sideways glance do not move.
   */
  setGaze(x: number, y: number): void
  /** True while the eyes are still on their way to where they were told to look. */
  readonly gazing: boolean
  /** The face on show now; it lags `setExpression` by half a swap. */
  readonly showing: Expression
  /**
   * Advances time and repaints if the picture changed.
   * `level` is 0–1: how loudly the tutor is "speaking".
   * Returns true when the canvas was repainted.
   */
  update(deltaSeconds: number, level: number): boolean
}

export function createFaceScreen(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layout: ScreenLayout,
  random: () => number = Math.random,
): FaceScreen {
  let showing: Expression = 'neutral'
  let wanted: Expression = 'neutral'
  let swapAt = -1
  let blinkAt = -1
  let nextBlink = blinkDelay(random())
  let time = 0
  let dirty = true
  const gaze = { x: 0, y: 0 }
  const gazeTarget = { x: 0, y: 0 }
  const clampUnit = (value: number): number => (Number.isFinite(value) ? Math.min(1, Math.max(-1, value)) : 0)
  const gazeIsMoving = (): boolean =>
    Math.abs(gazeTarget.x - gaze.x) > GAZE_REST || Math.abs(gazeTarget.y - gaze.y) > GAZE_REST

  const unit = layout.eyeRadiusV * height
  const rowY = (1 - layout.eyeV) * height
  const eyeOffset = layout.eyeU * width

  const faceOf = (expression: Expression): Face => FACES[expression]

  const paint = (open: number, level: number): void => {
    const face = faceOf(showing)
    const color = FACE_COLORS[face.color]
    ctx.save()
    ctx.globalAlpha = 1
    ctx.shadowBlur = 0
    ctx.fillStyle = SCREEN_OFF
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = color
    ctx.strokeStyle = color
    ctx.shadowColor = color
    ctx.shadowBlur = unit * 0.45
    ctx.translate(width / 2, rowY)
    ctx.scale(1, Math.max(open, 0.04))
    if (face.kind === 'eyes') {
      // The glance already looks to one side; it keeps its own direction.
      const follow = showing === 'glance' ? 0 : 1
      for (const side of [-1, 1] as const) {
        ctx.save()
        ctx.translate(side * eyeOffset, 0)
        ctx.scale(unit, unit)
        ctx.translate(gaze.x * GAZE_REACH.x * follow, gaze.y * GAZE_REACH.y * follow)
        face.eye(ctx, side, time)
        ctx.restore()
      }
      if (face.extra) {
        ctx.save()
        ctx.scale(unit, unit)
        face.extra(ctx, time)
        ctx.restore()
      }
    } else {
      ctx.scale(unit * ICON_SCALE, unit * ICON_SCALE)
      face.draw(ctx, time, level)
    }
    ctx.restore()
    // Faint scanlines, so the face reads as a screen.
    ctx.fillStyle = SCREEN_SCANLINE
    for (let y = 0; y < height; y += 4) ctx.fillRect(0, y, width, 1)
  }

  return {
    setExpression(expression) {
      if (expression === wanted) return
      wanted = expression
      if (swapAt < 0) swapAt = time
    },
    setGaze(x, y) {
      gazeTarget.x = clampUnit(x)
      gazeTarget.y = clampUnit(y)
    },
    get gazing() {
      return gazeIsMoving()
    },
    get showing() {
      return showing
    },
    update(deltaSeconds, level) {
      time += Math.max(0, deltaSeconds)
      let open = 1

      if (swapAt >= 0) {
        const t = time - swapAt
        if (t >= SWAP_SECONDS / 2 && showing !== wanted) showing = wanted
        open = squash(t, SWAP_SECONDS)
        if (t >= SWAP_SECONDS) {
          // A change asked for during the swap starts a new one.
          swapAt = showing === wanted ? -1 : time
          // No blink straight after a swap: it would read as a flicker.
          blinkAt = -1
          nextBlink = time + blinkDelay(random())
        }
        dirty = true
      } else if (faceOf(showing).kind === 'eyes') {
        if (blinkAt < 0 && time >= nextBlink) blinkAt = time
        if (blinkAt >= 0) {
          open = squash(time - blinkAt, BLINK_SECONDS)
          if (time - blinkAt >= BLINK_SECONDS) {
            blinkAt = -1
            nextBlink = time + blinkDelay(random())
          }
          dirty = true
        }
      }

      if (gazeIsMoving()) {
        // Ease toward the target, and land on it once close.
        const step = 1 - Math.exp(-Math.max(0, deltaSeconds) / GAZE_SECONDS)
        gaze.x += (gazeTarget.x - gaze.x) * step
        gaze.y += (gazeTarget.y - gaze.y) * step
        if (!gazeIsMoving()) {
          gaze.x = gazeTarget.x
          gaze.y = gazeTarget.y
        }
        dirty = true
      }

      if (faceOf(showing).animated) dirty = true
      if (!dirty) return false
      paint(open, Math.min(1, Math.max(0, level)))
      dirty = false
      return true
    },
  }
}
