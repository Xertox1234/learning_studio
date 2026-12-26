// The linked view of an HTML puzzle: the element marked in the code and on the page, the
// sentence, and what keeps the learner's page apart from this one.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import PuzzleCard from './PuzzleCard'
import { SPEAK_AFTER_MS } from './LinkedSentence'
import { fromFillBlankBlock, fromTapBuildBlock } from './parse'
import type { ParseResult, PuzzleLanguage, PuzzleSpec } from './types'
import { usePuzzle } from './usePuzzle'

beforeAll(() => {
  const emptyRect = (): DOMRect => new DOMRect(0, 0, 0, 0)
  const emptyList = (): DOMRectList => Object.assign([], { item: () => null }) as unknown as DOMRectList
  Range.prototype.getClientRects ??= emptyList
  Range.prototype.getBoundingClientRect ??= emptyRect
})
afterEach(() => vi.useRealTimers())

function spec(r: ParseResult): PuzzleSpec {
  if (!r.ok) throw new Error(r.error)
  return r.spec
}

const tap = spec(
  fromTapBuildBlock({
    language: 'html',
    template: '<h1>Workshop{{SLOT_1}}\n<p>The class is on Tuesday.</p>\n<p>Unplug your lamp.</p>',
    solutions: { '1': ['</h1>'] },
    distractors: ['</p>'],
  }),
)
const typed = (template: string, language: PuzzleLanguage = 'html'): PuzzleSpec =>
  spec(fromFillBlankBlock({ language, template, solutions: { '1': '</h1>' } }))

function Card({ s, linked = true }: { s: PuzzleSpec; linked?: boolean }) {
  const puzzle = usePuzzle(s)
  return <PuzzleCard puzzle={puzzle} spec={s} isDark={false} onEnter={() => {}} linked={linked} />
}

/** jsdom does not read srcdoc, but it does load the frame: a blank page stands in for the shell. */
const frame = (): HTMLIFrameElement => document.querySelector('iframe')!
const loaded = (): HTMLElement => {
  fireEvent.load(frame())
  return frame().contentDocument!.body
}
const sentence = (): string | null | undefined => document.querySelector('.pz-say p')?.textContent
const gapField = (): HTMLInputElement => document.querySelector<HTMLInputElement>('input.pz-field')!
/** What is tinted, in code order: the fixed code the style sheet names, and gaps by their class. */
const marked = (part: 'edge' | 'in'): string => {
  const sheets = [...document.querySelectorAll<HTMLStyleElement>('.pz-code style')]
  const rule = sheets.flatMap((s) => [...s.sheet!.cssRules]).find((r) => r.cssText.includes(`background: var(--pz-${part}-bg)`))
  const named = rule ? `${(rule as CSSStyleRule).selectorText}, ` : ''
  return [...document.querySelectorAll(`${named}.pz-code .pz-link-${part}`)].map((e) => e.textContent).join('|')
}

describe('linked code and page', () => {
  it('marks the element the empty gap leaves open, and says so', () => {
    render(<Card s={tap} />)
    expect(marked('edge')).toBe('<h1>')
    expect(marked('in')).toContain('Unplug your lamp.')
    expect(sentence()).toBe('The heading starts at <h1> and nothing ends it, so it takes in both lines below.')
    expect(document.querySelector('.pz-link-rail')).toBeTruthy()
  })

  it('follows a piece as it is placed and taken back', () => {
    render(<Card s={tap} />)
    const page = loaded()
    expect(page.querySelector('h1')?.textContent).toContain('Unplug')
    fireEvent.click(screen.getByRole('button', { name: 'Place </h1>' }))
    expect(marked('edge')).toContain('</h1>')
    expect(marked('in')).toBe('Workshop')
    expect(sentence()).toBe('The heading ends at </h1>. The lines below are ordinary paragraphs.')
    expect(page.querySelector('h1')?.textContent).toBe('Workshop')
    fireEvent.click(screen.getByRole('button', { name: 'Remove </h1>' }))
    expect(sentence()).toContain('nothing ends it')
  })

  it('steps through the parts of the page with two buttons, round to the start', () => {
    render(<Card s={tap} />)
    const next = screen.getByRole('button', { name: 'Show the next part' })
    fireEvent.click(next)
    expect(marked('in')).toBe('The class is on Tuesday.')
    fireEvent.click(next)
    fireEvent.click(next)
    expect(marked('edge')).toBe('<h1>')
    fireEvent.click(screen.getByRole('button', { name: 'Show the part before' }))
    expect(marked('in')).toBe('Unplug your lamp.')
  })

  it('goes back to the edited element after a pick', () => {
    render(<Card s={tap} />)
    fireEvent.click(screen.getByRole('button', { name: 'Show the next part' }))
    fireEvent.click(screen.getByRole('button', { name: 'Place </p>' }))
    expect(marked('edge')).toContain('<h1>')
    expect(sentence()).toContain('</p> ends a paragraph, not a heading.')
  })

  it('selects a part of the page that is tapped', () => {
    render(<Card s={tap} />)
    const page = loaded()
    page.ownerDocument.elementFromPoint = () => page.querySelectorAll('p')[1]
    fireEvent.click(document.querySelector('.pz-page-taps')!, { clientX: 5, clientY: 5 })
    expect(marked('in')).toBe('Unplug your lamp.')
  })

  // jsdom has no layout, so each element is given a place.
  const outlineOf = (template: string, tag: string): HTMLElement => {
    render(<Card s={typed(template)} />)
    const page = loaded()
    const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect')
    rects.mockImplementation(function (this: Element) {
      return this.localName === tag ? new DOMRect(100, 20, 60, 18) : new DOMRect(20, 20, 300, 24)
    })
    page.ownerDocument.elementFromPoint = () => page.querySelector(tag)
    fireEvent.click(document.querySelector('.pz-page-taps')!, { clientX: 5, clientY: 5 })
    rects.mockRestore()
    return document.querySelector<HTMLElement>('.pz-page-mark')!
  }

  it.each(['a', 'strong', 'em'])('leaves the spaces beside marked words clear: %s', (tag) => {
    const mark = outlineOf(`<p>from the <${tag}>seed swap</${tag}> and {{BLANK_1}}</p>`, tag)
    // A space is about 4 pixels wide.
    expect(100 - parseFloat(mark.style.left)).toBeLessThanOrEqual(1)
    expect(parseFloat(mark.style.width)).toBeLessThanOrEqual(62)
    expect(mark.classList.contains('pz-page-words')).toBe(true)
  })

  it.each(['h2', 'img'])('keeps the whole outline round a block or a picture: %s', (tag) => {
    const mark = outlineOf('<p>Hi {{BLANK_1}}</p>\n<h2>Soup</h2>\n<img src="a.jpg" alt="A tree">', tag)
    expect(mark.classList.contains('pz-page-words')).toBe(false)
    expect(100 - parseFloat(mark.style.left)).toBeGreaterThanOrEqual(4)
  })

  it('keeps focus and the caret in a typed gap while the marks change', () => {
    render(<Card s={typed('<h1>Hi{{BLANK_1}}\n<p>There</p>')} />)
    const gap = gapField()
    gap.focus()
    for (const value of ['<', '</', '</h', '</h1', '</h1>']) {
      fireEvent.input(gap, { target: { value } })
      gap.setSelectionRange(1, 1)
      expect(document.activeElement).toBe(gap)
      expect(gap.isConnected).toBe(true)
    }
    expect(gap.classList.contains('pz-link-edge')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Show the next part' }))
    expect(gap.isConnected).toBe(true)
    expect(gap.selectionStart).toBe(1)
    expect(gap.classList.contains('pz-link-edge')).toBe(false)
  })

  // The selection moves to another element on the gap's own line as the tag is finished.
  it.each([
    ['<p>Mind {{BLANK_1}}the step</p>', '<strong>'],
    ['<{{BLANK_1}}>Shop</h1>\n<p>Open</p>', 'h1'],
    ['{{BLANK_1}}Shop</p>', '<p>'],
    // The quote mark changes the colour of the code beside the gap.
    ['<p>At the <a href="shop.html{{BLANK_1}}>shop</a>.</p>', '">'],
    ['<p>At the <a href={{BLANK_1}}shop.html">shop</a>.</p>', '"'],
  ])('never redraws the gap being typed in: %s', (template, answer) => {
    render(<Card s={typed(template)} />)
    const gap = gapField()
    gap.focus()
    for (let i = 1; i <= answer.length; i++) {
      fireEvent.input(gap, { target: { value: answer.slice(0, i) } })
      expect(gapField()).toBe(gap)
      expect(document.activeElement).toBe(gap)
    }
  })

  it('reads the sentence out once typing has stopped, and nothing before the first change', () => {
    vi.useFakeTimers()
    render(<Card s={typed('<h1>Hi{{BLANK_1}}\n<p>There</p>')} />)
    const status = () => document.querySelector('.pz-say [role="status"]')?.textContent
    act(() => vi.advanceTimersByTime(SPEAK_AFTER_MS * 2))
    expect(status()).toBe('')
    const gap = gapField()
    fireEvent.input(gap, { target: { value: '</h1' } })
    act(() => vi.advanceTimersByTime(SPEAK_AFTER_MS - 100))
    fireEvent.input(gap, { target: { value: '</h1>' } })
    act(() => vi.advanceTimersByTime(SPEAK_AFTER_MS - 100))
    expect(status()).toBe('')
    expect(sentence()).toContain('ends at </h1>')
    act(() => vi.advanceTimersByTime(100))
    expect(status()).toBe('The heading ends at </h1>. The line below is an ordinary paragraph.')
    fireEvent.click(screen.getByRole('button', { name: 'Show the next part' }))
    act(() => vi.advanceTimersByTime(SPEAK_AFTER_MS))
    expect(status()).toMatch(/^Paragraph, “There”, 2 of 2\. /)
  })
})

describe('what a screen reader hears', () => {
  const status = () => document.querySelector('.pz-say [role="status"]')?.textContent
  const next = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Show the next part' }))
    act(() => vi.advanceTimersByTime(SPEAK_AFTER_MS))
    return status()
  }

  it('tells two pictures apart, by their words and their place', () => {
    vi.useFakeTimers()
    render(<Card s={typed('<img src="a.jpg" alt="A tree">\n<img src="b.jpg">\n<img src="c.jpg">{{BLANK_1}}')} />)
    const heard = [next(), next(), next()]
    expect(new Set(heard).size).toBe(3)
    expect(heard.join()).toContain('Picture, “A tree”, 1 of 3.')
  })

  it('names what an edit made when there is no sentence for it', () => {
    vi.useFakeTimers()
    render(<Card s={typed('<img src="tree.jpg" alt="A tree"{{BLANK_1}}')} />)
    fireEvent.input(gapField(), { target: { value: '>' } })
    act(() => vi.advanceTimersByTime(SPEAK_AFTER_MS))
    expect(status()).toBe('Picture, “A tree”, 1 of 1.')
  })
})

describe('what keeps the page apart', () => {
  it('lets the linked frame be measured, and never run a script', () => {
    render(<Card s={tap} />)
    expect(frame().getAttribute('sandbox')).toBe('allow-same-origin')
    const shell = frame().getAttribute('srcdoc')!
    const policy = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(shell)![1]
    expect(policy).toContain("default-src 'none'")
    expect(policy).toContain("script-src 'none'")
    expect(policy).toContain("form-action 'none'")
    expect(shell.indexOf('Content-Security-Policy')).toBeLessThan(shell.indexOf('<style>'))
    // The learner's code is never part of what the frame is loaded with.
    expect(shell).not.toContain('Workshop')
  })

  it('takes scripts, handlers, frames and unsafe addresses out of what is typed', () => {
    render(
      <Card
        s={typed(
          '<h1>Hi{{BLANK_1}}\n<p onclick="alert(1)">Safe</p>\n<script>alert(2)</script>\n<a href="javascript:alert(3)" target="_top">x</a>\n<iframe src="/"></iframe>\n<img src="x.png" onerror="alert(4)">',
        )}
      />,
    )
    const page = loaded()
    fireEvent.input(gapField(), {
      target: { value: '</h1><svg onload="alert(5)"></svg><p onpointerover="alert(6)">Typed</p>' },
    })
    expect(page.textContent).toContain('Safe')
    expect(page.textContent).toContain('Typed')
    expect(page.querySelector('script, iframe, svg, object, embed')).toBeNull()
    for (const e of page.querySelectorAll('*')) {
      expect(e.getAttributeNames().filter((n) => n.startsWith('on') || n === 'target')).toEqual([])
    }
    expect(page.querySelector('a')?.getAttribute('href') ?? '').not.toContain('javascript')
    expect(page.querySelector('a')?.getAttribute('tabindex')).toBe('-1')
  })

  it('shows what is written on the body tag, cleaned', () => {
    render(<Card s={typed('<body bgcolor="gold" onload="alert(1)"><h1>Hi{{BLANK_1}}</body>')} />)
    const page = loaded()
    expect(page.getAttribute('bgcolor')).toBe('gold')
    expect(page.hasAttribute('onload')).toBe(false)
  })

  it('leaves the frame sealed everywhere the view is not linked', () => {
    render(<Card s={tap} linked={false} />)
    expect(frame().getAttribute('sandbox')).toBe('')
    expect(document.querySelector('.pz-linked, .pz-say, .pz-link-rail, .pz-link-edge')).toBeNull()
  })

  it('leaves other languages as they are', () => {
    render(<Card s={typed('print("{{BLANK_1}}")', 'python')} />)
    expect(document.querySelector('iframe, .pz-linked, .pz-say, .pz-link-rail')).toBeNull()
  })
})
