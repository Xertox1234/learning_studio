// Turn each content shape into one PuzzleSpec. The value shapes are what
// `serialize_streamfield` (lesson blocks) and the exercise detail view send.
// Parsers never throw: bad data comes back as { ok: false, error } so one
// broken puzzle cannot take a whole lesson down.
//
// What makes a puzzle refuse to show, in one place because the server has its own
// copies for authors (puzzle_problems in apps/blog/models.py, the course importer in
// apps/blog/course_import and the create-exercise skill): a rule changed here has to
// be changed there as well, with an example in puzzle-examples.json, which the tests
// here and on the server check.
//   - the template has none of its own kind's placeholders;
//   - the template holds any other `{{`: another kind, a bad number, an unclosed
//     one, or code that really uses `{{`. Left in, it would be part of an answer
//     marked correct;
//   - a gap has no answer, or a CHOICE answer is not among its choices;
//   - a piece is empty or only spaces;
//   - two different pieces look the same once trimmed (`" in "` and `"in"`): the
//     bank shows trimmed text, but grading compares the exact text.
// A solution whose placeholder is not in the template is ignored.

import type { BlankDef, Expected, ParseResult, PuzzleLanguage, PuzzleSpec, Token } from './types'

type Placeholder = 'BLANK' | 'SLOT' | 'CHOICE'
type Loose = Record<string, unknown> | undefined | null

const LANGUAGES: readonly PuzzleLanguage[] = ['python', 'javascript', 'html', 'css', 'java', 'cpp']

function language(value: unknown): PuzzleLanguage {
  return LANGUAGES.find((l) => l === value) ?? 'python'
}

function normalise(template: string | undefined): string {
  return (template ?? '').replace(/\r\n?/g, '\n')
}

interface Found {
  id: string
  n: string
}

/**
 * The distinct placeholders, in order of first use. A placeholder used twice is
 * one blank shown in two places (both widgets read the same answer).
 */
function findPlaceholders(template: string, kind: Placeholder): Found[] {
  const re = new RegExp(`\\{\\{${kind}_(\\d+)\\}\\}`, 'g')
  const seen = new Map<string, Found>()
  for (const m of template.matchAll(re)) {
    const id = `${kind}_${m[1]}`
    if (!seen.has(id)) seen.set(id, { id, n: m[1] })
  }
  return [...seen.values()]
}

/** The first `{{…}}` in the template that is not a gap of this kind, for the error; null when there is none. */
function strayPlaceholder(template: string, kind: Placeholder): string | null {
  // A newline in each gap's place, so the braces around a gap can't join up into a new `{{`.
  const rest = template.replace(new RegExp(`\\{\\{${kind}_\\d+\\}\\}`, 'g'), '\n')
  return /\{\{[^\n}]{0,40}\}{0,2}/.exec(rest)?.[0] ?? null
}

/** Two different pieces that the bank would show with the same label, or null. */
function lookalikes(texts: readonly string[]): [string, string] | null {
  const byLabel = new Map<string, string>()
  for (const text of texts) {
    const label = text.trim()
    const seen = byLabel.get(label)
    if (seen !== undefined && seen !== text) return [seen, text]
    byLabel.set(label, text)
  }
  return null
}

function isMissing(v: unknown): boolean {
  return v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)
}

function asList(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x) => x !== null && x !== undefined).map(String)
  return isMissing(v) ? [] : [String(v)]
}

/** Join the per-blank notes in blank order. */
function joinNotes(found: Found[], notes: Loose): string {
  return found
    .map((f) => notes?.[f.n])
    .filter((v) => typeof v === 'string' && v.trim() !== '')
    .join(' ')
}

/** A string hash (FNV-1a), so a template always gets the same shuffle. */
function hash(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled<T>(items: readonly T[], seed: number): T[] {
  const out = [...items]
  const rand = mulberry32(seed)
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const noAnswer = (id: string): ParseResult => ({
  ok: false,
  error: `This puzzle can't be shown: ${id} has no answer.`,
})

/** The author's text with trailing newlines trimmed; undefined when missing or only whitespace. */
function outputText(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || raw.trim() === '') return undefined
  return raw.replace(/[\r\n]+$/, '')
}

function buildSpec(
  kind: Placeholder,
  template: string,
  lang: PuzzleLanguage,
  found: Found[],
  expected: Record<string, Expected>,
  tokenTexts: string[],
  explanation: string,
  expectedOutput?: string,
): ParseResult {
  if (found.length === 0) return { ok: false, error: 'This puzzle has no blanks.' }
  const stray = strayPlaceholder(template, kind)
  if (stray !== null) {
    return { ok: false, error: `This puzzle can't be shown: ${stray} in its code is not one of its blanks.` }
  }
  if (tokenTexts.some((t) => t.trim() === '')) {
    return { ok: false, error: "This puzzle can't be shown: one of its tokens is empty." }
  }
  const alike = lookalikes(tokenTexts)
  if (alike) {
    const [a, b] = alike.map((t) => JSON.stringify(t))
    return { ok: false, error: `This puzzle can't be shown: its pieces ${a} and ${b} look the same.` }
  }
  const blanks: BlankDef[] = found.map((f, i) => {
    const e = expected[f.id]
    return e.kind === 'text'
      ? { id: f.id, kind: 'text', size: Math.max(4, ...e.accepted.map((a) => a.length)), position: i + 1 }
      : { id: f.id, kind: 'slot', size: e.tokens.length, position: i + 1 }
  })
  const tokens: Token[] = shuffled(tokenTexts, hash(template)).map((text, id) => ({ id, text }))
  const spec: PuzzleSpec = { language: lang, template, blanks, tokens, expected, explanation }
  if (expectedOutput !== undefined) spec.expectedOutput = expectedOutput
  return { ok: true, spec }
}

/** Typed blanks shared by the fill-blank block and fill-blank exercises. */
function textPuzzle(
  rawTemplate: string | undefined,
  rawLanguage: unknown,
  solutions: Loose,
  alternatives: Loose,
  explanation: (found: Found[]) => string,
  expectedOutput?: string,
): ParseResult {
  const template = normalise(rawTemplate)
  const found = findPlaceholders(template, 'BLANK')
  const expected: Record<string, Expected> = {}
  for (const f of found) {
    const sol = solutions?.[f.n]
    // Trimmed like the learner's answer, so a stored stray space can't make one unreachable.
    if (isMissing(sol) || String(sol).trim() === '') return noAnswer(f.id)
    const accepted = [
      ...new Set([String(sol), ...asList(alternatives?.[f.n])].map((a) => a.trim()).filter((a) => a !== '')),
    ]
    expected[f.id] = { kind: 'text', accepted }
  }
  return buildSpec(
    'BLANK',
    template,
    language(rawLanguage),
    found,
    expected,
    [],
    explanation(found),
    expectedOutput,
  )
}

export function fromFillBlankBlock(v: {
  language?: string
  template: string
  solutions: Record<string, unknown>
  alternative_solutions?: Record<string, unknown>
  ai_hints?: Record<string, unknown>
  expected_output?: string
}): ParseResult {
  return textPuzzle(
    v.template,
    v.language,
    v.solutions,
    v.alternative_solutions,
    (found) => joinNotes(found, v.ai_hints),
    outputText(v.expected_output),
  )
}

export function fromMultipleChoiceBlock(v: {
  language?: string
  template: string
  choices: Record<string, unknown>
  solutions: Record<string, unknown>
  ai_explanations?: Record<string, unknown>
  expected_output?: string
}): ParseResult {
  const template = normalise(v.template)
  const found = findPlaceholders(template, 'CHOICE')
  const expected: Record<string, Expected> = {}
  // One token per distinct option, plus a copy for each extra blank sharing an answer.
  const counts = new Map<string, number>()
  const answers = new Map<string, number>()
  for (const f of found) {
    const sol = v.solutions?.[f.n]
    if (isMissing(sol)) return noAnswer(f.id)
    const answer = String(sol)
    const options = asList(v.choices?.[f.n])
    if (!options.includes(answer)) {
      return { ok: false, error: `This puzzle can't be shown: ${f.id}'s answer is not one of its choices.` }
    }
    for (const o of options) counts.set(o, Math.max(counts.get(o) ?? 0, 1))
    answers.set(answer, (answers.get(answer) ?? 0) + 1)
    expected[f.id] = { kind: 'slot', tokens: [answer] }
  }
  for (const [text, n] of answers) counts.set(text, Math.max(counts.get(text) ?? 0, n))
  const tokenTexts = [...counts].flatMap(([text, n]) => Array<string>(n).fill(text))
  return buildSpec(
    'CHOICE',
    template,
    language(v.language),
    found,
    expected,
    tokenTexts,
    joinNotes(found, v.ai_explanations),
    outputText(v.expected_output),
  )
}

export function fromTapBuildBlock(v: {
  language?: string
  template: string
  solutions: Record<string, unknown>
  distractors?: unknown
  explanation?: string
  expected_output?: string
}): ParseResult {
  const template = normalise(v.template)
  const found = findPlaceholders(template, 'SLOT')
  const expected: Record<string, Expected> = {}
  const tokenTexts: string[] = []
  for (const f of found) {
    const tokens = asList(v.solutions?.[f.n])
    if (tokens.length === 0) return noAnswer(f.id)
    expected[f.id] = { kind: 'slot', tokens }
    tokenTexts.push(...tokens)
  }
  tokenTexts.push(...(Array.isArray(v.distractors) ? asList(v.distractors) : []))
  return buildSpec(
    'SLOT',
    template,
    language(v.language),
    found,
    expected,
    tokenTexts,
    v.explanation ?? '',
    outputText(v.expected_output),
  )
}

export function fromExercise(e: {
  template?: string
  template_code?: string
  solutions?: Record<string, unknown>
  alternativeSolutions?: Record<string, unknown>
  programming_language?: string
}): ParseResult {
  return textPuzzle(
    e.template || e.template_code,
    e.programming_language,
    e.solutions,
    e.alternativeSolutions,
    () => '',
  )
}
