// What the robot's face screen can show: eye shapes and full-screen icons.
// Every face is a small drawing on a 2D canvas, so adding one needs no new
// model and no shader work.

/** The drawing calls the faces use; a real canvas context satisfies it. */
export type Pen = Pick<
  CanvasRenderingContext2D,
  | 'save'
  | 'restore'
  | 'translate'
  | 'scale'
  | 'rotate'
  | 'beginPath'
  | 'closePath'
  | 'moveTo'
  | 'lineTo'
  | 'arc'
  | 'bezierCurveTo'
  | 'roundRect'
  | 'fill'
  | 'stroke'
  | 'lineWidth'
  | 'lineCap'
  | 'lineJoin'
  | 'globalAlpha'
>

export const FACE_COLORS = {
  blue: '#38b6ff',
  pink: '#ff4f7b',
  red: '#ff4a3d',
  amber: '#ffb224',
  green: '#3ddc84',
} as const

export type FaceColor = keyof typeof FACE_COLORS

/** The unlit screen, and the dark lines that make it read as a display. */
export const SCREEN_OFF = '#000'
export const SCREEN_SCANLINE = 'rgba(0, 0, 0, 0.28)'
/** The small light on a round eye (livingFace.ts). */
export const EYE_LIGHT = '#ffffff'

interface EyesFace {
  kind: 'eyes'
  color: FaceColor
  /** True when the drawing changes with time and must be repainted every frame. */
  animated?: boolean
  /**
   * Draws one eye centred on the origin. One unit is the eye's half-height.
   * `side` is -1 for the eye on the left of the screen and 1 for the right.
   */
  eye(pen: Pen, side: -1 | 1, time: number): void
  /** A small extra beside the eyes; the origin is the point between them. */
  extra?(pen: Pen, time: number): void
}

interface IconFace {
  kind: 'icon'
  color: FaceColor
  animated?: boolean
  /** Draws the icon centred on the origin; it may fill about ±1.6 units. */
  draw(pen: Pen, time: number, level: number): void
}

export type Face = EyesFace | IconFace

const TAU = Math.PI * 2

function line(pen: Pen, width: number, points: readonly (readonly [number, number])[]): void {
  pen.lineWidth = width
  pen.lineCap = 'round'
  pen.lineJoin = 'round'
  pen.beginPath()
  points.forEach(([x, y], i) => (i === 0 ? pen.moveTo(x, y) : pen.lineTo(x, y)))
  pen.stroke()
}

function bar(pen: Pen, x: number, y: number, width: number, height: number, radius = 0.1): void {
  pen.beginPath()
  pen.roundRect(x - width / 2, y - height / 2, width, height, radius)
  pen.fill()
}

function arc(pen: Pen, cy: number, radius: number, from: number, to: number, width = 0.26): void {
  pen.lineWidth = width
  pen.lineCap = 'round'
  pen.beginPath()
  pen.arc(0, cy, radius, from, to)
  pen.stroke()
}

function heart(pen: Pen, size: number): void {
  pen.beginPath()
  pen.moveTo(0, size * 0.75)
  pen.bezierCurveTo(-size * 1.35, -size * 0.1, -size * 0.6, -size * 1.05, 0, -size * 0.35)
  pen.bezierCurveTo(size * 0.6, -size * 1.05, size * 1.35, -size * 0.1, 0, size * 0.75)
  pen.closePath()
  pen.fill()
}

function sparkle(pen: Pen, size: number): void {
  const waist = size * 0.22
  pen.beginPath()
  for (let i = 0; i < 4; i += 1) {
    const a = (i * TAU) / 4 - Math.PI / 2
    const b = a + TAU / 8
    pen.lineTo(Math.cos(a) * size, Math.sin(a) * size)
    pen.lineTo(Math.cos(b) * waist, Math.sin(b) * waist)
  }
  pen.closePath()
  pen.fill()
}

function spiral(pen: Pen, size: number, turn: number): void {
  pen.lineWidth = 0.16
  pen.lineCap = 'round'
  pen.beginPath()
  for (let i = 0; i <= 60; i += 1) {
    const a = (i / 60) * TAU * 2.25 + turn
    const r = (i / 60) * size
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) pen.moveTo(x, y)
    else pen.lineTo(x, y)
  }
  pen.stroke()
}

function questionMark(pen: Pen, x: number, y: number, size: number): void {
  pen.save()
  pen.translate(x, y)
  pen.scale(size, size)
  pen.lineWidth = 0.3
  pen.lineCap = 'round'
  pen.beginPath()
  pen.arc(0, -0.45, 0.42, Math.PI * 1.05, Math.PI * 0.45)
  pen.lineTo(0, 0.38)
  pen.stroke()
  pen.beginPath()
  pen.arc(0, 0.9, 0.17, 0, TAU)
  pen.fill()
  pen.restore()
}

function exclamation(pen: Pen, size: number): void {
  bar(pen, 0, -size * 0.28, size * 0.34, size * 1.1, size * 0.14)
  pen.beginPath()
  pen.arc(0, size * 0.72, size * 0.21, 0, TAU)
  pen.fill()
}

/** A chevron whose point faces the middle of the screen. */
function chevron(pen: Pen, side: -1 | 1): void {
  line(pen, 0.26, [
    [0.42 * side, -0.48],
    [-0.42 * side, 0],
    [0.42 * side, 0.48],
  ])
}

const NEUTRAL_EYE = (pen: Pen): void => bar(pen, 0, 0, 0.52, 1.6, 0.12)

export const FACES = {
  neutral: { kind: 'eyes', color: 'blue', eye: NEUTRAL_EYE },
  happy: {
    kind: 'eyes',
    color: 'blue',
    eye: (pen) => arc(pen, 0.3, 0.62, Math.PI * 1.14, Math.PI * 1.86, 0.3),
  },
  // Both eyes slide toward the viewer's right: a look at what is beside the robot.
  glance: { kind: 'eyes', color: 'blue', eye: (pen) => bar(pen, 0.36, 0.06, 0.52, 1.5, 0.12) },
  joy: { kind: 'eyes', color: 'blue', eye: (pen, side) => chevron(pen, side) },
  wink: {
    kind: 'eyes',
    color: 'blue',
    eye: (pen, side) => (side === -1 ? NEUTRAL_EYE(pen) : chevron(pen, side)),
  },
  surprised: {
    kind: 'eyes',
    color: 'blue',
    eye: (pen) => {
      pen.beginPath()
      pen.arc(0, 0, 0.7, 0, TAU)
      pen.fill()
    },
  },
  thinking: {
    kind: 'eyes',
    color: 'blue',
    eye: (pen, side) => bar(pen, 0, side === 1 ? 0.08 : 0, 1.15, 0.3, 0.08),
    extra: (pen) => questionMark(pen, 2.35, -0.6, 0.5),
  },
  worried: {
    kind: 'eyes',
    color: 'blue',
    eye: (pen, side) => {
      pen.save()
      pen.rotate(side * 0.3)
      bar(pen, 0, 0, 1.2, 0.3, 0.08)
      pen.restore()
    },
    extra: (pen) => {
      // A single drop under the eye on the right.
      pen.beginPath()
      pen.moveTo(1.95, 0.25)
      pen.bezierCurveTo(2.45, 0.85, 1.45, 0.85, 1.95, 0.25)
      pen.closePath()
      pen.fill()
    },
  },
  sad: {
    kind: 'eyes',
    color: 'blue',
    eye: (pen) => arc(pen, 0.55, 0.62, Math.PI * 1.2, Math.PI * 1.8, 0.28),
    extra: (pen) => arc(pen, 1.75, 0.5, Math.PI * 1.25, Math.PI * 1.75, 0.2),
  },
  angry: {
    kind: 'eyes',
    color: 'blue',
    eye: (pen, side) => {
      // A circle with its upper inner part cut away by a slanted lid.
      pen.beginPath()
      pen.moveTo(-0.72 * side, -0.05)
      pen.lineTo(0.72 * side, -0.62)
      pen.arc(0, 0, 0.72, side === 1 ? -0.72 : Math.PI + 0.72, side === 1 ? Math.PI : 0, side === -1)
      pen.closePath()
      pen.fill()
    },
  },
  sleepy: {
    kind: 'eyes',
    color: 'blue',
    animated: true,
    eye: (pen) => arc(pen, -0.3, 0.62, Math.PI * 0.14, Math.PI * 0.86, 0.26),
    extra: (pen, time) => {
      const drift = (time * 0.35) % 1
      for (const [i, radius] of [0.14, 0.2].entries()) {
        pen.globalAlpha = 1 - drift
        pen.lineWidth = 0.08
        pen.beginPath()
        pen.arc(1.9 + i * 0.4 + drift * 0.2, -0.9 - i * 0.45 - drift * 0.4, radius, 0, TAU)
        pen.stroke()
      }
      pen.globalAlpha = 1
    },
  },
  love: { kind: 'eyes', color: 'pink', eye: (pen) => heart(pen, 0.72) },
  starstruck: { kind: 'eyes', color: 'blue', eye: (pen) => sparkle(pen, 0.85) },
  dizzy: {
    kind: 'eyes',
    color: 'blue',
    animated: true,
    eye: (pen, side, time) => spiral(pen, 0.72, time * 4 * side),
  },
  error: {
    kind: 'eyes',
    color: 'red',
    eye: (pen) => {
      line(pen, 0.28, [
        [-0.5, -0.5],
        [0.5, 0.5],
      ])
      line(pen, 0.28, [
        [0.5, -0.5],
        [-0.5, 0.5],
      ])
    },
  },
  loading: {
    kind: 'icon',
    color: 'green',
    animated: true,
    draw: (pen, time) => {
      const dots = 12
      const head = Math.floor(time * 10) % dots
      for (let i = 0; i < dots; i += 1) {
        const age = (head - i + dots) % dots
        pen.globalAlpha = Math.max(0.12, 1 - age / 9)
        const a = (i / dots) * TAU - Math.PI / 2
        pen.beginPath()
        pen.arc(Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0.16, 0, TAU)
        pen.fill()
      }
      pen.globalAlpha = 1
    },
  },
  speaking: {
    kind: 'icon',
    color: 'green',
    animated: true,
    draw: (pen, time, level) => {
      const bars = 11
      const loud = 0.35 + 0.65 * level
      for (let i = 0; i < bars; i += 1) {
        const x = (i - (bars - 1) / 2) * 0.4
        const envelope = 1 - Math.abs(i - (bars - 1) / 2) / bars
        const wave = 0.55 + 0.45 * Math.sin(time * 9 + i * 1.3) * Math.sin(time * 5.3 + i * 0.7)
        bar(pen, x, 0, 0.24, Math.max(0.24, 2.6 * envelope * wave * loud), 0.12)
      }
    },
  },
  alert: { kind: 'icon', color: 'green', draw: (pen) => exclamation(pen, 1.25) },
  warning: {
    kind: 'icon',
    color: 'red',
    draw: (pen) => {
      line(pen, 0.26, [
        [0, -1.25],
        [1.45, 1.1],
        [-1.45, 1.1],
        [0, -1.25],
      ])
      pen.save()
      pen.translate(0, 0.28)
      exclamation(pen, 0.68)
      pen.restore()
    },
  },
  success: {
    kind: 'icon',
    color: 'green',
    draw: (pen) =>
      line(pen, 0.4, [
        [-1.1, 0.05],
        [-0.35, 0.8],
        [1.15, -0.8],
      ]),
  },
  heart: { kind: 'icon', color: 'pink', draw: (pen) => heart(pen, 1.45) },
  // A question mark for each eye, like love's hearts: one big icon was too tall for short, wide
  // screens (Joe's eye band clipped its top).
  question: { kind: 'eyes', color: 'blue', eye: (pen) => questionMark(pen, 0, -0.1, 0.78) },
} as const satisfies Record<string, Face>

export type Expression = keyof typeof FACES

export const EXPRESSIONS = Object.keys(FACES) as Expression[]

export function isExpression(value: unknown): value is Expression {
  return typeof value === 'string' && Object.hasOwn(FACES, value)
}
