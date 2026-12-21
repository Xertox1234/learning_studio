import { useSyncExternalStore } from 'react'
import { fillTemplate } from './fillTemplate'
import type { PuzzleStore } from './puzzleStore'
import type { PuzzleSpec } from './types'

interface Props {
  spec: PuzzleSpec
  store: PuzzleStore
  /** The answer has been checked and is correct. */
  solved: boolean
}

/** A fixed page for CSS puzzles to style. */
const CSS_SAMPLE =
  '<h1>Heading</h1><p>A paragraph with <a href="#">a link</a>.</p><button>Button</button>'

const BASE =
  '<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="light"><style>body{font:16px/1.5 system-ui,sans-serif;margin:16px;color:CanvasText}</style>'

/**
 * What an HTML or CSS answer looks like as it stands (empty gaps left empty), in
 * an iframe with an empty sandbox: no script, form or navigation inside it can
 * run. Other languages render nothing.
 */
export default function ResultPreview({ spec, store, solved }: Props) {
  useSyncExternalStore(store.subscribe, store.getSnapshot)
  if (spec.language !== 'html' && spec.language !== 'css') return null

  const filled = fillTemplate(spec, store)
  const doc = spec.language === 'html' ? BASE + filled : `${BASE}<style>${filled}</style>${CSS_SAMPLE}`

  return (
    <div className="pz-panel pz-preview">
      <div className="pz-panel-bar">
        <span className="pz-file">{solved ? 'Result' : 'Your page'}</span>
      </div>
      <iframe
        title={solved ? `Result of your ${spec.language.toUpperCase()}` : 'Your page so far'}
        sandbox=""
        srcDoc={doc}
      />
    </div>
  )
}
