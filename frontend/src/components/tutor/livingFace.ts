import { type Object3D, type PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { type Expression, EYE_LIGHT, FACE_COLORS, SCREEN_OFF, SCREEN_SCANLINE } from './faces'
import { blinkDelay, createFaceScreen, type FaceScreen, type ScreenLayout, SWAP_SECONDS } from './faceScreen'

// Alto's face: two round, glowing eyes that look at the learner. The head turns
// part of the way (and to something else he is told to look at, the upper body a little) and the eyes cover the rest, so they stay on the learner
// while a gesture moves the head. An expression without eyes of this kind
// (the icons, and faces only the test bench shows) is drawn by faceScreen.ts.

const DEGREE = Math.PI / 180

/** What an expression does to a pair of round eyes. */
interface Mood {
  width: number
  height: number
  /** How far the upper lid comes down and the lower lid comes up, 0 to 1. */
  upper: number
  lower: number
  /** Tilt of the upper lid: positive lifts the inner end (worry). */
  tilt: number
  /** Extra height of one eye over the other: a raised brow. */
  uneven: number
  /** How far the eye on the right is shut, 0 to 1. */
  wink: number
}
const NEUTRAL: Mood = { width: 1, height: 1, upper: 0, lower: 0, tilt: 0, uneven: 0, wink: 0 }
const MOOD_KEYS = Object.keys(NEUTRAL) as (keyof Mood)[]
const SMILE: Mood = { ...NEUTRAL, width: 1.15, lower: 0.55 }
/** Every expression a lesson or a chat reply can ask for has one. */
export const MOODS: Partial<Record<Expression, Mood>> = {
  neutral: NEUTRAL,
  happy: { ...NEUTRAL, width: 1.06, lower: 0.2 },
  joy: SMILE,
  success: SMILE,
  wink: { ...NEUTRAL, width: 1.06, lower: 0.2, wink: 1 },
  thinking: { ...NEUTRAL, upper: 0.16, lower: 0.06, uneven: 0.12 },
  question: { ...NEUTRAL, height: 1.04, uneven: 0.18 },
  surprised: { ...NEUTRAL, width: 1.12, height: 1.18 },
  worried: { ...NEUTRAL, upper: 0.18, tilt: 0.26 },
}
/** How far the head leans to one side, in radians. */
const LEANS: Partial<Record<Expression, number>> = { question: 0.05, thinking: 0.05, worried: -0.04 }

/** Across a round eye, in eye half-heights (`eyeRadiusV` of the layout). */
const EYE = 1.4
/** How far the eyes travel on the screen when turned all the way, in eye half-heights. */
const REACH = { x: 0.85, y: 0.4 }
/** The angle from the face at which the eyes are turned all the way. */
const FULL = { yaw: 32 * DEGREE, pitch: 24 * DEGREE }
/** An eye's outer side stops here, as a fraction of the screen's width from its middle. */
const EDGE = 0.42
/**
 * The screen curves back, so its far side hides sooner: this share of its width
 * from the middle, less for each radian the learner sees it from the side. No eye
 * then sits where the surface turns more than about 54 degrees away (measured on the model).
 */
const CURVE = { flat: 0.525, perRadian: 1 / 110 / DEGREE }

/** The head never turns further than this from facing the learner, gestures included. */
export const HEAD_MOST = { yaw: 21 * DEGREE, pitch: 12 * DEGREE }
/** The share of the way to the learner that the head turns; the eyes cover the rest. */
const HEAD_SHARE = 0.6
/** How far the upper body turns along when he looks at something beside the learner. */
export const BODY_MOST = 10 * DEGREE
/** From the head bone to the middle of the face, in metres. */
const FACE_AT = { up: 0.09, forward: 0.1 }

/** Seconds to cover two thirds of the way. */
const HEAD_SECONDS = 0.38
/** The body comes after the head. */
const BODY_SECONDS = 0.6
const MOOD_SECONDS = 0.12
const EYE_SECONDS = 0.035
/** Lids fall fast, stay shut a moment, and lift more slowly. */
const BLINK = { shut: 0.07, lift: 0.1, open: 0.26 }
/** A change smaller than this shows on no pixel. */
const STILL = 0.004

const limit = (value: number, most: number): number => Math.max(-most, Math.min(most, value))
const easing = (deltaSeconds: number, seconds: number): number => 1 - Math.exp(-Math.max(0, deltaSeconds) / seconds)

/** How open the lids are, 0 to 1, `t` seconds into a blink. */
export function lidsAt(t: number): number {
  if (t < 0 || t >= BLINK.open) return 1
  if (t < BLINK.shut) return 1 - t / BLINK.shut
  if (t < BLINK.lift) return 0
  return 1 - (1 - (t - BLINK.lift) / (BLINK.open - BLINK.lift)) ** 2
}

/** How far out an eye may reach, as a fraction of the screen's width, on `side` (-1 left, 1 right). */
export function eyeEdge(side: -1 | 1, seenFrom: number): number {
  return Math.min(EDGE, CURVE.flat - seenFrom * side * CURVE.perRadian)
}

/**
 * Where an eye goes and how wide it is, in pixels from the screen's middle. It
 * stays inside the part of the screen that shows: near the edge it first
 * narrows, as on a round face, and then stops.
 */
export function placeEye(side: -1 | 1, middle: number, wide: number, seenFrom: number, screenWidth: number): { middle: number; wide: number } {
  const over = middle * side + wide / 2 - eyeEdge(side, seenFrom) * screenWidth
  if (over <= 0) return { middle, wide }
  const narrower = Math.min(over, wide * 0.12)
  return { middle: middle - side * (over - narrower), wide: wide - 2 * narrower }
}

/** Eased into the limit, so a gesture that turns the head further never stops with a jerk. */
export function limitHead(angle: number): number {
  return HEAD_MOST.yaw * Math.tanh(angle / HEAD_MOST.yaw)
}

export interface LivingFace extends FaceScreen {
  /** As every face's, and with `head` the head turns part of the way too. */
  setGaze(x: number, y: number, head?: boolean): void
  /** Turns the head and the upper body and aims the eyes. Call after the clips have posed the model, and before `update`. */
  aim(deltaSeconds: number, camera: PerspectiveCamera): void
  /** Puts the head and the body back as the clip left them. Call before the clips pose the model again. */
  release(): void
  /**
   * Still: the lids open, the eyes come back to the learner and the head stops,
   * so the face can hold as it is. `gazing` is true until it is ready to.
   */
  setStill(still: boolean): void
}

/** `model` is the character as it was built, before a clip moves it. Its head bone is named `head`; one named `spine`, if it has it, turns the body. */
export function createLivingFace(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layout: ScreenLayout,
  model: Object3D,
  random: () => number = Math.random,
): LivingFace {
  const between = (low: number, high: number): number => low + (high - low) * random()
  const unit = layout.eyeRadiusV * height
  let time = 0
  let still = false
  let expression: Expression = 'neutral'
  const mood = { ...NEUTRAL }
  const gaze = { x: 0, y: 0 }
  let headFollows = false
  /** Told to look somewhere new, and not aimed there yet. */
  let gazeAsked = false
  const eye = { x: 0, y: 0 }
  const eyeTo = { x: 0, y: 0 }
  // A living eye is never quite still, and now and then it looks away for a moment.
  const drift = { x: 0, y: 0 }
  const away = { x: 0, y: 0 }
  let nextDrift = 1
  let nextAway = between(5, 8)
  let awayUntil = 0
  let blinkAt = -1
  let nextBlink = between(1.5, 3)
  let voice = 0
  /** How far round the learner sees the face from, in radians: positive, its right side is the far one. */
  let seenFrom = 0
  let painted: number[] = []

  // The other painter, for an expression these eyes do not have. It takes over, and hands back, behind shut lids.
  const icons = createFaceScreen(ctx, width, height, layout, random)
  let icon: Expression | null = null
  const wantedIcon = (): Expression | null => (MOODS[expression] ? null : expression)

  const blink = (): void => {
    if (blinkAt < 0) blinkAt = time
  }

  const head = model.getObjectByName('head')
  const spine = model.getObjectByName('spine')
  model.updateMatrixWorld(true)
  const intoHead = head ? head.getWorldQuaternion(new Quaternion()).invert() : new Quaternion()
  const up = new Vector3(0, 1, 0).applyQuaternion(intoHead)
  const across = new Vector3(1, 0, 0).applyQuaternion(intoHead)
  const forward = new Vector3(0, 0, 1).applyQuaternion(intoHead)
  const turned = { yaw: 0, pitch: 0, roll: 0, body: 0 }
  const posed = new Quaternion()
  const spinePosed = new Quaternion()
  let holding = false
  const world = new Quaternion()
  const parent = new Quaternion()
  const turn = new Quaternion()
  const from = new Vector3()
  const ray = new Vector3()
  const axis = new Vector3()

  const release = (): void => {
    if (holding) {
      head?.quaternion.copy(posed)
      spine?.quaternion.copy(spinePosed)
    }
    holding = false
  }
  /** Turns the body from how the clip left it, about the upright. */
  const turnBody = (bone: Object3D): void => {
    spinePosed.copy(bone.quaternion)
    bone.updateWorldMatrix(true, false)
    bone.getWorldQuaternion(world).premultiply(turn.setFromAxisAngle(axis.set(0, 1, 0), turned.body))
    if (bone.parent) bone.parent.getWorldQuaternion(parent)
    else parent.identity()
    bone.quaternion.copy(parent.invert()).multiply(world)
  }
  /** Reads where the face is and which way the head is turned. */
  const readFace = (bone: Object3D): void => {
    bone.updateWorldMatrix(true, false)
    bone.getWorldQuaternion(world)
    bone.getWorldPosition(from)
    from.addScaledVector(axis.copy(up).applyQuaternion(world), FACE_AT.up)
    from.addScaledVector(axis.copy(forward).applyQuaternion(world), FACE_AT.forward)
  }

  const paint = (open: number): void => {
    ctx.save()
    ctx.fillStyle = SCREEN_OFF
    ctx.fillRect(0, 0, width, height)
    ctx.translate(width / 2, (1 - layout.eyeV) * height + eye.y * REACH.y * unit)
    for (const side of [-1, 1] as const) {
      const lids = side === 1 ? open * (1 - mood.wink) : open
      const round = EYE * mood.width * (1 - 0.1 * Math.abs(eye.x)) * (1 + 0.12 * (1 - lids))
      const place = placeEye(side, side * layout.eyeU * width + eye.x * REACH.x * unit, round * unit, seenFrom, width)
      const wide = place.wide / unit
      // A winking eye stays shut for long enough to be looked at, so its line is thicker.
      const tall = Math.max(side === 1 ? 0.14 + 0.16 * mood.wink : 0.14, EYE * mood.height * (1 + 0.03 * voice) * (1 + mood.uneven * side * 0.5) * lids)
      ctx.save()
      ctx.translate(place.middle, 0)
      ctx.scale(unit, unit)
      ctx.fillStyle = FACE_COLORS.blue
      ctx.shadowColor = FACE_COLORS.blue
      ctx.shadowBlur = unit * 0.4
      ctx.beginPath()
      ctx.roundRect(-wide / 2, -tall / 2, wide, tall, Math.min(wide, tall) / 2)
      ctx.fill()
      ctx.shadowBlur = 0
      if (lids > 0.5 && mood.lower < 0.45) {
        // A small light, so the eye reads as a ball and not as a lamp.
        ctx.fillStyle = EYE_LIGHT
        ctx.beginPath()
        ctx.ellipse(-wide * 0.2 + eye.x * 0.12, -tall * 0.2 + eye.y * 0.1, 0.17, 0.17, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = SCREEN_OFF
      if (mood.upper > 0.02 || Math.abs(mood.tilt) > 0.02) {
        ctx.save()
        ctx.translate(0, -tall / 2 + tall * mood.upper)
        ctx.rotate(mood.tilt * side)
        ctx.fillRect(-1.4, -1.5, 2.8, 1.5)
        ctx.restore()
      }
      if (mood.lower > 0.02 && lids > 0.3) {
        // A light smile lifts the lid almost flat; a big one curves it.
        const radius = wide * (mood.lower < 0.4 ? 1.7 : 0.8)
        ctx.beginPath()
        ctx.ellipse(0, tall / 2 - tall * mood.lower + radius, radius, radius, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
    ctx.restore()
    // Faint scanlines, so the face reads as a screen.
    ctx.fillStyle = SCREEN_SCANLINE
    for (let y = 0; y < height; y += 4) ctx.fillRect(0, y, width, 1)
  }

  const aimEyes = (left: { yaw: number; pitch: number }): void => {
    if (!still && time > nextDrift) {
      drift.x = between(-0.03, 0.03)
      drift.y = between(-0.03, 0.03)
      nextDrift = time + between(1, 2.4)
    }
    const following = gaze.x !== 0 || gaze.y !== 0
    if (!still && !following && time > nextAway) {
      away.x = between(0.3, 0.5) * (random() < 0.5 ? 1 : -1)
      away.y = between(-0.3, 0.1)
      awayUntil = time + between(0.5, 0.8)
      nextAway = awayUntil + between(5, 9)
    }
    const off = !still && !following && time < awayUntil
    eyeTo.x = limit(left.yaw / FULL.yaw + gaze.x + drift.x + (off ? away.x : 0), 1)
    eyeTo.y = limit(left.pitch / FULL.pitch + gaze.y + drift.y + (off ? away.y : 0), 1)
  }

  return {
    setExpression(next) {
      if (next === expression) return
      expression = next
      if (wantedIcon() === icon) return
      if (icon) blinkAt = time - BLINK.shut // the icon goes at once, and the eyes open where it was
      else blink()
    },
    setGaze(x, y, head = false) {
      headFollows = head
      gaze.x = Number.isFinite(x) ? limit(x, 1) : 0
      gaze.y = Number.isFinite(y) ? limit(y, 1) : 0
      gazeAsked = true
    },
    get gazing() {
      if (icon) return wantedIcon() !== icon
      return gazeAsked || blinkAt >= 0 || Math.abs(eyeTo.x - eye.x) > STILL || Math.abs(eyeTo.y - eye.y) > STILL
    },
    get showing() {
      return icon ?? expression
    },
    setStill(value) {
      still = value
    },
    release,
    aim(deltaSeconds, camera) {
      time += Math.max(0, deltaSeconds)
      gazeAsked = false
      if (!head) return aimEyes({ yaw: 0, pitch: 0 })
      release()
      const aside = headFollows ? gaze : { x: 0, y: 0 }
      if (!still) turned.body += (aside.x * BODY_MOST - turned.body) * easing(deltaSeconds, BODY_SECONDS)
      if (spine) turnBody(spine)
      readFace(head)
      // Which way this pose faces, and which way the learner is.
      axis.copy(forward).applyQuaternion(world)
      const pose = { yaw: Math.atan2(axis.x, axis.z), pitch: -Math.asin(limit(axis.y, 1)) }
      ray.copy(camera.position).sub(from).normalize()
      const learner = { yaw: Math.atan2(ray.x, ray.z), pitch: -Math.asin(limit(ray.y, 1)) }
      const share = (angle: number, reach: number): number =>
        Math.sign(angle) * Math.max(Math.abs(angle) * HEAD_SHARE, Math.abs(angle) - reach * 0.85)
      if (!still) {
        const slow = easing(deltaSeconds, HEAD_SECONDS)
        turned.yaw += (share(learner.yaw + aside.x * FULL.yaw - pose.yaw, FULL.yaw) - turned.yaw) * slow
        turned.pitch += (limit(share(learner.pitch + aside.y * FULL.pitch - pose.pitch, FULL.pitch), HEAD_MOST.pitch) - turned.pitch) * slow
        turned.roll += ((LEANS[expression] ?? 0) - turned.roll) * slow
      }
      seenFrom = limitHead(pose.yaw + turned.yaw - learner.yaw)
      posed.copy(head.quaternion)
      holding = true
      if (head.parent) head.parent.getWorldQuaternion(parent)
      else parent.identity()
      world.premultiply(turn.setFromAxisAngle(axis.set(0, 1, 0), learner.yaw + seenFrom - pose.yaw))
      world.multiply(turn.setFromAxisAngle(across, turned.pitch)).multiply(turn.setFromAxisAngle(forward, turned.roll))
      head.quaternion.copy(parent.invert()).multiply(world)
      // The eyes: what is left between where the face points now and the learner.
      readFace(head)
      ray.copy(camera.position).sub(from).normalize().applyQuaternion(world.invert())
      aimEyes({ yaw: Math.atan2(ray.dot(across), ray.dot(forward)), pitch: -Math.asin(limit(ray.dot(up), 1)) })
    },
    update(deltaSeconds, level) {
      if (!still && !icon && time > nextBlink) blink()
      const wanted = wantedIcon()
      if (wanted && (icon || time - blinkAt >= BLINK.shut)) {
        const entering = !icon
        icon = wanted
        blinkAt = -1
        painted = []
        icons.setExpression(wanted)
        // Coming from the eyes, the icon painter's own change of face is over at once: the lids have hidden it.
        if (entering) for (let i = 0; i < 4; i++) icons.update(SWAP_SECONDS, 0)
        return icons.update(deltaSeconds, level) || entering
      }
      icon = null
      if (blinkAt >= 0 && time - blinkAt >= BLINK.open) {
        blinkAt = -1
        nextBlink = time + blinkDelay(random())
      }
      const to = MOODS[expression] ?? NEUTRAL
      const ease = easing(deltaSeconds, MOOD_SECONDS)
      for (const key of MOOD_KEYS) mood[key] += (to[key] - mood[key]) * ease
      voice += (Math.min(1, Math.max(0, level)) - voice) * ease
      const jump = easing(deltaSeconds, EYE_SECONDS)
      eye.x += (eyeTo.x - eye.x) * jump
      eye.y += (eyeTo.y - eye.y) * jump
      const open = blinkAt < 0 ? 1 : lidsAt(time - blinkAt)
      const now = [open, eye.x, eye.y, seenFrom, voice, ...MOOD_KEYS.map((key) => mood[key])]
      if (painted.length > 0 && now.every((value, i) => Math.abs(value - painted[i]) < STILL)) return false
      paint(open)
      painted = now
      return true
    },
  }
}
