// CodeMirror extension that shows the selected element in the code: its tags and contents
// tinted, and a rail down the left from the line where it starts to the line where it ends.
//
// A selection must never redraw the code. CodeMirror rebuilds a gap when a decoration beside
// it changes, and a learner typing in that gap would lose focus halfway through a tag. So the
// decorations here are made once, one for each stretch of fixed code that is always tinted as
// a whole, and a selection only rewrites a style sheet that names some of them. Gaps get
// classes on the elements they already have, and the rail is one element of its own that moves.

import { Prec, StateEffect, StateField, type Extension } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { toTemplate, type PageElement, type PageLink } from './pageLink'

export interface CodeSelection {
  link: PageLink
  element: PageElement
}

/** What to show; dispatch it after every change of the answer, as a gap may have redrawn its pieces. */
export const setSelection = StateEffect.define<CodeSelection | null>()

const EDGE = 'pz-link-edge'
const IN = 'pz-link-in'

/** A stretch of fixed code, in template positions: one tag or the part of it beside a gap, or
    the text between two tags on one line. */
interface Stretch {
  from: number
  to: number
}

const GAP = /\{\{(?:BLANK|SLOT|CHOICE)_\d+\}\}/g

/** Every tag starts at a `<` and ends after a `>`, or beside a gap, so nothing is ever tinted in part. */
export function stretchesOf(template: string): Stretch[] {
  const found: Stretch[] = []
  const add = (from: number, to: number): void => {
    for (const m of template.slice(from, to).matchAll(/[^\n]+/g)) {
      const at = from + m.index
      // Without a line's indentation: the tint is on the code, not beside it.
      const indent = at === 0 || template[at - 1] === '\n' ? /^\s*/.exec(m[0])![0].length : 0
      for (const t of m[0].slice(indent).matchAll(/<?[^<>]*>?/g)) {
        if (t[0]) found.push({ from: at + indent + t.index, to: at + indent + t.index + t[0].length })
      }
    }
  }
  let last = 0
  for (const gap of template.matchAll(GAP)) {
    add(last, gap.index)
    last = gap.index + gap[0].length
  }
  add(last, template.length)
  return found
}

type Part = 'edge' | 'in' | null

/** Whether a stretch of the filled code is one of the element's tags, or inside it. */
function partOf({ element: e }: CodeSelection, from: number, to: number): Part {
  if (to <= from) return null
  const within = (tag: { from: number; to: number } | null): boolean =>
    tag !== null && from >= tag.from && to <= tag.to
  if (within(e.open) || within(e.close)) return 'edge'
  return from < e.to && to > e.from ? 'in' : null
}

/** The rules that tint the stretches of one element. `scope` keeps two editors on a page apart. */
function rulesFor(selection: CodeSelection | null, stretches: readonly Stretch[], scope: string): string {
  if (!selection) return ''
  const { pieces } = selection.link.source
  const parts: Record<'edge' | 'in', string[]> = { edge: [], in: [] }
  stretches.forEach((s, i) => {
    const piece = pieces.find((p) => p.gap === undefined && s.from >= p.at && s.to <= p.at + p.to - p.from)
    if (!piece) return
    const shift = piece.from - piece.at
    const part = partOf(selection, s.from + shift, s.to + shift)
    if (part) parts[part].push(`.${scope}-${i}`)
  })
  const rules: string[] = []
  // What the two look like is in puzzle.css, as custom properties: the sheet only says where.
  if (parts.in.length > 0) rules.push(`:is(${parts.in.join(',')}){background:var(--pz-in-bg);text-decoration:var(--pz-in-line)}`)
  if (parts.edge.length > 0) {
    const edge = `:is(${parts.edge.join(',')})`
    rules.push(`${edge}{background:var(--pz-edge-bg);border-radius:5px;forced-color-adjust:var(--pz-edge-adjust)}`, `${edge},${edge} *{color:var(--pz-edge-ink)}`)
  }
  return rules.join('\n')
}

function paint(el: Element, part: Part): void {
  el.classList.toggle(EDGE, part === 'edge')
  el.classList.toggle(IN, part === 'in')
}

/** Tint what stands in the gaps: a typed gap as a whole, a slot piece by piece. */
function paintGaps(view: EditorView, selection: CodeSelection | null): void {
  const gaps = view.contentDOM.querySelectorAll('.pz-field, .pz-slot')
  const pieces = selection?.link.source.pieces.filter((p) => p.gap !== undefined) ?? []
  gaps.forEach((gap, i) => {
    const piece = pieces[i]
    if (gap.classList.contains('pz-field')) {
      paint(gap, selection && piece ? partOf(selection, piece.from, piece.to) : null)
      return
    }
    let at = piece?.from ?? 0
    for (const chip of gap.querySelectorAll('.pz-chip')) {
      const length = chip.firstChild?.textContent?.length ?? 0
      paint(chip, selection && piece ? partOf(selection, at, at + length) : null)
      at += length
    }
  })
}

const field = StateField.define<CodeSelection | null>({
  create: () => null,
  update: (value, tr) => {
    for (const e of tr.effects) if (e.is(setSelection)) return e.value
    return value
  },
})

let editors = 0

/** The marks that never change, and the style sheet that does. */
function tints(): Extension {
  const scope = `pz-at-${++editors}`
  let stretches: Stretch[] = []
  const marks = StateField.define<DecorationSet>({
    create: (state) => {
      stretches = stretchesOf(state.doc.toString())
      return Decoration.set(
        stretches.map((s, i) => Decoration.mark({ class: `pz-link-code ${scope}-${i}` }).range(s.from, s.to)),
      )
    },
    update: (value) => value, // read-only: the template never changes
    provide: (f) => EditorView.decorations.from(f),
  })
  const sheet = ViewPlugin.fromClass(
    class {
      private readonly dom = document.createElement('style')

      constructor(view: EditorView) {
        // Beside the content, not in it: CodeMirror watches the content for changes.
        view.dom.append(this.dom)
      }

      update(u: ViewUpdate): void {
        const rules = rulesFor(u.state.field(field), stretches, scope)
        if (rules !== this.dom.textContent) this.dom.textContent = rules
      }

      destroy(): void {
        this.dom.remove()
      }
    },
  )
  // Lowest, which makes it the outer element: a tag is one box, not one for each syntax colour.
  return [Prec.lowest(marks), sheet]
}

const RAIL_INSET = 6

const rail = ViewPlugin.fromClass(
  class {
    private readonly dom = document.createElement('div')

    constructor(private readonly view: EditorView) {
      this.dom.className = 'pz-link-rail'
      this.dom.setAttribute('aria-hidden', 'true')
      this.dom.hidden = true
      view.scrollDOM.append(this.dom)
    }

    update(u: ViewUpdate): void {
      const told = u.transactions.some((tr) => tr.effects.some((e) => e.is(setSelection)))
      if (told) paintGaps(u.view, u.state.field(field))
      if (told || u.geometryChanged) this.place()
    }

    private place(): void {
      this.view.requestMeasure({
        key: this,
        read: (view) => {
          const selection = view.state.field(field)
          if (!selection) return null
          const { link, element: e } = selection
          const top = view.lineBlockAt(toTemplate(link.source, e.from)).top
          const bottom = view.lineBlockAt(toTemplate(link.source, e.to - 1)).bottom
          return {
            top: top + view.documentPadding.top + RAIL_INSET,
            height: bottom - top - 2 * RAIL_INSET,
            open: e.close === null && !e.isVoid,
          }
        },
        write: (box) => {
          if (box) {
            this.dom.style.top = `${box.top}px`
            this.dom.style.height = `${box.height}px`
            this.dom.classList.toggle('pz-link-open', box.open)
          }
          this.dom.hidden = box === null
        },
      })
    }

    destroy(): void {
      this.dom.remove()
    }
  },
)

/** @param onPick a tap on the code outside a gap: the position, and the line it is on. */
export function linkMarks(onPick: (at: number, line: { from: number; to: number }) => void): Extension {
  return [
    field,
    tints(),
    rail,
    EditorView.domEventHandlers({
      click: (e, view) => {
        if (e.target instanceof Element && e.target.closest('.pz-field-wrap, .pz-slot')) return
        const at = view.posAtCoords({ x: e.clientX, y: e.clientY }, false)
        onPick(at, view.state.doc.lineAt(at))
      },
    }),
  ]
}
