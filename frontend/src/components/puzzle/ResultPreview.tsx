import { useSyncExternalStore } from 'react'
import { fillTemplate } from './fillTemplate'
import { hasPreview } from './hasPreview'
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

/**
 * Smaller headings than a browser's own, each level still larger than the next,
 * so a result fits its short frame. In :where(), so any rule of the learner's wins,
 * `*` included, as it would over a browser's own styles.
 */
const TYPE = `:where(body){font:16px/1.5 system-ui,sans-serif;margin:16px;color:CanvasText}
:where(h1,h2,h3){margin:.5em 0}:where(h1){font-size:1.625em}:where(h2){font-size:1.3em}:where(h3){font-size:1.1em}`

/**
 * A shaded edge and an arrow along the bottom while there is more below. Nothing
 * outside the frame can measure the page and no script runs in it, so its own
 * scrolling drives them; on a page that fits, the timeline is inactive and the
 * opacity stays 0. Drawn on html, clear of the learner's markup, unclosed tags
 * included. The gradient runs past the strip, so its darkest shade there is 30%.
 */
const MORE_BELOW = `html::before{content:"\\2193";content:"\\2193"/"";position:fixed;z-index:2147483647;inset:auto 0 0;height:36px;box-sizing:border-box;padding:12px 14px 0;font:700 20px/20px system-ui,sans-serif;text-align:right;color:CanvasText;text-shadow:0 0 3px Canvas,0 0 3px Canvas,0 0 6px Canvas;background:linear-gradient(transparent,CanvasText 333%);pointer-events:none;opacity:0}
@keyframes more-below{0%,95%{opacity:1}to{opacity:0}}
@supports (animation-timeline:scroll()){html::before{animation:more-below 1ms linear;animation-timeline:scroll(root)}}`

/**
 * The same cue without scroll timelines: it lies behind the text, and a strip at the
 * page's end covers it. The strip is white, so a page with its own background goes without.
 */
const MORE_BELOW_FALLBACK = `@supports not (animation-timeline:scroll()){html{position:relative;min-height:100%}html::before{z-index:-2;opacity:1}html::after{content:"";position:absolute;z-index:-1;inset:auto 0 0;height:36px;background:Canvas}}`

const BASE = `<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="light"><style>${TYPE}${MORE_BELOW}</style>`
/**
 * Where a page's pictures come from: the files in public/lesson-pictures, so that
 * `<img src="tree.jpg">` finds one. Without it the browser would look beside the
 * lesson's own address. Only on a page with an img, because it moves links too.
 */
const PICTURES = `<base href="${import.meta.env.BASE_URL}lesson-pictures/">`
const HAS_PICTURE = /<img\b/i
const SETS_BACKGROUND = /background|bgcolor/i

/**
 * What an HTML or CSS answer looks like as it stands (empty gaps left empty), in
 * an iframe with an empty sandbox: no script, form or navigation inside it can
 * run. Other languages render nothing.
 */
export default function ResultPreview({ spec, store, solved }: Props) {
  useSyncExternalStore(store.subscribe, store.getSnapshot)
  if (!hasPreview(spec.language)) return null

  const filled = fillTemplate(spec, store)
  const styled = SETS_BACKGROUND.test(filled) ? BASE : `${BASE}<style>${MORE_BELOW_FALLBACK}</style>`
  const hasPicture = HAS_PICTURE.test(filled)
  const base = hasPicture ? styled + PICTURES : styled
  const doc = spec.language === 'html' ? base + filled : `${base}<style>${filled}</style>${CSS_SAMPLE}`

  return (
    <div className={`pz-panel pz-preview${solved && hasPicture ? ' pz-preview-tall' : ''}`}>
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
