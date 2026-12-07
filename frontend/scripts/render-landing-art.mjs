#!/usr/bin/env node
// Renders the two background pictures of the landing page from maths alone:
// fluted glass (hero) and woven cloth (closing section). No source images.
//
//   node scripts/render-landing-art.mjs [flute|cloth]
//
// Writes src/assets/landing/{flute,cloth}.webp. Needs `cwebp` on the PATH
// (brew install webp). Rerun only when the look should change; the .webp
// files are committed.
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../src/assets/landing')
mkdirSync(OUT, { recursive: true })

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const mix = (a, b, t) => a + (b - a) * t
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const gauss = (dx, dy, rx, ry) => Math.exp(-((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry)))
// Cheap repeatable noise for film grain (stops banding in the dark gradients).
const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}

/** Renders `shade(x, y) -> [r, g, b]` (linear light, 0..1+) with 2x2 supersampling. */
function render(name, W, H, shade, quality) {
  const px = Buffer.alloc(W * H * 3)
  const offs = [0.25, 0.75]
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0
      let g = 0
      let b = 0
      for (const oy of offs) {
        for (const ox of offs) {
          const c = shade((x + ox) / W, (y + oy) / H, W / H)
          r += c[0]
          g += c[1]
          b += c[2]
        }
      }
      const grain = (hash(x, y) - 0.5) * 0.012
      const i = (y * W + x) * 3
      // Filmic shoulder, then display gamma.
      const tone = (v) => Math.pow(clamp(1 - Math.exp(-1.35 * Math.max(0, v / 4))), 1 / 2.2) + grain
      px[i] = Math.round(clamp(tone(r)) * 255)
      px[i + 1] = Math.round(clamp(tone(g)) * 255)
      px[i + 2] = Math.round(clamp(tone(b)) * 255)
    }
  }
  const ppm = join(tmpdir(), `${name}-${process.pid}.ppm`)
  writeFileSync(ppm, Buffer.concat([Buffer.from(`P6\n${W} ${H}\n255\n`), px]))
  const out = join(OUT, `${name}.webp`)
  execFileSync('cwebp', ['-quiet', '-q', String(quality), '-m', '6', ppm, '-o', out])
  rmSync(ppm)
  console.log('wrote', out)
}

// ---------------------------------------------------------------- flute

// The light behind the glass: a hot cyan core, a diagonal sweep, a blue body
// and a dark shape in front of it, so the ribs have something to bend.
function fluteLight(x, y) {
  let r = 0
  let g = 0
  let b = 0
  const add = (k, cr, cg, cb) => {
    r += k * cr
    g += k * cg
    b += k * cb
  }
  // blue body
  add(gauss(x - 0.6, y - 0.42, 0.36, 0.34) * 0.5, 0.01, 0.16, 1.0)
  add(gauss(x - 0.9, y - 0.62, 0.22, 0.3) * 0.75, 0.03, 0.3, 1.0)
  // hot core, upper middle
  add(gauss(x - 0.56, y - 0.22, 0.17, 0.2) * 1.5, 0.1, 0.72, 1.0)
  add(gauss(x - 0.56, y - 0.2, 0.06, 0.08) * 0.7, 0.45, 0.92, 1.0)
  // diagonal sweep from lower left up to the right
  const t = (x - 0.14) * 0.92 + (0.66 - y) * 0.39 // along the sweep
  const d = (x - 0.14) * -0.39 + (0.66 - y) * 0.92 // across it
  const along = smooth(-0.02, 0.1, t) * (1 - smooth(0.5, 0.74, t))
  add(Math.exp(-(d * d) / (0.06 * 0.06)) * along * 1.25, 0.12, 0.78, 1.0)
  add(Math.exp(-(d * d) / (0.02 * 0.02)) * along * 0.45, 0.5, 0.92, 1.0)
  // the dark shape in front of the light
  const hole = 1 - 0.96 * gauss(x - 0.45, y - 0.66, 0.17, 0.1) - 0.5 * gauss(x - 0.3, y - 0.36, 0.14, 0.12)
  const k = clamp(hole)
  // falloff to black at the outer edges
  const edge = smooth(0.0, 0.3, x) * smooth(1.0, 0.7, y) * smooth(-0.1, 0.12, y) * (1 - 0.5 * smooth(0.8, 1.05, x))
  return [r * k * edge, g * k * edge, b * k * edge]
}

// Rib edges: uneven widths, a little narrower toward the left.
const RIB_EDGES = (() => {
  const edges = [0]
  let x = 0
  let i = 0
  while (x < 1.2) {
    const w = 0.0235 * (0.82 + 0.3 * x) * (1 + 0.16 * Math.sin(i * 1.9) + 0.08 * Math.sin(i * 4.3 + 1))
    x += w
    edges.push(x)
    i++
  }
  return edges
})()

function flute(x, y) {
  let i = 0
  while (RIB_EDGES[i + 1] < x) i++
  const x0 = RIB_EDGES[i]
  const w = RIB_EDGES[i + 1] - x0
  const u = ((x - x0) / w) * 2 - 1 // -1..1 across the rib
  // A convex rib is a lens: it shows a wider, mirrored slice of what is behind.
  const lens = Math.sin(u * 1.2) / Math.sin(1.2)
  const sx = x0 + w / 2 - lens * w * 2.3
  const sy = y + 0.006 * Math.sin(i * 2.7)
  let [r, g, b] = fluteLight(sx, sy)
  // Shape of the rib itself: dark seam on the left, lit face, bright line near the right edge.
  const face = 0.34 + 0.86 * smooth(-1.0, 0.75, u) - 0.5 * smooth(0.9, 1.0, u)
  const seam = smooth(-1.0, -0.86, u)
  const k = face * (0.3 + 0.7 * seam)
  const lum = r * 0.2 + g * 0.7 + b * 0.1
  const spec = Math.exp(-((u - 0.8) * (u - 0.8)) / 0.004) * (0.5 * lum + 0.03)
  r = r * k + spec * 0.7
  g = g * k + spec * 0.95
  b = b * k + spec
  // a faint cool sheen so unlit glass is not pure black
  const sheen = 0.006 * smooth(-1, 0.8, u) * smooth(1.0, 0.3, y)
  return [(r + sheen * 0.3) * 1.9, (g + sheen * 0.6) * 1.9, (b + sheen) * 1.9]
}

// ---------------------------------------------------------------- cloth

// Height of the cloth: one strong ridge on an S curve plus slow swells.
function clothHeight(x, y, aspect) {
  const X = x * aspect
  const ridge = (px) => 0.6 - 0.24 * Math.tanh((px - 0.9 * aspect * 0.5) * 1.5) + 0.05 * Math.sin(px * 2.2)
  const d = y - ridge(X)
  const main = 0.2 * Math.exp(-(d * d) / (0.11 * 0.11))
  const d2 = y - (0.24 + 0.1 * Math.sin(X * 1.5 + 1.2))
  const second = 0.07 * Math.exp(-(d2 * d2) / (0.16 * 0.16))
  const swell = 0.035 * Math.sin(X * 2.6 + y * 3.3) + 0.02 * Math.sin(X * 5.1 - y * 4.0 + 2.0)
  return main + second + swell
}

function cloth(x, y, aspect) {
  const e = 0.002
  const h = clothHeight(x, y, aspect)
  const hx = (clothHeight(x + e, y, aspect) - clothHeight(x - e, y, aspect)) / (2 * e * aspect)
  const hy = (clothHeight(x, y + e, aspect) - clothHeight(x, y - e, aspect)) / (2 * e)
  // surface normal and a low light grazing in from the lower left
  let nx = -hx
  let ny = -hy
  let nz = 0.42
  const nl = Math.hypot(nx, ny, nz)
  nx /= nl
  ny /= nl
  nz /= nl
  const L = [-0.5, 0.74, 0.45]
  const ll = Math.hypot(...L)
  const diff = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / ll)
  const lit = Math.pow(diff, 5) * 1.7

  // Focus: sharp along the main ridge, soft away from it.
  const focus = clamp(1 - Math.abs(h - 0.2) * 3.2 - Math.abs(x - 0.42) * 0.7)
  const sharp = smooth(0.0, 0.75, focus)

  // The weave: thread crossings on a staggered lattice, in cloth coordinates
  // that slide with the height so the pattern follows the folds.
  const scale = 250 * (1 + 0.55 * (y - 0.5))
  const s = (x * aspect + h * 0.22) * scale * 0.5 + (y - h * 0.12) * scale * 0.28
  const t = (y + h * 0.3) * scale * 0.86 - x * aspect * scale * 0.2
  const row = Math.floor(t)
  const fs = s + (row % 2 ? 0.5 : 0)
  const cs = fs - Math.floor(fs) - 0.5
  const ct = t - row - 0.5
  const knot = clamp(1 - (cs * cs) / 0.12 - (ct * ct) / 0.17)
  const thread = Math.pow(knot, 1.4)
  const weave = mix(0.3, 0.04 + 1.3 * thread, sharp) // blurred cloth is its average tone
  const glint = sharp * Math.pow(knot, 6) * Math.pow(diff, 5) * 1.3

  const base = [0.012, 0.045, 0.2]
  const high = [0.035, 0.2, 1.0]
  const k = lit * weave
  const amb = 0.0025 * weave
  return [
    (0.0002 + base[0] * lit + high[0] * k + glint * 0.45 + amb * 0.2) * 4.6,
    (0.0005 + base[1] * lit * 0.3 + high[1] * k + glint * 0.75 + amb * 0.5) * 4.6,
    (0.0016 + base[2] * lit * 0.3 + high[2] * k + glint + amb) * 4.6,
  ]
}

const which = process.argv[2]
if (!which || which === 'flute') render('flute', 1800, 1400, flute, 84)
if (!which || which === 'cloth') render('cloth', 2400, 1200, cloth, 80)
