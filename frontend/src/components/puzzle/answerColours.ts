// CodeMirror extension: syntax colours for the code as the learner has filled it in.
//
// The document is the template, and CodeMirror's own highlighter reads it with its placeholders
// in it. A quote mark in a gap then ends nothing, and the rest of the code stays coloured as if
// it were still inside the quotes. So the filled code is parsed here, and its colours are put on
// the fixed code around the gaps.
//
// As in linkMarks.ts, an answer must never redraw the code: a decoration that changes beside a
// gap makes CodeMirror rebuild the gap, and a learner typing in it would lose focus. So the
// marks are made once, one for each word or sign, and an answer only rewrites a style sheet.

import { StateField, type Extension } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { language, type Language } from '@codemirror/language'
import { highlightTree, tagHighlighter } from '@lezer/highlight'
import { tokenHighlightSpec } from '../code-editor/tokenTheme'
import { fillSource } from './pageLink'
import type { PuzzleStore } from './puzzleStore'

/** A word, a number or a single sign of the fixed code, in template positions. */
interface Unit {
  from: number
  to: number
}

/** Small enough that no language starts or ends a colour inside one: `3px` is two. Accents and
    joined emoji stay whole, as a browser draws them in pieces when an element splits them. */
const UNIT = /(?:[A-Za-z\u{80}-\u{10ffff}]+|\d+|[^\sA-Za-z0-9])\p{M}*/gu

/** The class is the rule's place in the list. */
const byRule = tagHighlighter(tokenHighlightSpec.map(({ tag }, i) => ({ tag, class: String(i) })))

export function unitsOf(template: string): Unit[] {
  return fillSource(template, () => '')
    .pieces.filter((p) => p.gap === undefined)
    .flatMap((p) =>
      [...template.slice(p.at, p.at + p.to - p.from).matchAll(UNIT)].map((m) => ({
        from: p.at + m.index,
        to: p.at + m.index + m[0].length,
      })),
    )
}

/** The colour of each unit once the gaps are filled. An empty gap is read as its placeholder. */
export function coloursOf(
  template: string,
  units: readonly Unit[],
  answer: (blank: string) => string,
  parser: Language['parser'],
): (string | null)[] {
  const { text, pieces } = fillSource(template, (blank) => answer(blank) || `{{${blank}}}`)
  const colours: (string | null)[] = new Array(text.length).fill(null)
  highlightTree(parser.parse(text), byRule, (from, to, rules) => {
    // Where two rules apply the later one wins, as it would in a style sheet.
    colours.fill(tokenHighlightSpec[Math.max(...rules.split(' ').map(Number))].color, from, to)
  })
  return units.map(({ from }) => {
    const piece = pieces.find((p) => p.gap === undefined && from >= p.at && from < p.at + p.to - p.from)
    return piece ? colours[piece.from + from - piece.at] : null
  })
}

let editors = 0

export function answerColours(store: PuzzleStore): Extension {
  const scope = `pz-hue-${++editors}`
  let units: Unit[] = []
  const marks = StateField.define<DecorationSet>({
    create: (state) => {
      units = unitsOf(state.doc.toString())
      return Decoration.set(units.map((u, i) => Decoration.mark({ class: `${scope}-${i}` }).range(u.from, u.to)))
    },
    update: (value) => value, // read-only: the template never changes
    provide: (f) => EditorView.decorations.from(f),
  })
  const answer = (id: string): string => {
    const blank = store.blanks.find((b) => b.id === id)
    return blank ? store.answerText(blank) : ''
  }

  const sheet = ViewPlugin.fromClass(
    class {
      private readonly dom = document.createElement('style')
      private readonly unsubscribe: () => void

      constructor(view: EditorView) {
        view.dom.append(this.dom)
        this.paint(view)
        this.unsubscribe = store.subscribe(() => this.paint(view))
      }

      update(u: ViewUpdate): void {
        if (u.state.facet(language) !== u.startState.facet(language)) this.paint(u.view)
      }

      private paint({ state }: EditorView): void {
        const parser = state.facet(language)?.parser
        const named = new Map<string, string[]>()
        const colours = parser ? coloursOf(state.doc.toString(), units, answer, parser) : []
        colours.forEach((colour, i) => {
          if (colour) named.set(colour, [...(named.get(colour) ?? []), `.${scope}-${i}`])
        })
        // :where, so the ink of a selected tag (linkMarks) wins wherever its sheet stands.
        const rules = [...named].map(([colour, at]) => `:where(${at.join(',')}){color:${colour}}`).join('\n')
        if (rules !== this.dom.textContent) this.dom.textContent = rules
      }

      destroy(): void {
        this.unsubscribe()
        this.dom.remove()
      }
    },
  )
  return [marks, sheet]
}
