#!/usr/bin/env node
// Renders the woven cloth behind the landing page's closing section from maths
// alone. No source image.
//
//   node scripts/render-landing-art.mjs cloth
//
// Writes src/assets/landing/cloth.webp. Needs `cwebp` on the PATH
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

/** Renders `shade(x, y) -> [r, g, b]` (linear light, 0..1+) with 4x4 supersampling. */
function render(name, W, H, shade, quality) {
  const px = Buffer.alloc(W * H * 3)
  const offs = [0.125, 0.375, 0.625, 0.875]
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0
      let g = 0
      let b = 0
      for (const oy of offs) {
        for (const ox of offs) {
          const c = shade((x + ox) / W, (y + oy) / H, W / H)
          r += c[0] / 4
          g += c[1] / 4
          b += c[2] / 4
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
  // a second, narrower fold beside the main ridge
  const d3 = d + 0.085 + 0.02 * Math.sin(X * 3.1)
  const crease = 0.05 * Math.exp(-(d3 * d3) / (0.045 * 0.045)) * smooth(0.15, 0.5, x) * (1 - smooth(0.7, 0.95, x))
  return main + second + swell + crease
}

function cloth(x, y, aspect) {
  const e = 0.002
  const h = clothHeight(x, y, aspect)
  const hx = (clothHeight(x + e, y, aspect) - clothHeight(x - e, y, aspect)) / (2 * e * aspect)
  const hy = (clothHeight(x, y + e, aspect) - clothHeight(x, y - e, aspect)) / (2 * e)
  // surface normal and a low light grazing in from the lower left
  let nx = -hx
  let ny = -hy
  let nz = 0.6
  const nl = Math.hypot(nx, ny, nz)
  nx /= nl
  ny /= nl
  nz /= nl
  const L = [-0.5, 0.74, 0.45]
  const ll = Math.hypot(...L)
  const diff = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / ll)
  // A soft falloff and a little fill, so the far side of a fold shades off instead of cutting to black.
  const lit = Math.pow(diff, 4.0) * 1.45 + 0.007 + Math.pow(diff, 26) * 1.1

  // Focus: sharp along the main ridge, soft away from it.
  const focus = clamp(1 - Math.abs(h - 0.2) * 3.2 - Math.abs(x - 0.42) * 0.7)
  const sharp = smooth(0.0, 0.75, focus)

  // The weave: warp and weft threads cross in a checkerboard, each cell showing
  // the thread that lies on top. The pitch shrinks toward the top (further
  // away) and the pattern slides with the height so it follows the folds.
  const scale = mix(236, 176, smooth(0, 1, y))
  const s = (x * aspect + h * 0.08) * scale + y * scale * 0.22
  const t = (y + h * 0.07) * scale * 0.95 - x * aspect * scale * 0.12
  const ci = Math.floor(s)
  const ri = Math.floor(t)
  const fs = s - ci - 0.5
  const ft = t - ri - 0.5
  const warp = (ci + ri) & 1
  const knot = Math.exp(-2.2 * (warp ? (fs * fs) / 0.075 + (ft * ft) / 0.26 : (fs * fs) / 0.26 + (ft * ft) / 0.075))
  // No two threads catch the light alike.
  const thread = Math.pow(knot, 1.2) * (warp ? 1 : 0.72) * (0.78 + 0.44 * hash(ci, ri))
  const weave = mix(0.3, 0.06 + 1.15 * thread, sharp) // blurred cloth is its average tone
  const glint = sharp * Math.pow(knot, 7) * Math.pow(diff, 7) * 2.6

  const base = [0.004, 0.03, 0.2]
  const high = [0.008, 0.12, 1.0]
  const k = lit * weave
  const amb = 0.002 * weave
  return [
    (0.0002 + base[0] * lit + high[0] * k + glint * 0.3 + amb * 0.1) * 4.0,
    (0.0004 + base[1] * lit * 0.3 + high[1] * k + glint * 0.7 + amb * 0.4) * 4.0,
    (0.0016 + base[2] * lit * 0.3 + high[2] * k + glint + amb) * 4.0,
  ]
}

const which = process.argv[2]
if (!which || which === 'cloth') render('cloth', 2400, 1200, cloth, 80)
