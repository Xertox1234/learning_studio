import { describe, expect, it, vi } from 'vitest'
import { buildPreview } from './buildPreview'
import { PREVIEW_RUNTIME } from './previewRuntime'

type F = { name: string; content: string }

function build(files: F[], entry?: string): Document {
  const result = buildPreview(files, entry)
  if (!('html' in result)) throw new Error('expected html')
  return new DOMParser().parseFromString(result.html, 'text/html')
}

const PAGE = (head: string, body = '') =>
  `<!doctype html><html><head>${head}</head><body>${body}</body></html>`

describe('buildPreview', () => {
  it('turns a stylesheet link into a style holding the file content', () => {
    const doc = build([
      { name: 'index.html', content: PAGE('<link rel="stylesheet" href="./STYLE.css">') },
      { name: 'style.css', content: 'h1 { color: red; }' },
    ])
    expect(doc.querySelector('link')).toBeNull()
    const styles = doc.querySelectorAll('style')
    expect(styles).toHaveLength(1)
    expect(styles[0].textContent).toBe('h1 { color: red; }')
  })

  it('inlines a script and ends it with a sourceURL comment', () => {
    const doc = build([
      { name: 'index.html', content: PAGE('', '<script src="Script.js"></script>') },
      { name: 'script.js', content: 'console.log(1)' },
    ])
    const scripts = Array.from(doc.body.querySelectorAll('script'))
    expect(scripts).toHaveLength(1)
    expect(scripts[0].hasAttribute('src')).toBe(false)
    expect(scripts[0].textContent).toBe('console.log(1)\n//# sourceURL=script.js')
  })

  it('leaves https and unknown relative references as written', () => {
    const doc = build([
      {
        name: 'index.html',
        content: PAGE(
          '<link rel="stylesheet" href="https://cdn.example.com/a.css"><link rel="stylesheet" href="nope.css">',
          '<script src="https://cdn.example.com/a.js"></script><script src="nope.js"></script>',
        ),
      },
    ])
    expect(doc.querySelector('link[href="https://cdn.example.com/a.css"]')).not.toBeNull()
    expect(doc.querySelector('link[href="nope.css"]')).not.toBeNull()
    expect(doc.querySelector('script[src="https://cdn.example.com/a.js"]')).not.toBeNull()
    expect(doc.querySelector('script[src="nope.js"]')).not.toBeNull()
  })

  it('keeps the full content of a script containing </script> and a style containing </style>', () => {
    const js = 'const s = "</script>"; const t = "</SCRIPT >"; // <!-- end'
    const css = '/* </style> */ a::before { content: "</STYLE>"; }'
    const doc = build([
      {
        name: 'index.html',
        content: PAGE('<link rel="stylesheet" href="a.css">', '<script src="a.js"></script><p id="after">x</p>'),
      },
      { name: 'a.js', content: js },
      { name: 'a.css', content: css },
      { name: 'data.json', content: '{"x":"</script><!--<script>"}' },
    ])
    // the runtime, the data block and the learner's script: nothing split or extra
    const scripts = Array.from(doc.querySelectorAll('script'))
    expect(scripts).toHaveLength(3)
    const learner = scripts[2]
    expect(learner.textContent).toBe(js.replace(/<\/script/gi, '<\\/script') + '\n//# sourceURL=a.js')
    expect(learner.textContent).toContain('<\\/script>')
    const styles = doc.querySelectorAll('style')
    expect(styles).toHaveLength(1)
    expect(styles[0].textContent).toBe(css.replace(/<\/style/gi, '<\\/style'))
    // the page after the script still parsed as a page, not as script text
    expect(doc.getElementById('after')?.textContent).toBe('x')
    // the JSON block round-trips through the parser
    const data = scripts[1].textContent ?? ''
    const json = data.replace(/^window\.__PROJECT_FILES__=/, '').replace(/;$/, '')
    expect(JSON.parse(json)).toEqual({ 'a.js': js, 'a.css': css, 'data.json': '{"x":"</script><!--<script>"}' })
    expect(json).not.toContain('<')
  })

  it('turns an img src naming a project svg into a data URL', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"/></svg>'
    const doc = build([
      { name: 'index.html', content: PAGE('', '<img src="logo.svg"><img src="other.png">') },
      { name: 'logo.svg', content: svg },
    ])
    const [a, b] = Array.from(doc.querySelectorAll('img'))
    const src = a.getAttribute('src') ?? ''
    expect(src.startsWith('data:image/svg+xml')).toBe(true)
    expect(decodeURIComponent(src.slice(src.indexOf(',') + 1))).toBe(svg)
    expect(b.getAttribute('src')).toBe('other.png')
  })

  it('puts the runtime script first in head, also without head or html', () => {
    for (const content of ['<p>hi</p>', '<body><p>hi</p></body>', PAGE('<title>t</title>')]) {
      const doc = build([{ name: 'index.html', content }])
      const first = doc.head.firstElementChild
      expect(first?.tagName).toBe('SCRIPT')
      expect(first?.textContent).toBe(PREVIEW_RUNTIME)
    }
  })

  it('reports a missing entry file', () => {
    expect(buildPreview([{ name: 'a.css', content: '' }])).toEqual({ missing: 'index.html' })
    expect(buildPreview([], 'about.html')).toEqual({ missing: 'about.html' })
  })

  it('builds the named entry file', () => {
    const doc = build(
      [
        { name: 'index.html', content: '<h1>home</h1>' },
        { name: 'about.html', content: '<h1>about</h1>' },
      ],
      'about.html',
    )
    expect(doc.querySelector('h1')?.textContent).toBe('about')
  })

  it('builds an empty entry file', () => {
    const doc = build([{ name: 'index.html', content: '' }])
    expect(doc.head.firstElementChild?.textContent).toBe(PREVIEW_RUNTIME)
  })
})

type Handler = (event: Record<string, unknown>) => void

function runRuntime(files: Record<string, string> = {}) {
  const posted: Array<Record<string, unknown>> = []
  const handlers: Record<string, Handler[]> = {}
  const realFetch = vi.fn()
  const win: Record<string, unknown> = {
    __PROJECT_FILES__: files,
    parent: { postMessage: (msg: Record<string, unknown>) => posted.push(msg) },
    console: { log() {}, info() {}, warn() {}, error() {}, debug() {} },
    addEventListener: (type: string, fn: Handler) => {
      ;(handlers[type] ||= []).push(fn)
    },
    document: { addEventListener() {} },
    fetch: realFetch,
    Response,
  }
  new Function('window', PREVIEW_RUNTIME)(win)
  return { win, posted, handlers, realFetch }
}

describe('PREVIEW_RUNTIME', () => {
  it('does not contain a script end tag', () => {
    expect(/<\/script/i.test(PREVIEW_RUNTIME)).toBe(false)
  })

  it('posts console.log as a console message', () => {
    const { win, posted } = runRuntime()
    ;(win.console as Console).log('a', { b: 1 })
    expect(posted).toEqual([{ type: 'console', level: 'log', text: 'a {"b":1}' }])
  })

  it('caps a console text at 2,000 characters', () => {
    const { win, posted } = runRuntime()
    ;(win.console as Console).warn('x'.repeat(5000))
    expect(posted).toHaveLength(1)
    expect(posted[0].level).toBe('warn')
    expect((posted[0].text as string).length).toBe(2000)
  })

  it('posts an error event with file and line', () => {
    const { handlers, posted } = runRuntime()
    handlers.error[0]({ message: 'boom', filename: 'script.js', lineno: 7 })
    expect(posted).toEqual([
      { type: 'console', level: 'error', text: 'boom', file: 'script.js', line: 7 },
    ])
  })

  it('answers fetch of a project file from the project and passes other requests on', async () => {
    const { win, realFetch } = runRuntime({ 'data.json': '{"ok":true}' })
    const fetchFn = win.fetch as (u: string) => Promise<Response>
    const res = await fetchFn('./Data.json')
    expect(await res.json()).toEqual({ ok: true })
    realFetch.mockResolvedValue('real')
    await fetchFn('https://example.com/x')
    expect(realFetch).toHaveBeenCalledTimes(1)
  })
})
