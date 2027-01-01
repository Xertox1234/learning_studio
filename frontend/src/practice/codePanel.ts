import type { Fresh } from './script'

// The code panel: one element for each line, its tags coloured. Text only, never HTML.

const TAGS = /(<[^>]*>?)/

/** The tags of a line, in order. TAG_RE in practice_sessions.py counts them the same way. */
export function tagsOf(line: string): string[] {
  return line.match(/<[^>]*>/g) ?? []
}

const lit = (name: 'b' | 'span', text: string, className = ''): HTMLElement => {
  const made = document.createElement(name)
  if (className) made.className = className
  made.append(text)
  return made
}

/** A line of code. The tags of the new piece are lit, or all of the piece when it has none. */
export function paint(text: string, fresh = ''): DocumentFragment {
  const painted = document.createDocumentFragment()
  const from = fresh ? text.indexOf(fresh) : -1
  const to = from + fresh.length
  const whole = from >= 0 && tagsOf(fresh).length === 0
  let at = 0
  for (const piece of text.split(TAGS)) {
    const start = at
    at += piece.length
    if (!piece) continue
    const isTag = piece.startsWith('<')
    if (whole && start <= from && to <= at) {
      const inner = [piece.slice(0, from - start), lit('span', fresh, 'new'), piece.slice(to - start)].filter(Boolean)
      if (isTag) {
        const tag = lit('b', '')
        tag.replaceChildren(...inner)
        painted.append(tag)
      } else painted.append(...inner)
    } else if (isTag) painted.append(lit('b', piece, !whole && from >= 0 && from <= start && at <= to ? 'new' : ''))
    else painted.append(piece)
  }
  return painted
}

export function writeCode(panel: HTMLElement, code: readonly string[], fresh?: Fresh): void {
  panel.replaceChildren(
    ...code.map((text, index) => {
      const line = document.createElement('div')
      line.className = 'ln'
      line.append(paint(text, fresh?.[0] === index ? fresh[1] : undefined))
      return line
    }),
  )
}
