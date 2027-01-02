import { cleanPage } from '../utils/sanitize'
import { FONTS } from './fonts'

// The page the code makes, as the browser makes it. Like components/puzzle/LinkedPage.tsx it stands
// in a frame that runs no script, and is cleaned before it goes in: what is shown is really what the
// code does, and nothing in it can reach the player.

export interface PageFrame {
  /** Settled once the frame can be written to. `show` may be called before. */
  readonly ready: Promise<void>
  show(code: readonly string[]): void
  /** Settled once these pictures are there, or have failed: from then on a page that shows one has its full height at once. */
  fetched(names: readonly string[]): Promise<void>
  /** Where these words are, or the picture they describe or name, in the window's coordinates. */
  boxOf(words: string): DOMRect | null
  strokes(selector: string): HTMLElement[]
}

const absolute = (address: string): string => new URL(address, window.location.href).href

/** Loaded once. Its policy comes before anything else in it: it fetches these files and no others. */
function shell(pictures: readonly string[]): string {
  const fonts = Object.entries(FONTS).map(([name, address]) => [name, absolute(address)])
  const policy = [
    "default-src 'none'",
    "script-src 'none'",
    "style-src 'unsafe-inline'",
    `img-src ${pictures.join(' ') || "'none'"}`,
    `font-src ${fonts.map(([, address]) => address).join(' ')}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')
  return (
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">` +
    '<meta name="color-scheme" content="light"><style>' +
    fonts.map(([name, address]) => `@font-face{font-family:'${name}';src:url('${address}')}`).join('') +
    "html{box-sizing:border-box;overflow:hidden;font-family:'Instrument Sans',sans-serif;-webkit-text-size-adjust:none}" +
    ':where(body){margin:0;display:flow-root;overflow-wrap:break-word}:where(img){max-width:100%}' +
    ':where(h1,h2,h3){margin:.4em 0;line-height:1.15}:where(h1){font-size:1.5em}:where(h2){font-size:1.25em}:where(h3){font-size:1.1em}' +
    '</style></html>'
  )
}

/** The code as a page: cleaned, and with the real addresses of the pictures it names. */
function parse(code: readonly string[], pictures: ReadonlyMap<string, string>): HTMLElement {
  const made = new DOMParser().parseFromString(code.join('\n'), 'text/html')
  const page = made.body
  page.prepend(...made.head.querySelectorAll('style'))
  cleanPage(page)
  for (const picture of page.querySelectorAll<HTMLElement>('img[src]')) {
    const name = picture.getAttribute('src')!
    picture.dataset.name = name
    // An unknown name is a picture that is missing: shown as one, without asking for it.
    picture.setAttribute('src', pictures.get(name) ?? '')
  }
  // The page is for looking at.
  for (const element of page.querySelectorAll('a, button, input, select, textarea, summary, [tabindex]')) {
    element.setAttribute('tabindex', '-1')
  }
  return page
}

/** The text nodes under `root` that hold these words, as a range; the words may run through several. */
export function rangeOf(root: HTMLElement, words: string): Range | null {
  const doc = root.ownerDocument
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes: { node: Node; from: number }[] = []
  let text = ''
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest('style')) continue
    nodes.push({ node, from: text.length })
    text += node.nodeValue ?? ''
  }
  const start = text.indexOf(words)
  if (start < 0) return null
  const end = start + words.length
  const range = doc.createRange()
  const first = nodes.filter(({ from }) => from <= start).at(-1)!
  const last = nodes.filter(({ from }) => from < end).at(-1)!
  range.setStart(first.node, start - first.from)
  range.setEnd(last.node, end - last.from)
  return range
}

/**
 * Puts the frame in `host`. The page takes its text size, line height and padding from it:
 * `font-size`, `line-height`, `text-align`, `--page-padding` and its least height, `--least`.
 */
export function createPageFrame(host: HTMLElement, look: string, pictures: Readonly<Record<string, string>>): PageFrame {
  const addresses = new Map(Object.entries(pictures).map(([name, address]) => [name, absolute(address)]))
  const frame = document.createElement('iframe')
  frame.title = 'The page it makes'
  frame.setAttribute('sandbox', 'allow-same-origin')
  frame.tabIndex = -1
  let code: readonly string[] = []
  let loaded = false
  const kept: HTMLImageElement[] = []

  const fit = (): void => {
    const root = frame.contentDocument?.documentElement
    if (!root) return
    const style = getComputedStyle(host)
    root.style.fontSize = style.fontSize
    root.style.lineHeight = style.lineHeight
    root.style.textAlign = style.textAlign
    root.style.padding = style.getPropertyValue('--page-padding')
    // The page itself is this high, not only its frame, or its background would start again below it.
    root.style.minHeight = style.getPropertyValue('--least')
    frame.style.height = `${root.offsetHeight}px`
  }
  const fill = (): void => {
    const body = frame.contentDocument?.body
    if (!body) return
    const page = parse(code, addresses)
    for (const name of body.getAttributeNames()) body.removeAttribute(name)
    for (const { name, value } of page.attributes) body.setAttribute(name, value)
    body.replaceChildren(...page.childNodes)
    fit()
  }

  const seen = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(fit)
  const html = shell([...addresses.values()])
  const ready = new Promise<void>((resolve) => {
    frame.addEventListener('load', () => {
      const doc = frame.contentDocument
      // Something in the page led the frame away: bring the shell back.
      if (!doc || /^https?:/.test(doc.URL)) {
        frame.srcdoc = html
        return
      }
      loaded = true
      const style = doc.createElement('style')
      style.textContent = look
      doc.head.append(style)
      fill()
      // A font or a picture that arrives, or a turned phone, changes the page's height.
      seen?.disconnect()
      seen?.observe(doc.body)
      seen?.observe(host)
      resolve()
    })
  })
  frame.srcdoc = html
  host.append(frame)

  return {
    ready,
    show(next) {
      code = next
      if (loaded) fill()
    },
    async fetched(names) {
      if (!names.length) return
      await ready
      await Promise.all(
        names.map((name) => {
          // In the frame's own document: a browser keeps what it has loaded for each document.
          const picture = frame.contentDocument!.createElement('img')
          picture.src = addresses.get(name) ?? ''
          kept.push(picture)
          return picture.decode().catch(() => {})
        }),
      )
    },
    boxOf(words) {
      const body = frame.contentDocument?.body
      if (!body) return null
      const picture = [...body.querySelectorAll('img')].find((img) => img.alt === words || img.dataset.name === words)
      const box = (rangeOf(body, words) ?? picture)?.getBoundingClientRect()
      if (!box) return null
      const at = frame.getBoundingClientRect()
      return new DOMRect(at.left + box.left, at.top + box.top, box.width, box.height)
    },
    strokes(selector) {
      return [...(frame.contentDocument?.querySelectorAll<HTMLElement>(selector) ?? [])]
    },
  }
}
