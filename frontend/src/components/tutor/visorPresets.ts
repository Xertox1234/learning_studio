// The robot's face is a screen. Each expression is a set of numbers that the
// screen's shader turns into two eyes, so a new expression needs no new model.

export type Expression = 'neutral' | 'happy' | 'thinking' | 'surprised' | 'worried' | 'error'

export const EXPRESSIONS: readonly Expression[] = [
  'neutral',
  'happy',
  'thinking',
  'surprised',
  'worried',
  'error',
]

export interface VisorPreset {
  /** Eye height: 1 is the resting oval, 0 is shut. */
  open: number
  /** Eye width: 1 is the resting oval. */
  width: number
  /** 0 to 1: carves the eye into an upward arc, the "smiling eyes" shape. */
  smile: number
  /** 0 to 1: how far an upper lid covers the eye. */
  lid: number
  /** Slope of the upper lid; positive drops the outer corners. */
  lidTilt: number
  /** Where the eyes look, as a fraction of the screen (x toward the robot's left, y up). */
  lookX: number
  lookY: number
  /** Linear RGB, 0 to 1. */
  color: readonly [number, number, number]
  /** Emission strength. */
  glow: number
  /** Scanline scroll speed, in lines per second. */
  scan: number
}

const CYAN: readonly [number, number, number] = [0.0, 0.75, 0.85]

const NEUTRAL: VisorPreset = {
  open: 1,
  width: 1,
  smile: 0,
  lid: 0,
  lidTilt: 0,
  lookX: 0,
  lookY: 0,
  color: CYAN,
  glow: 1.4,
  scan: 0,
}

export const VISOR_PRESETS: Readonly<Record<Expression, VisorPreset>> = {
  neutral: NEUTRAL,
  happy: { ...NEUTRAL, smile: 1, width: 1.12, glow: 1.6 },
  thinking: { ...NEUTRAL, open: 0.92, lid: 0.22, lookX: 0.03, lookY: 0.045, scan: 6 },
  surprised: { ...NEUTRAL, open: 1.22, width: 1.12, glow: 1.7 },
  worried: { ...NEUTRAL, open: 0.95, lid: 0.3, lidTilt: 0.45, lookY: -0.02, glow: 1.2 },
  error: { ...NEUTRAL, open: 0.34, width: 1.25, color: [0.95, 0.2, 0.16], glow: 1.5, scan: 14 },
}

export function isExpression(value: unknown): value is Expression {
  return typeof value === 'string' && (EXPRESSIONS as readonly string[]).includes(value)
}

const lerp = (a: number, b: number, t: number): number => a * (1 - t) + b * t

/** A preset part-way from `from` to `to`; `t` is clamped to 0–1. */
export function mixPreset(from: VisorPreset, to: VisorPreset, t: number): VisorPreset {
  const k = Math.min(1, Math.max(0, t))
  return {
    open: lerp(from.open, to.open, k),
    width: lerp(from.width, to.width, k),
    smile: lerp(from.smile, to.smile, k),
    lid: lerp(from.lid, to.lid, k),
    lidTilt: lerp(from.lidTilt, to.lidTilt, k),
    lookX: lerp(from.lookX, to.lookX, k),
    lookY: lerp(from.lookY, to.lookY, k),
    color: [
      lerp(from.color[0], to.color[0], k),
      lerp(from.color[1], to.color[1], k),
      lerp(from.color[2], to.color[2], k),
    ],
    glow: lerp(from.glow, to.glow, k),
    scan: lerp(from.scan, to.scan, k),
  }
}

/**
 * The share of the remaining distance to cover in one frame so that easing
 * takes the same time at any frame rate.
 */
export function easeStep(ratePerSecond: number, deltaSeconds: number): number {
  return 1 - Math.exp(-ratePerSecond * Math.max(0, deltaSeconds))
}
