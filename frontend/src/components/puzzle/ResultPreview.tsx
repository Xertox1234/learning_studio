import { useSyncExternalStore } from 'react'
import { fillTemplate } from './fillTemplate'
import type { PuzzleStore } from './puzzleStore'
import type { PuzzleSpec } from './types'

interface Props {
  spec: PuzzleSpec
  store: PuzzleStore
}

/** A fixed page for CSS puzzles to style. */
const CSS_SAMPLE =
  '<h1>Heading</h1><p>A paragraph with <a href="#">a link</a>.</p><button>Button</button>'

const BASE =
  '<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="light"><style>body{font:16px/1.5 system-ui,sans-serif;margin:16px;color:CanvasText}</style>'

/**
 * What an HTML or CSS answer looks like, in an iframe with an empty sandbox: no
 * script, form or navigation inside it can run. Other languages render nothing.
 */
export default function ResultPreview({ spec, store }: Props) {
  useSyncExternalStore(store.subscribe, store.getSnapshot)
  if (spec.language !== 'html' && spec.language !== 'css') return null

  const filled = fillTemplate(spec, store)
  const doc = spec.language === 'html' ? BASE + filled : `${BASE}<style>${filled}</style>${CSS_SAMPLE}`

  return (
    <div className="pz-panel pz-preview">
      <div className="pz-panel-bar">
        <span className="pz-file">Result</span>
      </div>
      <iframe title={`Result of your ${spec.language.toUpperCase()}`} sandbox="" srcDoc={doc} />
    </div>
  )
}
