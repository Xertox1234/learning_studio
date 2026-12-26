import { describe, expect, it } from 'vitest'
import type { LanguageSupport } from '@codemirror/language'
import { css } from '@codemirror/lang-css'
import { html } from '@codemirror/lang-html'
import { python } from '@codemirror/lang-python'
import { coloursOf, unitsOf } from './answerColours'

const STRING = 'var(--t-syntax-string)'

/** The fixed code in one colour, joined up. */
function inColour(colour: string, template: string, answers: Record<string, string>, lang: LanguageSupport): string {
  const units = unitsOf(template)
  const colours = coloursOf(template, units, (id) => answers[id] ?? '', lang.language.parser)
  return units.filter((_, i) => colours[i] === colour).map((u) => template.slice(u.from, u.to)).join('')
}

const lamp =
  '<p>Buy a bulb at the\n<a href="https://lampshop.example{{SLOT_1}}>lamp shop</a>.</p>\n<p>Bring it on Tuesday.</p>'

describe('units of the fixed code', () => {
  const words = (template: string) => unitsOf(template).map((u) => template.slice(u.from, u.to))

  it('cuts at every word, number and sign, and leaves the gaps out', () => {
    expect(words('<p>3px {{BLANK_1}}&amp;')).toEqual(['<', 'p', '>', '3', 'px', '&', 'amp', ';'])
  })

  it('never cuts an accent or a joined emoji in two', () => {
    const whole = ['cafe\u0301', '\u2764\ufe0f', '\u{1f469}\u200d\u{1f373}', '1\ufe0f\u20e3']
    expect(words(whole.join(' '))).toEqual(whole)
  })
})

describe('colours of the filled code', () => {
  it('keeps the code after a missing quote mark in the colour of the address, as a browser reads it', () => {
    expect(inColour(STRING, lamp, {}, html())).toContain('BringitonTuesday')
  })

  it('ends the address at a quote mark put in a gap', () => {
    expect(inColour(STRING, lamp, { SLOT_1: '"' }, html())).toBe('"https://lampshop.example')
  })

  it('goes on past a mark of the other kind', () => {
    expect(inColour(STRING, lamp, { SLOT_1: "'" }, html())).toContain('BringitonTuesday')
  })

  it('starts the address at a quote mark put in a gap', () => {
    const template = '<a href={{SLOT_1}}bus.html{{SLOT_2}}>Bus</a>'
    expect(inColour(STRING, template, { SLOT_1: '"', SLOT_2: '"' }, html())).toBe('bus.html')
    expect(inColour(STRING, template, { SLOT_1: '"' }, html())).toBe('bus.html>Bus</a>')
  })

  it('follows a gap that is used twice', () => {
    const template = '<{{BLANK_1}} href="a.html">A</{{BLANK_1}}> <b title="c">d</b>'
    expect(inColour(STRING, template, { BLANK_1: 'a' }, html())).toBe('"a.html""c"')
  })

  it('works for the other languages', () => {
    const template = 'name = "Ada{{BLANK_1}} + last'
    expect(inColour(STRING, template, {}, python())).toBe('"Ada+last')
    expect(inColour(STRING, template, { BLANK_1: '"' }, python())).toBe('"Ada')
    expect(inColour('var(--t-syntax-number)', 'p { margin: 3px {{BLANK_1}}; }', { BLANK_1: '4px' }, css())).toBe('3')
  })
})
