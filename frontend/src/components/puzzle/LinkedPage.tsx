import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cleanPage } from '../../utils/sanitize'
import { MARKER, type PageElement, type PageLink } from './pageLink'
import { labelFor } from './pageSentence'
import { PAGE_TYPE, PICTURES_PATH } from './pageStyle'

interface Props {
  link: PageLink
  selected: PageElement | null
  onPick: (element: PageElement) => void
  /** The answer has been checked and is correct. */
  solved: boolean
}

/** The outline on the page, in the frame's own pixels. */
interface Mark {
  top: number
  left: number
  width: number
  height: number
  /** Words in a line: marked above and below only, so the spaces beside them stay clear. */
  words: boolean
  /** The name tag's place, from the outline's top right corner. */
  tag: { right: number; top: number; width?: number }
}

/**
 * The page every answer is shown in, loaded once. Its policy comes before anything else in it:
 * no script, and nothing fetched but the lesson pictures.
 */
const shell = (): string => {
  const pictures = `${window.location.origin}${PICTURES_PATH}`
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8">' +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src ${pictures}; base-uri ${window.location.origin}; form-action 'none'">` +
    `<meta name="color-scheme" content="light"><base href="${pictures}"><style>${PAGE_TYPE}` +
    // A room of its own for the outline, and margins that count towards the page's height.
    ':where(html){overflow:hidden}:where(img){max-width:100%}:where(pre){white-space:pre-wrap}:where(body){margin:0;padding:14px 20px;display:flow-root;overflow-wrap:break-word}</style><body></body></html>'
  )
}

const GLIDE_MS = 420
const GLIDE_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'
const BLOCKS = 'p,h1,h2,h3,h4,h5,h6,li'

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const markerOf = (e: Element): number => Number(e.getAttribute(MARKER))

/** Where each piece of text stands, by the key of its element, which outlives an edit. */
function places(body: HTMLElement, link: PageLink): Map<string, { x: number; y: number; size: number }> {
  const found = new Map<string, { x: number; y: number; size: number }>()
  for (const e of link.elements) {
    const node = body.querySelector(`[${MARKER}="${e.token}"]`)
    if (!node?.matches(BLOCKS)) continue
    const r = node.getBoundingClientRect()
    const size = parseFloat(body.ownerDocument.defaultView?.getComputedStyle(node).fontSize ?? '')
    found.set(e.key, { x: r.left, y: r.top, size })
  }
  return found
}

/** Slide each innermost block from where it stood to where it stands now. */
function glide(body: HTMLElement, link: PageLink, before: ReturnType<typeof places>): void {
  const after = places(body, link)
  for (const e of link.elements) {
    const from = before.get(e.key)
    const to = after.get(e.key)
    const node = body.querySelector(`[${MARKER}="${e.token}"]`)
    // Only the innermost: a list and its items must not both move.
    if (!from || !to || !node?.animate || node.querySelector(BLOCKS)) continue
    const scale = from.size / to.size
    const [x, y] = [from.x - to.x, from.y - to.y]
    if (!Number.isFinite(scale) || (!x && !y && scale === 1)) continue
    const start = { transform: `translate(${x}px, ${y}px) scale(${scale})`, transformOrigin: '0 0' }
    node.animate([start, { transform: 'none', transformOrigin: '0 0' }], { duration: GLIDE_MS, easing: GLIDE_EASE })
  }
}

/** Put the parsed page in the frame, cleaned. Nodes are moved, not written out and parsed again,
    so crossed and unclosed tags keep the tree the browser gave them. */
function fill(frame: Document, link: PageLink): void {
  const page = link.doc.body.cloneNode(true) as HTMLElement
  page.prepend(...[...link.doc.head.querySelectorAll('style')].map((s) => s.cloneNode(true)))
  // A tag the browser does not know draws like a span; the cleaner would take the element out.
  for (const e of page.querySelectorAll(`[${MARKER}]`)) {
    if (!(e instanceof HTMLUnknownElement)) continue
    const span = link.doc.createElement('span')
    span.setAttribute(MARKER, e.getAttribute(MARKER)!)
    span.append(...e.childNodes)
    e.replaceWith(span)
  }
  cleanPage(page)
  // The page is for looking at: the layer over it takes the pointer, so the keyboard skips it too.
  for (const e of page.querySelectorAll('a, button, input, select, textarea, summary, [tabindex]')) {
    e.setAttribute('tabindex', '-1')
  }
  // What the learner wrote on the body tag shows too.
  for (const name of frame.body.getAttributeNames()) frame.body.removeAttribute(name)
  for (const { name, value } of page.attributes) frame.body.setAttribute(name, value)
  frame.body.replaceChildren(...page.childNodes)
}

/** Space round the outlined text. An item's outline takes in its bullet or number. A space in
    the text is about 4 pixels wide, and what is beside words must leave it to be seen. */
const PAD = { block: { x: 8, y: 4 }, inline: { x: 4, y: 1 }, words: { x: 1, y: 2 }, item: 26 }
const TAG = { right: 8, top: -14 }
const BESIDE = 6

function measure(body: HTMLElement, e: PageElement): Mark | null {
  const view = body.ownerDocument.defaultView
  let box: { top: number; left: number; right: number; bottom: number } | null = null
  let inline = false
  let holder: Element | null = null
  for (const node of body.querySelectorAll(`[${MARKER}="${e.token}"]`)) {
    const r = node.getBoundingClientRect()
    // Nothing to see: an empty element, or white space the browser carried on.
    if (r.width === 0 || r.height === 0 || (!e.isVoid && !node.textContent?.trim() && !node.querySelector('img'))) continue
    inline = view?.getComputedStyle(node).display === 'inline'
    holder ??= node.closest(BLOCKS)
    box = box
      ? {
          top: Math.min(box.top, r.top),
          left: Math.min(box.left, r.left),
          right: Math.max(box.right, r.right),
          bottom: Math.max(box.bottom, r.bottom),
        }
      : { top: r.top, left: r.left, right: r.right, bottom: r.bottom }
  }
  if (!box) return null
  const words = inline && !e.isVoid
  const { x, y } = words ? PAD.words : inline ? PAD.inline : PAD.block
  const left = box.left - (e.name === 'li' ? PAD.item : x)
  const mark = { top: box.top - y, left, width: box.right + x - left, height: box.bottom - box.top + 2 * y, words }
  if (!inline) return { ...mark, tag: TAG }
  // Round a word, a tag on the outline would cover the line above: it goes to the corner of
  // the block the word is in.
  const block = holder?.getBoundingClientRect()
  if (!block) {
    // A word in no block, such as after half a tag: beside it, or above where there is no room.
    const width = labelFor(e.name).length * 9 + 16
    const fits = box.right + x + BESIDE + width <= body.clientWidth
    return { ...mark, tag: fits ? { right: -BESIDE - width, top: -1, width } : { right: 0, top: Math.max(-22, 2 - mark.top) } }
  }
  return { ...mark, tag: { right: box.right + x - block.right, top: block.top - PAD.block.y + TAG.top - mark.top } }
}

/**
 * The page an HTML answer makes, with the selected element outlined and named.
 *
 * The frame runs no script: its sandbox allows only `allow-same-origin`, which is what lets this
 * component read where things are. What goes in it is cleaned first (cleanPage), and nothing in
 * it is ever given to this page. Taps are taken by a layer over the frame, as listeners inside
 * a frame without scripts do not run in every browser.
 */
export default function LinkedPage({ link, selected, onPick, solved }: Props) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [srcDoc] = useState(shell)
  const [loads, setLoads] = useState(0)
  const [mark, setMark] = useState<Mark | null>(null)
  // The panel keeps the tallest size this width has had, so an edit never pulls the pieces about.
  const [height, setHeight] = useState(0)
  const sized = useRef({ width: 0, height: 0 })
  const shown = useRef<PageLink | null>(null)
  /** When the last glide ends. */
  const settled = useRef(0)

  const body = useCallback(
    (): HTMLElement | null => (loads > 0 ? (frame.current?.contentDocument?.body ?? null) : null),
    [loads],
  )

  const place = useCallback(() => {
    const page = body()
    if (!page || !frame.current) return
    const width = frame.current.clientWidth
    const tall = Math.ceil(page.offsetHeight)
    const kept = width === sized.current.width ? Math.max(sized.current.height, tall) : tall
    sized.current = { width, height: kept }
    setHeight(kept)
    setMark(selected ? measure(page, selected) : null)
  }, [body, selected])

  useLayoutEffect(() => {
    const page = body()
    if (!page) return
    let before: ReturnType<typeof places> | null = null
    if (shown.current !== link) {
      before = shown.current && !reducedMotion() ? places(page, shown.current) : null
      fill(page.ownerDocument, link)
      shown.current = link
    }
    // Measured before anything moves: the outline goes to where the text ends up.
    place()
    if (before) {
      glide(page, link, before)
      settled.current = performance.now() + GLIDE_MS
    }
  }, [link, body, place])

  // A narrower panel or a picture that has loaded moves things. An edit's own change of size is
  // already measured, and measuring again would catch the text on its way.
  useEffect(() => {
    const page = body()
    if (!page || typeof ResizeObserver === 'undefined') return
    let last = `${frame.current?.clientWidth} ${page.offsetHeight}`
    let later = 0
    const seen = new ResizeObserver(() => {
      const now = `${frame.current?.clientWidth} ${page.offsetHeight}`
      if (now === last) return
      last = now
      // Text on its way to its place: measure once it is there. (A picture may have loaded meanwhile.)
      window.clearTimeout(later)
      const wait = settled.current - performance.now()
      if (wait > 0) later = window.setTimeout(place, wait)
      else place()
    })
    seen.observe(page)
    seen.observe(frame.current!)
    return () => {
      seen.disconnect()
      window.clearTimeout(later)
    }
  }, [body, place])

  const onLoad = () => {
    const doc = frame.current?.contentDocument
    // Something in the page led the frame away (a link, by a screen reader): bring the shell back.
    if (!doc || /^https?:/.test(doc.URL)) {
      if (frame.current) frame.current.srcdoc = srcDoc
      return
    }
    shown.current = null
    setLoads((n) => n + 1)
  }

  const onTap = (e: MouseEvent<HTMLDivElement>) => {
    const page = body()
    if (!page) return
    const at = e.currentTarget.getBoundingClientRect()
    const [x, y] = [e.clientX - at.left, e.clientY - at.top]
    let hit = page.ownerDocument.elementFromPoint?.(x, y)?.closest(`[${MARKER}]`) ?? null
    if (!hit) {
      // Between two blocks, or beside one: the nearest.
      let nearest = 24
      for (const node of page.querySelectorAll(`[${MARKER}]`)) {
        const r = node.getBoundingClientRect()
        const away = Math.max(r.top - y, y - r.bottom, 0)
        if (r.height > 0 && away <= nearest) [hit, nearest] = [node, away]
      }
    }
    const element = hit && link.elements.find((el) => el.token === markerOf(hit))
    if (element) onPick(element)
  }

  const { elements } = link
  const index = selected ? elements.indexOf(selected) : -1
  const step = (by: number) => {
    const next = elements[(index + by + elements.length) % elements.length]
    if (next) onPick(next)
  }

  return (
    <div className="pz-panel pz-linked-page">
      <div className="pz-panel-bar">
        <span className="pz-file">{solved ? 'Result' : 'Your page'}</span>
        <span className="pz-parts" role="group" aria-label="Parts of the page">
          {/* aria-disabled, not disabled: a disabled button drops keyboard focus. */}
          <button
            type="button"
            aria-label="Show the part before"
            aria-disabled={elements.length === 0}
            onClick={() => step(-1)}
          >
            <ChevronLeft aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Show the next part"
            aria-disabled={elements.length === 0}
            onClick={() => step(1)}
          >
            <ChevronRight aria-hidden />
          </button>
        </span>
      </div>
      {/* The learner's page is shown as a browser would, dark on white, so its outline is the light theme's. */}
      <div className="pz-page" data-theme="frost">
        <iframe
          ref={frame}
          title={solved ? 'Result of your HTML' : 'Your page so far'}
          sandbox="allow-same-origin"
          // Nothing in it takes the keyboard, so it is no stop on the way to Check.
          tabIndex={-1}
          srcDoc={srcDoc}
          onLoad={onLoad}
          style={{ height: height || undefined }}
        />
        {/* For the pointer only; the two buttons above do the same for everyone else. */}
        <div className="pz-page-taps" aria-hidden="true" onClick={onTap}>
          {mark && selected && (
            <div
              className={mark.words ? 'pz-page-mark pz-page-words' : 'pz-page-mark'}
              style={{ top: mark.top, left: mark.left, width: mark.width, height: mark.height }}
            >
              <b style={mark.tag}>{labelFor(selected.name)}</b>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
