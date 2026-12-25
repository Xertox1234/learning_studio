// Every HTML puzzle in content/courses, in every state a learner can pass through: the code
// must be followed exactly, and the sentence may name only tags that are already there.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { elementFor, fillSource, linkPage, type PageLink } from './pageLink'
import { plainText, runOnSentence, sentenceFor, untaggedSentence, type Sentence } from './pageSentence'

interface Card {
  type: string
  language?: string
  title?: string
  template?: string
  solutions?: Record<string, string | string[]>
  choices?: Record<string, string[]>
  distractors?: string[]
  value?: Card
}
type Answers = Record<string, string>
interface State {
  answers: Answers
  changed: string | null
}

const COURSES = path.resolve(import.meta.dirname, '../../../../content/courses')

function cardsIn(value: unknown): Card[] {
  if (Array.isArray(value)) return value.flatMap(cardsIn)
  if (!value || typeof value !== 'object') return []
  const card = value as Card
  if (typeof card.template === 'string') return [card]
  return Object.values(value).flatMap(cardsIn)
}

const kindOf = (card: Card): string => /\{\{(BLANK|CHOICE|SLOT)_/.exec(card.template ?? '')?.[1] ?? ''

/** From empty to solved, a gap at a time: typed letter by letter, or piece by piece, with the wrong ones tried. */
function states(card: Card): State[] {
  const kind = kindOf(card)
  const ids = [...new Set([...card.template!.matchAll(/\{\{((?:BLANK|CHOICE|SLOT)_\d+)\}\}/g)].map((m) => m[1]))]
  const all: State[] = []
  const solved: Answers = {}
  all.push({ answers: {}, changed: null })
  for (const id of ids) {
    const n = id.slice(id.indexOf('_') + 1)
    const right = card.solutions![n]
    const tries: string[] = []
    if (kind === 'SLOT') {
      const bank = [...new Set([...Object.values(card.solutions!).flat(), ...(card.distractors ?? [])])]
      let held = ''
      for (const piece of right as string[]) {
        for (const other of bank) tries.push(held + other)
        held += piece
        tries.push(held)
      }
    } else if (kind === 'CHOICE') tries.push(...(card.choices?.[n] ?? []))
    else for (let i = 1; i <= right.length; i++) tries.push((right as string).slice(0, i))
    const full = Array.isArray(right) ? right.join('') : right
    // Each also as the only answer given, for a learner who fills the gaps out of order.
    for (const t of tries) all.push({ answers: { ...solved, [id]: t }, changed: id }, { answers: { [id]: t }, changed: id })
    solved[id] = full
    all.push({ answers: { ...solved }, changed: id })
  }
  return all
}

const puzzles = readdirSync(COURSES, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.json') && /(lessons|pool)\//.test(f))
  .sort()
  .flatMap((file) =>
    cardsIn(JSON.parse(readFileSync(path.join(COURSES, file), 'utf8')))
      .filter((c) => c.language === 'html' && kindOf(c) !== '')
      .map((card, i) => ({ name: `${file} #${i + 1}`, card })),
  )

const say = (link: PageLink, changed: string | null): Sentence | null => {
  const e = elementFor(link, changed)
  return runOnSentence(link) ?? (e ? sentenceFor(link, e) : untaggedSentence(link))
}

/** The names of the tags in some code, `/` kept: `<p>` and `</p>` are different things to give away. */
const tagsIn = (code: string): string[] => code.match(/<\/?[a-z][^\s<>/]*/gi) ?? []

describe('every HTML puzzle in the courses', () => {
  it('finds them', () => {
    expect(puzzles.filter((p) => p.name.startsWith('html/lessons/')).length).toBeGreaterThan(50)
  })

  it.each(puzzles)('$name is followed and never names a tag that is not there', ({ card }) => {
    for (const { answers, changed } of states(card)) {
      const link = linkPage(fillSource(card.template!, (id) => answers[id] ?? ''))
      const { text } = link.source
      expect(link.followed, text).toBe(true)
      for (const e of link.elements) {
        const sentence = sentenceFor(link, e)
        for (const part of sentence ?? []) {
          if (typeof part === 'string') expect(part).not.toMatch(/[<>]/)
          else for (const tag of tagsIn(part.code)) expect(tagsIn(text), `${plainText(sentence!)}\n${text}`).toContain(tag)
        }
      }
      for (const part of say(link, changed) ?? []) {
        if (typeof part !== 'string' && part.code !== '>') expect(text).toContain(part.code.replace(/ …>$/, ''))
      }
    }
  })
})
