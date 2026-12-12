import type { Expression } from './faces'
import type { FaceScreen } from './faceScreen'

// Floater's face: pixel art on a grid of cells, one canvas pixel each. The
// heart is a drawing; every other face is a text emoticon turned into cells.

export interface FloaterLayout {
  /** Width of the screen divided by its height. */
  uvAspect: number
  /** The lit screen behind the face, and the face itself. */
  screenColor: string
  faceColor: string
}

/** The screen is this many cells across; its height follows from its shape. */
export const FLOATER_CELLS_WIDE = 152

export const HEART = 'heart'

/**
 * What he shows for each of the tutor's expressions: the heart, or an
 * emoticon. All are plain keyboard characters, so they look alike everywhere.
 */
export const FLOATER_FACES: Record<Expression, string> = {
  neutral: HEART,
  happy: ':)',
  glance: '>_>',
  joy: '^o^',
  wink: ';)',
  surprised: ':O',
  thinking: ':/',
  worried: ':S',
  sad: ':(',
  angry: '>:(',
  sleepy: '-_-',
  love: HEART,
  starstruck: '*_*',
  dizzy: '@_@',
  error: 'x_x',
  loading: '...',
  speaking: ':D',
  alert: '!',
  warning: '!!',
  success: '^_^',
  heart: HEART,
  question: '?',
}

const HEART_ROWS = [
  '..XX...XX..',
  '.XXXX.XXXX.',
  'XXXXXXXXXXX',
  'XXXXXXXXXXX',
  '.XXXXXXXXX.',
  '..XXXXXXX..',
  '...XXXXX...',
  '....XXX....',
  '.....X.....',
]
/** Each mark of the heart covers this many cells each way. */
const HEART_SCALE = 8

/** Text is drawn this many times too big, then shrunk, so cells get clean edges. */
const OVERSAMPLE = 4
/** A cell lights when the shrunk text covers it at least this much (0-255). */
const INK_THRESHOLD = 96
// Menlo first, as in his clip viewer; the rest stand in where it is missing.
const FONT = '"Menlo", "Consolas", "DejaVu Sans Mono", ui-monospace, monospace'

/** Says which cells an emoticon lights: one number per cell, row by row, above zero when lit. */
export type Rasterise = (text: string, cellsWide: number, cellsHigh: number) => ArrayLike<number>

/** Sets the text as large as fits and reads back which cells it covers. */
function rasteriseWithCanvas(): Rasterise {
  const big = document.createElement('canvas')
  const small = document.createElement('canvas')
  return (text, cellsWide, cellsHigh) => {
    big.width = cellsWide * OVERSAMPLE
    big.height = cellsHigh * OVERSAMPLE
    small.width = cellsWide
    small.height = cellsHigh
    const bigPen = big.getContext('2d')
    const smallPen = small.getContext('2d', { willReadFrequently: true })
    const lit = new Uint8Array(cellsWide * cellsHigh)
    if (!bigPen || !smallPen) return lit
    bigPen.textAlign = 'center'
    bigPen.textBaseline = 'middle'
    // Only the ink's coverage is read back, so any solid colour does.
    bigPen.fillStyle = 'white'
    let size = big.height * 0.5
    bigPen.font = `bold ${size}px ${FONT}`
    size *= Math.min(1, (big.width * 0.9) / bigPen.measureText(text).width)
    bigPen.font = `bold ${size}px ${FONT}`
    bigPen.fillText(text, big.width / 2, big.height / 2)
    smallPen.drawImage(big, 0, 0, cellsWide, cellsHigh)
    const ink = smallPen.getImageData(0, 0, cellsWide, cellsHigh).data
    for (let cell = 0; cell < lit.length; cell++) lit[cell] = ink[cell * 4 + 3] > INK_THRESHOLD ? 1 : 0
    return lit
  }
}

/**
 * Paints Floater's face onto a canvas of `width` by `height` cells. His
 * faces are still pictures: no blinking, and his eyes do not follow a gaze.
 */
export function createFloaterFace(
  ctx: Pick<CanvasRenderingContext2D, 'fillStyle' | 'fillRect'>,
  width: number,
  height: number,
  layout: FloaterLayout,
  rasterise: Rasterise = rasteriseWithCanvas(),
): FaceScreen {
  let showing: Expression = 'neutral'
  let dirty = true
  // Each emoticon is turned into cells once; the heart needs no text.
  const drawn = new Map<string, ArrayLike<number>>()

  const paint = (): void => {
    ctx.fillStyle = layout.screenColor
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = layout.faceColor
    const face = FLOATER_FACES[showing]
    if (face === HEART) {
      const left = Math.round((width - HEART_ROWS[0].length * HEART_SCALE) / 2)
      const top = Math.round((height - HEART_ROWS.length * HEART_SCALE) / 2)
      HEART_ROWS.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          if (row[x] === 'X') ctx.fillRect(left + x * HEART_SCALE, top + y * HEART_SCALE, HEART_SCALE, HEART_SCALE)
        }
      })
      return
    }
    let lit = drawn.get(face)
    if (!lit) {
      lit = rasterise(face, width, height)
      drawn.set(face, lit)
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (lit[y * width + x] > 0) ctx.fillRect(x, y, 1, 1)
      }
    }
  }

  return {
    setExpression(expression) {
      if (expression === showing) return
      showing = expression
      dirty = true
    },
    setGaze() {},
    gazing: false,
    get showing() {
      return showing
    },
    update() {
      if (!dirty) return false
      paint()
      dirty = false
      return true
    },
  }
}
