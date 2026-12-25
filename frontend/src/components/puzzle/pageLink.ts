// Links an HTML puzzle's code to the page it makes: which characters of the code
// belong to which element, as the browser's own parser sees it.
//
// The learner's code is often unfinished (an empty gap, half a tag, crossed tags), so
// nothing here guesses where an element ends. A small tokeniser splits the code by the
// HTML standard's tag rules; every opening tag gets a marker attribute, and every token
// a marker comment after it. DOMParser then builds the page, and an element reaches as
// far as the last comment that landed inside it. The markers must not change the page:
// the code is parsed without them too, and if the two differ nothing is linked.
//
// The parsed documents are inert (no script runs, nothing loads). They are read, never shown;
// LinkedPage shows a cleaned copy.

/** A stretch of the filled code: the author's own text, or what one gap holds. */
export interface Piece {
  /** Where it is in the filled code. */
  from: number
  to: number
  /** Where it is in the template. For a gap: where its placeholder starts. */
  at: number
  /** For a gap: its id, and its place among all placeholders in the template. */
  blank?: string
  gap?: number
}

export interface Source {
  text: string
  pieces: Piece[]
}

export interface PageToken {
  kind: 'open' | 'close' | 'text' | 'other'
  /** Lower-case tag name; '' for text and the rest. */
  name: string
  from: number
  to: number
  /** A tag with no `>` of its own: the code ran out, or the next tag was read as part of it. */
  runsOn: boolean
  /** A closing tag that ended nothing. */
  stray?: boolean
}

export interface PageElement {
  /** Stays the same while other gaps change: where the opening tag comes from. */
  key: string
  /** Index of its opening tag among the tokens; also its data-pz marker. */
  token: number
  name: string
  open: PageToken
  /** The closing tag that ended it, or null when something else did. */
  close: PageToken | null
  /** What ended it when nothing closed it: the next token, or null at the end of the code. */
  endedBy: PageToken | null
  /** It has no contents and no closing tag, such as img. */
  isVoid: boolean
  from: number
  /** Its end, without the white space after its last character. */
  to: number
  /** Its end with that white space. */
  reach: number
  /** Its nodes in the parsed page: more than one when the browser carried it on. */
  nodes: Element[]
}

export interface PageLink {
  source: Source
  tokens: PageToken[]
  /** False when the markers changed the page: then nothing is linked. */
  followed: boolean
  /** In code order. */
  elements: PageElement[]
  /** The parsed page with its data-pz markers, or the plain one when nothing is linked. */
  doc: Document
}

const PLACEHOLDER = /\{\{((?:BLANK|SLOT|CHOICE)_\d+)\}\}/g
const MARK = 'pz:'
/** The attribute that says which opening tag an element came from. */
export const MARKER = 'data-pz'

const VOID = new Set(
  'area base br col embed hr img input link meta param source track wbr'.split(' '),
)
/** Their contents are text up to the closing tag, whatever it holds. */
const RAW = new Set('script style textarea title xmp iframe noembed noframes'.split(' '))
/** Not parts of the page that a learner can point at. */
const UNSEEN = new Set(
  [...RAW, 'html', 'head', 'body', 'base', 'link', 'meta', 'br', 'wbr', 'template'],
)

/** Array.prototype.findLast, which the project's TypeScript target does not have. */
export function lastOf<T>(items: readonly T[], test: (item: T) => boolean): T | undefined {
  return [...items].reverse().find(test)
}

export const isHeading = (name: string): boolean => /^h[1-6]$/.test(name)

/** The template with every gap filled, and where each stretch came from. */
export function fillSource(template: string, answer: (blank: string) => string): Source {
  const pieces: Piece[] = []
  let text = ''
  const add = (value: string, at: number, gap?: Pick<Piece, 'blank' | 'gap'>): void => {
    pieces.push({ from: text.length, to: text.length + value.length, at, ...gap })
    text += value
  }
  let last = 0
  let gap = 0
  for (const m of template.matchAll(PLACEHOLDER)) {
    if (m.index > last) add(template.slice(last, m.index), last)
    add(answer(m[1]), m.index, { blank: m[1], gap: gap++ })
    last = m.index + m[0].length
  }
  if (last < template.length) add(template.slice(last), last)
  return { text, pieces }
}

/** Where a tag that starts at `from` ends, just past its `>`; -1 when it never does. */
function tagEnd(text: string, from: number): number {
  let i = from
  while (i < text.length) {
    if (text[i] === '>') return i + 1
    const quoted = text[i] === '=' ? /^=\s*(["'])/.exec(text.slice(i, i + 40)) : null
    if (quoted) {
      const close = text.indexOf(quoted[1], i + quoted[0].length)
      if (close === -1) return -1
      i = close
    }
    i++
  }
  return -1
}

export function tokenise(text: string): PageToken[] {
  const tokens: PageToken[] = []
  const push = (kind: PageToken['kind'], from: number, to: number, name = '', runsOn = false): void => {
    if (to > from) tokens.push({ kind, name, from, to, runsOn })
  }
  let textFrom = 0
  let i = 0
  const cut = (kind: PageToken['kind'], end: number, name = '', runsOn = false): void => {
    push('text', textFrom, i)
    push(kind, i, end, name, runsOn)
    i = textFrom = end
  }
  while (i < text.length) {
    if (text[i] !== '<') {
      i++
      continue
    }
    const tag = /^<(\/?)([a-z][^\s/>]*)/i.exec(text.slice(i))
    if (tag) {
      const end = tagEnd(text, i + tag[0].length)
      const to = end === -1 ? text.length : end
      const name = tag[2].toLowerCase()
      const next = text.indexOf('<', i + 1)
      // Its own `>` is missing if the next tag starts before any `>` or quote.
      const runsOn = end === -1 || (next !== -1 && next < to && !/[>"']/.test(text.slice(i, next)))
      const isOpen = tag[1] === ''
      cut(isOpen ? 'open' : 'close', to, name, runsOn)
      if (isOpen && RAW.has(name)) {
        const close = text.slice(i).search(new RegExp(`</${name}[\\s/>]`, 'i'))
        const rawEnd = close === -1 ? text.length : i + close
        push('other', i, rawEnd)
        i = textFrom = rawEnd
      }
    } else if (text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i + 4)
      cut('other', end === -1 ? text.length : end + 3)
    } else if (/^<(?:[!?]|\/.)/s.test(text.slice(i, i + 3))) {
      // "</>" and the like: the browser drops them or makes them a comment.
      const end = text.indexOf('>', i)
      const to = end === -1 ? text.length : end + 1
      // Just the start of a closing tag: like a tag without its `>`, it takes in what follows.
      const runsOn = text[i + 1] === '/' && (end === -1 || text.slice(i + 1, to).includes('<'))
      cut('other', to, '', runsOn)
    } else i++
  }
  push('text', textFrom, text.length)
  return tokens
}

const parse = (html: string): Document =>
  new DOMParser().parseFromString(`<!doctype html>${html}`, 'text/html')

/** The code with its markers: an attribute in each opening tag, a comment after each token. */
function withMarkers(text: string, tokens: readonly PageToken[]): string {
  return tokens
    .map((t, i) => {
      const raw = text.slice(t.from, t.to)
      if (t.kind === 'open') {
        const name = t.from + 1 + t.name.length
        // No comment inside a raw element, nor before a pre's first line break, which the browser drops.
        const mark = RAW.has(t.name) || t.name === 'pre' || t.name === 'listing' ? '' : `<!--${MARK}${i}-->`
        return `${text.slice(t.from, name)} ${MARKER}="${i}"${text.slice(name, t.to)}${raw.endsWith('>') ? mark : ''}`
      }
      // A comment after a tag that never ends would be read as part of it, and one after a raw
      // element's contents would show as text.
      const rawText = t.kind === 'other' && i > 0 && tokens[i - 1].kind === 'open' && RAW.has(tokens[i - 1].name)
      const unended = t.kind === 'text' ? raw.endsWith('</') : !raw.endsWith('>')
      return rawText || unended ? raw : `${raw}<!--${MARK}${i}-->`
    })
    .join('')
}

function comments(root: Node): Comment[] {
  const found: Comment[] = []
  const walk = root.ownerDocument!.createTreeWalker(root, NodeFilter.SHOW_COMMENT)
  while (walk.nextNode()) {
    const c = walk.currentNode as Comment
    if (c.data.startsWith(MARK)) found.push(c)
  }
  return found
}

function withoutMarkers(doc: Document): string {
  const root = doc.documentElement.cloneNode(true) as HTMLElement
  for (const c of comments(root)) c.remove()
  for (const e of [root, ...root.querySelectorAll(`[${MARKER}]`)]) e.removeAttribute(MARKER)
  return root.outerHTML
}

/** The page the code makes, and each element's place in the code. */
export function linkPage(source: Source): PageLink {
  const { text } = source
  const plain = parse(text)
  const tokens = tokenise(text)
  const doc = parse(withMarkers(text, tokens))
  if (withoutMarkers(doc) !== plain.documentElement.outerHTML) {
    return { source, tokens, followed: false, elements: [], doc: plain }
  }

  const elements: PageElement[] = []
  const ended = new Set<PageToken>()
  for (const [i, open] of tokens.entries()) {
    if (open.kind !== 'open') continue
    const nodes = [...doc.querySelectorAll(`[${MARKER}="${i}"]`)]
    if (nodes.length === 0) continue
    const isVoid = VOID.has(open.name)
    let last = i
    for (const node of nodes) {
      for (const c of comments(node)) last = Math.max(last, Number(c.data.slice(MARK.length)))
    }
    const next = isVoid ? null : (tokens[last + 1] ?? null)
    const closed =
      next?.kind === 'close' &&
      // The browser lets any heading's closing tag end a heading.
      (next.name === open.name || (isHeading(next.name) && isHeading(open.name)))
    if (closed) ended.add(next)
    if (UNSEEN.has(open.name)) continue
    const reach = closed ? next.to : tokens[last].to
    elements.push({
      key: originOf(source, open.from),
      token: i,
      name: open.name,
      open,
      close: closed ? next : null,
      endedBy: closed ? null : next,
      isVoid,
      from: open.from,
      to: open.from + text.slice(open.from, reach).trimEnd().length,
      reach,
      nodes,
    })
  }
  for (const t of tokens) if (t.kind === 'close' && !ended.has(t)) t.stray = true
  return { source, tokens, followed: true, elements, doc }
}

function pieceAt(source: Source, at: number): Piece | undefined {
  return source.pieces.find((p) => at >= p.from && at < p.to)
}

function originOf(source: Source, at: number): string {
  const p = pieceAt(source, at)
  if (!p) return `end${at}`
  return p.gap === undefined ? `t${p.at + at - p.from}` : `g${p.gap}+${at - p.from}`
}

/** The template position of a character of the filled code; a gap's own is its placeholder's start. */
export function toTemplate(source: Source, at: number): number {
  const p = pieceAt(source, at) ?? source.pieces.at(-1)
  if (!p) return 0
  return p.gap === undefined ? p.at + at - p.from : p.at
}

const inside = (e: PageElement, at: number): boolean =>
  at >= e.open.to && (e.close ? at <= e.close.from : at <= e.reach)

/** The innermost element that holds this place in the filled code. */
function innermost(link: PageLink, at: number): PageElement | null {
  return lastOf(link.elements, (e) => !e.isVoid && inside(e, at)) ?? null
}

/**
 * The element to show after a gap changed (or, with null, before anything was filled):
 * the one the gap's own tag starts or ends, else the one the gap is in, else the first.
 */
export function elementFor(link: PageLink, blank: string | null): PageElement | null {
  const { source, elements, tokens } = link
  const gap =
    source.pieces.find((p) => (blank === null ? p.blank && p.from === p.to : p.blank === blank)) ??
    source.pieces.find((p) => p.blank)
  if (!gap) return elements[0] ?? null
  const touches = (t: PageToken | null): boolean =>
    t !== null && gap.to > gap.from && t.from < gap.to && t.to > gap.from

  // The last tag in the gap that starts or ends something: with `</strong></p>`, the paragraph.
  for (const t of tokens.filter(touches).reverse()) {
    const owner = elements.find((e) => e.open === t || e.close === t)
    // A closing tag that comes too late belongs with the element it was meant for.
    const late = t.stray ? lastOf(elements, (e) => e.name === t.name && cameTooLate(link, e) === t) : null
    if (owner ?? late) return owner ?? late ?? null
  }
  return innermost(link, gap.from) ?? elements[0] ?? null
}

/**
 * The closing tag meant for an element that had already ended with the one around it,
 * as in `<p><strong>…</p></strong>`; null when there is none.
 */
export function cameTooLate(link: PageLink, e: PageElement): PageToken | null {
  if (e.endedBy?.kind !== 'close') return null
  const at = link.tokens.indexOf(e.endedBy)
  const next = link.tokens.slice(at + 1).find((t) => t.kind !== 'text' || link.source.text.slice(t.from, t.to).trim())
  return next?.stray && next.name === e.name ? next : null
}

/** The element a tap on the code means. Both arguments are template positions. */
export function elementAtCode(link: PageLink, at: number, line: { from: number; to: number }): PageElement | null {
  const { source, elements, tokens } = link
  const piece = lastOf(source.pieces, (p) => p.at <= at)
  if (!piece) return null
  const filled = Math.min(piece.from + (piece.gap === undefined ? at - piece.at : 0), piece.to)
  const token = tokens.find((t) => filled >= t.from && filled < t.to)
  const tagged = elements.find((e) => token !== undefined && (e.open === token || e.close === token))
  if (tagged) return tagged

  const onLine = (from: number): boolean => {
    const t = toTemplate(source, from)
    return t >= line.from && t <= line.to
  }
  const around = innermost(link, filled)
  if (around && onLine(around.from)) return around
  return (
    elements.find((e) => onLine(e.from)) ??
    elements.find((e) => e.close !== null && onLine(e.close.from)) ??
    around
  )
}
