// CodeMirror extension: when a line wraps, its next rows start two columns in
// from the line's own indentation, never at the left edge. In Python a row at
// the left edge would read as a new statement outside the block.
//
// The document is read-only, so the decorations are built once.

import { RangeSetBuilder, StateField, type EditorState, type Extension } from '@codemirror/state'
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view'

/** Rows after the first sit this far past the line's own indentation. */
const EXTRA = 2
/** Deeper than this would leave a phone too little room for the code. */
const MAX = 16

/** Columns of leading white space, with tabs counted to the next tab stop. */
export function leadingColumns(text: string, tabSize: number): number {
  let columns = 0
  for (const char of text) {
    if (char === ' ') columns += 1
    else if (char === '\t') columns += tabSize - (columns % tabSize)
    else break
  }
  return columns
}

function build(state: EditorState): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>()
  for (let n = 1; n <= state.doc.lines; n++) {
    const line = state.doc.line(n)
    const hang = Math.min(leadingColumns(line.text, state.tabSize) + EXTRA, MAX)
    // The padding moves every row in; the negative indent moves the first one back.
    const style = `padding-left: ${hang}ch; text-indent: -${hang}ch`
    builder.add(line.from, line.from, Decoration.line({ attributes: { style } }))
  }
  return builder.finish()
}

export function hangingIndent(): Extension {
  return StateField.define<DecorationSet>({
    create: build,
    update: (deco, tr) => (tr.docChanged ? build(tr.state) : deco),
    provide: (f) => EditorView.decorations.from(f),
  })
}
