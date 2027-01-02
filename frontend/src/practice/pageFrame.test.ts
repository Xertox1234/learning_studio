import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPageFrame, type PageFrame } from './pageFrame'

const PICTURES = { 'cat.webp': '/media/practice/cat.123.webp' }
let host: HTMLElement
let page: PageFrame

const frame = (): HTMLIFrameElement => host.querySelector('iframe')!
const body = (): HTMLElement => frame().contentDocument!.body

beforeEach(async () => {
  host = document.createElement('div')
  document.body.append(host)
  page = createPageFrame(host, 'h1 { color: red }', PICTURES)
  // jsdom does not load a srcdoc: put it there as a browser would.
  frame().contentDocument!.write(frame().srcdoc)
  frame().dispatchEvent(new Event('load'))
  await page.ready
})
afterEach(() => host.remove())

describe('the frame', () => {
  it('may run no script and leave to nowhere', () => {
    expect(frame().getAttribute('sandbox')).toBe('allow-same-origin')
    expect(frame().srcdoc).toContain("default-src 'none'; script-src 'none'; style-src 'unsafe-inline'")
    expect(frame().srcdoc).toContain("form-action 'none'")
    expect(frame().srcdoc).toContain("base-uri 'none'")
  })

  it('may fetch the pictures of the session and the fonts, and nothing else', () => {
    const policy = frame().srcdoc.match(/content="([^"]*)"/)![1]
    expect(policy).toContain(`img-src ${window.location.origin}/media/practice/cat.123.webp;`)
    expect(policy).not.toMatch(/\*|https?:(?!\/\/)|data:/)
  })

  it('has its policy before anything it could apply to', () => {
    expect(frame().srcdoc.indexOf('Content-Security-Policy')).toBeLessThan(frame().srcdoc.indexOf('<style'))
  })

  it('takes no keyboard and has a name', () => {
    expect(frame().tabIndex).toBe(-1)
    expect(frame().title).toBe('The page it makes')
  })

  it("holds the session's own styling", () => {
    expect(frame().contentDocument!.head.textContent).toContain('h1 { color: red }')
  })
})

describe('the page', () => {
  it('shows ordinary code as it is', () => {
    page.show(['<h1>Moon Café</h1>', 'Cake <s>9</s> <small>5</small>', '<input type="text">', '<p style="color:red">Red</p>'])
    for (const tag of ['h1', 's', 'small', 'input', 'p[style]']) expect(body().querySelector(tag), tag).not.toBeNull()
  })

  it('takes out scripts, handlers and frames', () => {
    page.show(['<script>1</script><img src="x" onerror="1"><iframe src="/"></iframe><a href="javascript:1">a</a>'])
    expect(body().querySelector('script, iframe, [onerror]')).toBeNull()
    expect(body().querySelector('a')!.hasAttribute('href')).toBe(false)
  })

  it('keeps the tree a browser makes of a tag left open', () => {
    page.show(['Cake <s>9<s> 5<br>', 'Soup'])
    expect(body().querySelectorAll('s')).toHaveLength(2)
    expect(body().querySelector('s > s')!.textContent).toContain('Soup')
  })

  it('shows what was styled in the code, and on the body tag', () => {
    page.show(['<style>p { color: red }</style>', '<body style="color: blue">', '<p>Hi</p>'])
    expect(body().querySelector('style')!.textContent).toContain('p { color: red }')
    expect(body().style.color).toBe('blue')
    page.show(['<p>Hi</p>'])
    expect(body().style.color).toBe('')
    expect(body().querySelector('style')).toBeNull()
  })

  it('gives a known picture its address, and shows one with an unknown name as missing', () => {
    page.show(['<img src="cat.webp"><img src="dog.webp"><img src="toString">'])
    expect([...body().querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual([
      `${window.location.origin}/media/practice/cat.123.webp`,
      '',
      '',
    ])
  })

  it('lets the keyboard into nothing on it', () => {
    page.show(['<a href="https://example.com">a</a><button>b</button>'])
    for (const element of body().querySelectorAll('a, button')) expect(element.getAttribute('tabindex')).toBe('-1')
  })

  it('shows what was asked for before it was ready', async () => {
    const early = document.createElement('div')
    document.body.append(early)
    const second = createPageFrame(early, '', {})
    second.show(['<b>early</b>'])
    const its = early.querySelector('iframe')!
    its.contentDocument!.write(its.srcdoc)
    its.dispatchEvent(new Event('load'))
    await second.ready
    expect(its.contentDocument!.querySelector('b')).not.toBeNull()
    early.remove()
  })
})

describe('where things are', () => {
  const at = (left: number, top: number): DOMRect => new DOMRect(left, top, 10, 5)

  it('finds words, in the coordinates of the window', () => {
    page.show(['Cake <s>9</s> 5'])
    frame().getBoundingClientRect = () => at(100, 200)
    let found = ''
    const its = frame().contentWindow as unknown as typeof globalThis
    const range = its.Range.prototype as { getBoundingClientRect: (this: Range) => DOMRect }
    range.getBoundingClientRect = function () {
      found = this.toString()
      return at(3, 4)
    }
    expect(page.boxOf('9')).toMatchObject({ left: 103, top: 204, width: 10, height: 5 })
    expect(found).toBe('9')
    // Words that run through more than one element.
    page.boxOf('Cake 9')
    expect(found).toBe('Cake 9')
    expect(page.boxOf('Tea')).toBeNull()
  })

  it('finds a picture by its description', () => {
    page.show(['<img src="cat.webp" alt="A cat">'])
    frame().getBoundingClientRect = () => at(100, 200)
    body().querySelector('img')!.getBoundingClientRect = () => at(1, 1)
    expect(page.boxOf('A cat')).toMatchObject({ left: 101, top: 201 })
  })

  it('finds a picture by its name, also when there is none of that name', () => {
    page.show(['<img src="cat.webp"><img src="dog.webp">'])
    frame().getBoundingClientRect = () => at(100, 200)
    const [cat, dog] = body().querySelectorAll('img')
    cat.getBoundingClientRect = () => at(1, 1)
    dog.getBoundingClientRect = () => at(30, 1)
    expect(page.boxOf('cat.webp')).toMatchObject({ left: 101 })
    expect(page.boxOf('dog.webp')).toMatchObject({ left: 130 })
  })

  it('gives the elements whose strokes are drawn', () => {
    page.show(['<s>a</s> <s>b</s> c'])
    expect(page.strokes('s').map((s) => s.textContent)).toEqual(['a', 'b'])
  })
})
