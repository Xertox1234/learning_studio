import { describe, expect, it } from 'vitest'
import { stretchesOf } from './linkMarks'

describe('stretchesOf', () => {
  const cut = (t: string) => stretchesOf(t).map((s) => t.slice(s.from, s.to))

  it('cuts fixed code at tags, gaps and lines, and leaves indentation out', () => {
    expect(cut('<ul>\n  <li>Tea, hot</li>\n  <li>{{BLANK_1}}</li>\n</ul>')).toEqual([
      '<ul>',
      '<li>',
      'Tea, hot',
      '</li>',
      '<li>',
      '</li>',
      '</ul>',
    ])
  })

  it('cuts a tag with a gap in it round the gap, and tells equal pieces apart', () => {
    const t = '<{{BLANK_1}}>Hi</{{BLANK_1}}>'
    expect(cut(t)).toEqual(['<', '>', 'Hi', '</', '>'])
    expect(stretchesOf(t).map((s) => s.from)).toEqual([0, 12, 13, 15, 28])
  })

  it('does not take a letter of the placeholder for the code after it', () => {
    const t = '<h{{BLANK_1}}1>A'
    expect(stretchesOf(t)).toEqual([
      { from: 0, to: 2 },
      { from: 13, to: 15 },
      { from: 15, to: 16 },
    ])
  })
})
