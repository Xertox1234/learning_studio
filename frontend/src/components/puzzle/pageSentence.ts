// The one sentence under the linked code and page: what the selected element does right
// now. It is made only from the parsed code, never from the answer, and it names only tags
// that are in the code. Where no true sentence is known it is null, and nothing is shown.

import { cameTooLate, isHeading, lastOf, type PageElement, type PageLink, type PageToken } from './pageLink'

/** Plain words, and symbols from the code. */
export type SentencePart = string | { code: string }
export type Sentence = SentencePart[]

interface Words {
  /** On the name tag. */
  label: string
  noun: string
  a: string
}

const WORDS: Record<string, Words> = {
  p: { label: 'Paragraph', noun: 'paragraph', a: 'a paragraph' },
  ul: { label: 'Bulleted list', noun: 'bulleted list', a: 'a bulleted list' },
  ol: { label: 'Numbered list', noun: 'numbered list', a: 'a numbered list' },
  li: { label: 'List item', noun: 'item', a: 'an item' },
  strong: { label: 'Important', noun: 'important part', a: 'an important part' },
  em: { label: 'Stressed', noun: 'stressed part', a: 'a stressed part' },
  a: { label: 'Link', noun: 'link', a: 'a link' },
  img: { label: 'Picture', noun: 'picture', a: 'a picture' },
}
const HEADING: Words = { label: 'Heading', noun: 'heading', a: 'a heading' }

const wordsFor = (name: string): Words | undefined =>
  isHeading(name) ? HEADING : Object.hasOwn(WORDS, name) ? WORDS[name] : undefined

/** What the name tag on the page says. */
export function labelFor(name: string): string {
  return wordsFor(name)?.label ?? `<${name}>`
}

const LONGEST = 24

/** A tag as it is written; a long one keeps its name only. */
function shown(link: PageLink, t: PageToken): SentencePart {
  const raw = link.source.text.slice(t.from, t.to)
  if (raw.length <= LONGEST && !raw.includes('\n')) return { code: raw }
  return { code: `${raw.slice(0, t.name.length + (t.kind === 'close' ? 2 : 1))} …>` }
}

const isUnknown = (e: PageElement): boolean => e.nodes[0] instanceof HTMLUnknownElement

const isEmpty = (e: PageElement): boolean =>
  e.nodes.every((n) => !n.textContent?.trim() && !n.querySelector('img'))

/** A tag without its `>`: the page is about to change under the learner, so say why. */
export function runOnSentence(link: PageLink): Sentence | null {
  const t = link.tokens.find((x) => x.runsOn)
  if (!t) return null
  const { text } = link.source
  const raw = text.slice(t.from, t.to)
  const part = /^<\/?[^\s<>/]*/.exec(raw)![0]
  // A quote may be what is missing; then this would not be the reason.
  if (/["']/.test(raw)) return null
  let so = 'leaves it out'
  if (raw.slice(1).includes('<')) so = 'reads the next tag as part of it'
  else if (raw.slice(part.length).trim()) so = 'leaves out everything after it too'
  return [{ code: part }, ' has no ', { code: '>' }, ` yet, so the browser ${so}.`]
}

/** Lines of code with something on them after the line where the element starts. */
function linesBelow(link: PageLink, from: number): number {
  return link.source.text.slice(from).split('\n').slice(1).filter((l) => l.trim()).length
}

const takesIn = (lines: number): string => {
  if (lines === 0) return '.'
  if (lines === 1) return ', so it takes in the line below.'
  if (lines === 2) return ', so it takes in both lines below.'
  return `, so it takes in all ${lines} lines below.`
}

/** " The lines below are ordinary paragraphs.", when every one of them is one. */
function ordinaryBelow(link: PageLink, e: PageElement): string {
  if (e.nodes[0].parentElement?.localName !== 'body') return ''
  const rest = link.source.text.slice(e.reach).split('\n').filter((l) => l.trim())
  if (rest.length === 0 || !rest.every((l) => /^\s*<p>[^<]+<\/p>\s*$/i.test(l))) return ''
  return rest.length === 1
    ? ' The line below is an ordinary paragraph.'
    : ' The lines below are ordinary paragraphs.'
}

function closedSentence(link: PageLink, e: PageElement, close: PageToken): Sentence {
  const node = e.nodes[0]
  const start = shown(link, e.open)
  const end = shown(link, close)
  const noun = wordsFor(e.name)?.noun ?? 'part'

  if (isHeading(e.name)) {
    const level = Number(e.name[1])
    if (close.name !== e.name) return ['The heading starts at ', start, ', and the browser ends it at ', end, '.']
    const which = level === 1 ? 'The heading' : `This level ${level} heading`
    return [`${which} ends at `, end, `.${ordinaryBelow(link, e)}`]
  }
  if (e.name === 'ul' || e.name === 'ol') {
    const items = [...node.children].filter((c) => c.localName === 'li').length
    const has = `It has ${items === 0 ? 'no items' : items === 1 ? '1 item' : `${items} items`}.`
    const parent = node.parentElement?.localName
    if (parent === 'li') return [`This smaller list is inside an item. ${has}`]
    if (parent === 'ul' || parent === 'ol') return [`This list is directly inside the bigger list, not inside an item. ${has}`]
    return [`The ${noun} starts at `, start, ' and ends at ', end, `. ${has}`]
  }
  if (isEmpty(e)) return ['Nothing is between ', start, ' and ', end, ' yet.']
  if (e.name === 'p' && link.elements.some((h) => isHeading(h.name) && h.from < e.from)) {
    return ['This is a paragraph of its own, so it has its ordinary size.']
  }
  if (e.name === 'li') {
    const list = node.parentElement?.localName
    if (list !== 'ul' && list !== 'ol') return ['This item is not inside a list.']
    const holds = [...node.children].some((c) => c.localName === 'ul' || c.localName === 'ol')
    return ['The item starts at ', start, ' and ends at ', end, holds ? '. A smaller list is inside it.' : '.']
  }
  if (e.name === 'strong') {
    return ['The part between ', start, ' and ', end, ' is important, so the page shows it in bold.']
  }
  if (e.name === 'em') {
    return ['The part between ', start, ' and ', end, ' is stressed, so the page shows it in slanted letters.']
  }
  return [`${wordsFor(e.name) ? 'The' : 'This'} ${noun} starts at `, start, ' and ends at ', end, '.']
}

/** "`</p>` ends a paragraph, not a heading. ", when such a tag stands in an element nothing ends. */
function strayInside(link: PageLink, e: PageElement): Sentence {
  const mine = wordsFor(e.name)
  const stray = link.tokens.find(
    (t) =>
      t.stray &&
      !t.runsOn &&
      t.from >= e.open.to &&
      t.to <= e.reach &&
      lastOf(link.elements, (x) => !x.isVoid && t.from >= x.open.to && t.to <= x.reach) === e,
  )
  const theirs = stray && wordsFor(stray.name)
  if (!stray || !theirs || !mine || theirs === mine) return []
  return [shown(link, stray), ` ends ${theirs.a}, not ${mine.a}. `]
}

function unclosedSentence(link: PageLink, e: PageElement): Sentence {
  const words = wordsFor(e.name)
  const noun = words?.noun ?? 'part'
  const the = words ? 'the' : 'this'
  const The = words ? 'The' : 'This'
  const start = shown(link, e.open)
  const { endedBy } = e

  const paragraphs = new Set(e.nodes.filter((n) => n.textContent?.trim()).map((n) => n.closest('p')))
  if (paragraphs.size > 1 && !paragraphs.has(null)) {
    return [`Nothing ends ${the} ${noun} in its own paragraph, so it goes on in the next one.`]
  }
  const stray = strayInside(link, e)
  if (endedBy === null) {
    const below = takesIn(linesBelow(link, e.from))
    if (stray.length > 0) {
      return below === '.'
        ? [...stray, `Nothing ends ${the} ${noun}.`]
        : [...stray, `${The} ${noun} still ${below.slice(', so it '.length)}`]
    }
    const second = isHeading(e.name) && link.elements.some((h) => h.endedBy === e.open)
    if (second) return [start, ` starts a second heading. Nothing ends it${below}`]
    return [`${The} ${noun} starts at `, start, ` and nothing ends it${below}`]
  }
  if (endedBy.runsOn) return []
  if (endedBy.kind === 'open') {
    if (isHeading(e.name) && isHeading(endedBy.name)) {
      return [...stray, 'This heading ends only because another one starts.']
    }
    return [...stray, `Nothing ends ${the} ${noun}, so it stops where the next `, shown(link, endedBy), ' starts.']
  }
  if (endedBy.kind === 'close') {
    const around = wordsFor(endedBy.name)
    const late = cameTooLate(link, e)
    if (late && around) {
      return [`${The} ${noun} stops at `, shown(link, endedBy), `, where the ${around.noun} ends. `, shown(link, late), ' comes too late.']
    }
    return [...stray, `Nothing ends ${the} ${noun} before `, shown(link, endedBy), ', so it stops there.']
  }
  return []
}

/** What the element does now, or null when there is nothing certain to say. */
export function sentenceFor(link: PageLink, e: PageElement): Sentence | null {
  if (e.isVoid || e.open.runsOn || e.close?.runsOn) return null
  if (isUnknown(e)) {
    return ['The browser does not know ', shown(link, e.open), ', so it changes nothing on the page.']
  }
  const noun = wordsFor(e.name)?.noun
  if (noun && ['p', 'ul', 'ol', 'li'].includes(e.name) && e.nodes[0].closest('h1,h2,h3,h4,h5,h6') && !isEmpty(e)) {
    return [`This ${noun} is inside the heading, so it is as big as a heading.`]
  }
  const said = e.close ? closedSentence(link, e, e.close) : unclosedSentence(link, e)
  return said.length > 0 ? said : null
}

/** For code with no tags at all: why its lines are not apart. */
export function untaggedSentence(link: PageLink): Sentence | null {
  const { text } = link.source
  if (link.tokens.some((t) => t.kind !== 'text') || link.tokens.length === 0) return null
  const lines = text.split('\n').filter((l) => l.trim()).length
  return lines > 1 ? ['No tags keep these lines apart, so the page runs them together.'] : null
}

export const plainText = (s: Sentence): string =>
  s.map((p) => (typeof p === 'string' ? p : p.code)).join('')
