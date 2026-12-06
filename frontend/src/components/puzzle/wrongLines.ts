// CodeMirror extension that marks every line holding a blank the last check
// found incorrect: `pz-line-wrong` on the line and `pz-gutter-wrong` on its
// line number.
//
// It sits beside blankFields and never touches its widgets. A ViewPlugin
// listens to the PuzzleStore and, only when the set of wrong lines changes,
// dispatches a StateEffect that replaces this field's decorations. The
// blank widgets keep their elements, so focus and the caret are untouched.

import { RangeSet, StateEffect, StateField, type EditorState, type Extension } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  GutterMarker,
  ViewPlugin,
  gutterLineClass,
  type DecorationSet,
} from '@codemirror/view'
import type { PuzzleStore } from './puzzleStore'

class WrongGutterMarker extends GutterMarker {
  elementClass = 'pz-gutter-wrong'
}

const wrongLine = Decoration.line({ class: 'pz-line-wrong' })
const wrongGutter = new WrongGutterMarker()

/** Line numbers (1-based, sorted) to mark. */
const setWrongLines = StateEffect.define<readonly number[]>()

interface Marked {
  lines: readonly number[]
  deco: DecorationSet
  gutter: RangeSet<GutterMarker>
}

/** Line number of each blank's placeholder. The document is read-only, so this never changes. */
function blankLines(state: EditorState, store: PuzzleStore): Map<string, number> {
  const doc = state.doc.toString()
  const lines = new Map<string, number>()
  for (const b of store.blanks) {
    const at = doc.indexOf(`{{${b.id}}}`)
    if (at !== -1) lines.set(b.id, state.doc.lineAt(at).number)
  }
  return lines
}

function wrongLineNumbers(store: PuzzleStore, lineOf: Map<string, number>): number[] {
  const lines = new Set<number>()
  for (const [id, mark] of Object.entries(store.getSnapshot().marks)) {
    const line = lineOf.get(id)
    if (mark === 'incorrect' && line !== undefined) lines.add(line)
  }
  return [...lines].sort((a, b) => a - b)
}

function build(state: EditorState, lines: readonly number[]): Marked {
  const starts = lines.map((n) => state.doc.line(n).from)
  return {
    lines,
    deco: Decoration.set(starts.map((from) => wrongLine.range(from)), true),
    gutter: RangeSet.of(starts.map((from) => wrongGutter.range(from)), true),
  }
}

function sameLines(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((n, i) => n === b[i])
}

export function wrongLines(store: PuzzleStore): Extension {
  let lineOf: Map<string, number> | null = null
  const linesFor = (state: EditorState): Map<string, number> => (lineOf ??= blankLines(state, store))

  const field = StateField.define<Marked>({
    create: (state) => build(state, wrongLineNumbers(store, linesFor(state))),
    update: (value, tr) => {
      for (const e of tr.effects) if (e.is(setWrongLines)) return build(tr.state, e.value)
      return value
    },
    provide: (f) => [
      EditorView.decorations.from(f, (v) => v.deco),
      gutterLineClass.from(f, (v) => v.gutter),
    ],
  })

  const listener = ViewPlugin.define((view) => {
    const unsubscribe = store.subscribe(() => {
      const next = wrongLineNumbers(store, linesFor(view.state))
      if (!sameLines(next, view.state.field(field).lines)) {
        view.dispatch({ effects: setWrongLines.of(next) })
      }
    })
    return { destroy: unsubscribe }
  })

  return [field, listener]
}
