#!/usr/bin/env node
// Colour guard: fails on any hard-coded colour in app code. Colours must come
// from theme role tokens (bg-panel, text-muted, border-edge, ...).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, extname, sep, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const PREFIX =
  '(?:bg|text|border(?:-[trblxyse])?|ring-offset|ring|outline|divide|from|via|to|fill|stroke|decoration|placeholder|caret|accent|shadow)'
const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black'
const LEGACY =
  'background|foreground|card-foreground|card|popover-foreground|popover|primary-foreground|primary|secondary-foreground|secondary|muted-foreground|accent-foreground|destructive-foreground|destructive|input|border'
const FORUM =
  'surface-2|surface-3|surface|ok|warn|error|primary|secondary|tertiary|line-2|line|ink-2|ink-3|ink|on-primary|on-error|on-clay|abyss|berry|bloom|clay|ground|leaf|orchid|pollen|sky'

const START = '(?<![\\w-])'
const END = '(?![\\w-])'
const UTILITY_RULES = [
  ['arbitrary', new RegExp(`${START}${PREFIX}-\\[[^\\]\\s]*(?:#|rgb|hsl)[^\\]\\s]*\\]`, 'g')],
  ['palette', new RegExp(`${START}${PREFIX}-(?:${PALETTE})(?:-\\d{2,3})?${END}(?:/\\d+)?`, 'g')],
  ['legacy-name', new RegExp(`${START}${PREFIX}-(?:${LEGACY})${END}(?:/\\d+)?`, 'g')],
  ['legacy-name', new RegExp(`${START}(?:bg|border(?:-[trblxyse])?)-muted${END}(?:/\\d+)?`, 'g')],
  ['forum-name', new RegExp(`${START}${PREFIX}-(?:${FORUM})${END}(?:/\\d+)?`, 'g')],
]
const DARK = new RegExp(`${START}dark:[^\\s"'\`}]+`, 'g')
const LITERAL = [
  /(?<![\w&#/])(?<!(?:href|to|src)=["'{`])(?<!url\((?:["'])?)#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g,
  /(?<![\w-])(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color-mix)\([^)]*\)/g,
]

function blankComments(source, filename) {
  const keepNewlines = (m) => m.replace(/[^\n]/g, ' ')
  let out = source.replace(/\/\*[\s\S]*?\*\//g, keepNewlines)
  if (extname(filename) !== '.css') {
    out = out.replace(/(^|[^:\\])\/\/[^\n]*/g, (m, p) => p + keepNewlines(m.slice(p.length)))
  }
  return out
}

/** @returns {{line: number, match: string, reason: string}[]} */
export function findColourViolations(source, filename) {
  const text = blankComments(source, filename)
  const found = []
  const taken = [] // [start, end) ranges already reported
  const overlaps = (s, e) => taken.some(([a, b]) => s < b && e > a)
  const add = (re, reason) => {
    for (const m of text.matchAll(re)) {
      const s = m.index
      const e = s + m[0].length
      if (overlaps(s, e)) continue
      taken.push([s, e])
      found.push({ index: s, match: m[0], reason })
    }
  }
  add(DARK, 'dark-variant')
  for (const [reason, re] of UTILITY_RULES) add(re, reason)
  for (const re of LITERAL) add(re, 'literal')
  found.sort((a, b) => a.index - b.index)
  return found.map(({ index, match, reason }) => ({
    line: text.slice(0, index).split('\n').length,
    match,
    reason,
  }))
}

const EXTENSIONS = new Set(['.js', '.jsx', '.ts', '.tsx', '.css', '.html'])
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SKIP = (abs) => {
  const rel = relative(ROOT, abs)
  return (
    rel.startsWith(`src${sep}forum${sep}`) ||
    rel === `src${sep}styles${sep}tokens.css` ||
    // the phone app's practice sessions, which have colours of their own
    rel === `src${sep}practice${sep}practice.css` ||
    // holds exact hex values on purpose (contrast and value tests)
    rel === `src${sep}styles${sep}tokens.test.ts` ||
    // pixels painted on the tutor robot's face screen: a 3D texture, the
    // same in every theme, so it cannot use theme tokens
    rel === `src${sep}components${sep}tutor${sep}faces.ts`
  )
}

function* walk(path) {
  if (statSync(path).isDirectory()) {
    for (const name of readdirSync(path).sort()) yield* walk(join(path, name))
  } else if (EXTENSIONS.has(extname(path))) {
    yield path
  }
}

function main(argv) {
  const roots = argv.length ? argv : [join(ROOT, 'src')]
  for (const r of roots) {
    if (!existsSync(r)) {
      console.error(`check-colours: path not found: ${r}`)
      return 2
    }
  }
  const counts = {}
  let total = 0
  for (const root of roots) {
    for (const file of walk(root)) {
      const rel = relative(process.cwd(), file)
      if (SKIP(resolve(file))) continue
      for (const v of findColourViolations(readFileSync(file, 'utf8'), file)) {
        console.log(`${rel}:${v.line}: ${v.match} (${v.reason})`)
        counts[v.reason] = (counts[v.reason] ?? 0) + 1
        total += 1
      }
    }
  }
  const by = Object.entries(counts).map(([k, n]) => `${k}=${n}`).join(' ')
  console.log(`${total} colour violation(s)${by ? ` [${by}]` : ''}`)
  return total ? 1 : 0
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)))
}
