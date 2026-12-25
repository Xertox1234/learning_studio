import { describe, expect, it } from 'vitest'
import { elementAtCode, elementFor, fillSource, linkPage, tokenise, type PageElement, type PageLink } from './pageLink'
import { labelFor, plainText, runOnSentence, sentenceFor, untaggedSentence } from './pageSentence'

const read = (template: string, answers: Record<string, string> = {}): PageLink =>
  linkPage(fillSource(template, (id) => answers[id] ?? ''))

const code = (link: PageLink, e: PageElement | null | undefined): string | undefined =>
  e ? link.source.text.slice(e.from, e.to) : undefined

const named = (link: PageLink, name: string): PageElement => link.elements.find((e) => e.name === name)!

const say = (link: PageLink, e: PageElement): string | null => {
  const s = sentenceFor(link, e)
  return s && plainText(s)
}

describe('tokenise', () => {
  const kinds = (text: string) => tokenise(text).map((t) => [t.kind, text.slice(t.from, t.to)])

  it('splits tags from text, and lets a quoted > stand', () => {
    expect(kinds('<p title="a > b">Hi</p>')).toEqual([
      ['open', '<p title="a > b">'],
      ['text', 'Hi'],
      ['close', '</p>'],
    ])
  })

  it('takes a lone < and "a < b" as text', () => {
    expect(kinds('2 < 3')).toEqual([['text', '2 < 3']])
    expect(kinds('<p>a<')).toEqual([['open', '<p>'], ['text', 'a<']])
  })

  it('marks a tag whose own > is missing', () => {
    expect(tokenise('<h1>Hi</h1\n<p>x</p>').map((t) => t.runsOn)).toEqual([false, false, true, false, false])
    expect(tokenise('<p>Hi</p').at(-1)?.runsOn).toBe(true)
  })
})

describe('linkPage', () => {
  it('gives an element the reach the browser gives it', () => {
    const link = read('<h1>Workshop{{SLOT_1}}\n<p>One.</p>\n<p>Two.</p>')
    const h1 = named(link, 'h1')
    expect(h1.close).toBeNull()
    expect(h1.endedBy).toBeNull()
    expect(code(link, h1)).toBe('<h1>Workshop\n<p>One.</p>\n<p>Two.</p>')
  })

  it('ends it at its closing tag once that is there', () => {
    const link = read('<h1>Workshop{{SLOT_1}}\n<p>One.</p>', { SLOT_1: '</h1>' })
    expect(code(link, named(link, 'h1'))).toBe('<h1>Workshop</h1>')
  })

  it('follows a paragraph that the next one ends', () => {
    const link = read('<p>One\n<p>Two</p>')
    expect(link.elements.map((e) => code(link, e))).toEqual(['<p>One', '<p>Two</p>'])
    expect(link.elements[0].endedBy).toBe(link.elements[1].open)
  })

  it('keeps every piece of an element the browser carried on', () => {
    const link = read('<p>A <strong>b</p>\n<p>c</p>')
    expect(named(link, 'strong').nodes.length).toBeGreaterThan(1)
  })

  it('follows nested lists', () => {
    const link = read('<ul>\n<li>A\n<ul>\n<li>B</li>\n</ul>\n</li>\n</ul>')
    expect(link.elements.map((e) => e.name)).toEqual(['ul', 'li', 'ul', 'li'])
    expect(link.elements.every((e) => e.close)).toBe(true)
  })

  it('leaves the page as it would be without the markers', () => {
    const template = '<ul><li>A<p>b<strong>c</p></strong></ul>'
    const link = read(template)
    expect(link.followed).toBe(true)
    const doc = link.doc.body.cloneNode(true) as HTMLElement
    const plain = new DOMParser().parseFromString(`<!doctype html>${template}`, 'text/html')
    expect(doc.textContent).toBe(plain.body.textContent)
    expect(doc.querySelectorAll('*').length).toBe(plain.body.querySelectorAll('*').length)
  })

  it('links nothing for code whose markers would change the page', () => {
    // A learner's own data-pz: the first attribute of a name wins, so the page would differ.
    const link = read('<p data-pz="9">Hi</p>')
    expect(link.followed).toBe(false)
    expect(link.elements).toEqual([])
    expect(link.doc.body.textContent).toBe('Hi')
  })
})

describe('elementFor', () => {
  const PAGE = '<h1>Shop</h1>\n<p>{{BLANK_1}}Open{{BLANK_2}} now</p>'

  it('starts at the first empty gap', () => {
    const link = read('<h1>Shop</h1>\n<p>Open{{BLANK_1}}')
    expect(elementFor(link, null)?.name).toBe('p')
  })

  it('goes to the element whose tag was put in the gap', () => {
    const link = read(PAGE, { BLANK_1: '<strong>', BLANK_2: '</strong>' })
    expect(elementFor(link, 'BLANK_1')?.name).toBe('strong')
    expect(elementFor(link, 'BLANK_2')?.name).toBe('strong')
  })

  it('goes to the element round a gap that holds a tag which ends nothing', () => {
    const link = read(PAGE, { BLANK_2: '</em>' })
    expect(elementFor(link, 'BLANK_2')?.name).toBe('p')
  })
})

describe('elementAtCode', () => {
  const template = '<ul>\n  <li>Tea</li>\n  <li>{{BLANK_1}}</li>\n</ul>'
  const link = read(template, { BLANK_1: 'Cake' })
  const at = (n: number) => {
    const from = template.lastIndexOf('\n', n - 1) + 1
    const to = template.indexOf('\n', n)
    return elementAtCode(link, n, { from, to: to === -1 ? template.length : to })
  }

  it('takes a tag for its own element, and text for the one round it', () => {
    expect(at(1)?.name).toBe('ul')
    expect(code(link, at(template.indexOf('Tea')))).toBe('<li>Tea</li>')
  })

  it('takes a line after a filled gap for the right element', () => {
    expect(code(link, at(template.indexOf('</li>\n</ul>') + 2))).toBe('<li>Cake</li>')
    expect(at(template.length - 2)?.name).toBe('ul')
  })

  it('takes the space before a tag for that line', () => {
    expect(code(link, at(template.indexOf('  <li>Tea')))).toBe('<li>Tea</li>')
  })
})

describe('the sentence', () => {
  it('counts the lines an open heading takes in', () => {
    const say1 = (html: string) => {
      const link = read(html)
      return say(link, link.elements[0])
    }
    expect(say1('<h1>A\n<p>b</p>')).toBe('The heading starts at <h1> and nothing ends it, so it takes in the line below.')
    expect(say1('<h1>A\n<p>b</p>\n<p>c</p>')).toContain('both lines below.')
    expect(say1('<h1>A\n<p>b</p>\n<p>c</p>\n<p>d</p>')).toContain('all 3 lines below.')
  })

  it('says which thing a wrong closing tag would end', () => {
    const link = read('<h1>A</p>\n<p>b</p>')
    expect(say(link, named(link, 'h1'))).toBe(
      '</p> ends a paragraph, not a heading. The heading still takes in the line below.',
    )
  })

  it('says when a closing tag comes too late', () => {
    const link = read('<p>Mind <strong>the step</p></strong>')
    expect(say(link, named(link, 'strong'))).toBe(
      'The important part stops at </p>, where the paragraph ends. </strong> comes too late.',
    )
    // And a gap holding that tag selects the element it was meant for.
    const gap = read('<p>Mind <strong>the step</p>{{BLANK_1}}', { BLANK_1: '</strong>' })
    expect(elementFor(gap, 'BLANK_1')?.name).toBe('strong')
  })

  it('says where a smaller list is', () => {
    const inItem = read('<ul><li>A<ol><li>b</li></ol></li></ul>')
    expect(say(inItem, named(inItem, 'ol'))).toBe('This smaller list is inside an item. It has 1 item.')
    const loose = read('<ul><li>A</li><ol><li>b</li></ol></ul>')
    expect(say(loose, named(loose, 'ol'))).toContain('directly inside the bigger list, not inside an item.')
  })

  it('explains a half-typed tag before anything else', () => {
    expect(plainText(runOnSentence(read('<h1>A</h1\n<p>b</p>'))!)).toBe(
      '</h1 has no > yet, so the browser reads the next tag as part of it.',
    )
    expect(runOnSentence(read('<h1>A</h1>'))).toBeNull()
  })

  it('says nothing about a picture, or a tag cut short', () => {
    const link = read('<img src="a.png" alt="A">')
    expect(sentenceFor(link, link.elements[0])).toBeNull()
  })

  it('says why bare lines run together, only when there are lines to run together', () => {
    expect(plainText(untaggedSentence(read('One\nTwo'))!)).toContain('No tags')
    expect(untaggedSentence(read('One'))).toBeNull()
    expect(untaggedSentence(read('<p>One</p>\nTwo'))).toBeNull()
  })

  it('names a tag it has no word for by the tag', () => {
    expect(labelFor('p')).toBe('Paragraph')
    expect(labelFor('blockquote')).toBe('<blockquote>')
    expect(labelFor('constructor')).toBe('<constructor>')
  })
})
