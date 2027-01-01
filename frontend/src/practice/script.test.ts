import { describe, expect, it } from 'vitest'
import cafe from '../../../content/practice/moon-cafe/session.json'
import { codeAfter, linesOf, type Part, type Session } from './script'

const session = cafe as unknown as Session

describe('the code a session has reached', () => {
  it('types into a line, adds a line and replaces the whole', () => {
    expect(codeAfter([''], [{ does: [{ type: 0, text: 'a' }, { type: 1, text: 'b' }] }])).toEqual(['a', 'b'])
    expect(codeAfter(['a'], [{ does: [{ sway: true }, { code: ['x', 'y'] }] }, {}])).toEqual(['x', 'y'])
  })

  it('leaves the code it was given as it was', () => {
    const start = ['a']
    codeAfter(start, [{ does: [{ type: 0, text: 'b' }] }])
    expect(start).toEqual(['a'])
  })

  it('brings Moon Café to its first question', () => {
    const part = session.parts[0]
    expect(codeAfter(part.start, part.before)).toEqual(['<h1>Moon Café</h1>', 'Soup', 'Bread'])
  })
})

describe('the lines of a part', () => {
  it('are all of them', () => {
    expect(session.parts.map((part) => linesOf(part).length)).toEqual([10, 7, 8])
  })

  it('are those of a match part too', () => {
    const line = (say: string) => ({ say })
    const part = { kind: 'match', before: [], ask: line('a'), misplaced: { 0: line('b') }, right: line('c'), after: [{ line: line('d') }] }
    expect(linesOf(part as unknown as Part).map((l) => l.say)).toEqual(['a', 'b', 'c', 'd'])
  })
})
