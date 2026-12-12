import { describe, expect, it } from 'vitest'
import { excerpt } from './excerpt'

describe('excerpt', () => {
  it('leaves a short description as it is', () => {
    expect(excerpt('<p>Fill the gaps.</p>')).toBe('Fill the gaps.')
  })

  it('cuts a long description and marks the cut', () => {
    const result = excerpt(`<p>${'a'.repeat(200)}</p>`)
    expect(result).toBe(`${'a'.repeat(150)}…`)
  })

  it('does not mark a description of exactly the limit', () => {
    expect(excerpt('a'.repeat(150))).toBe('a'.repeat(150))
  })

  it('keeps words apart when tags are removed', () => {
    expect(excerpt('<p>One.</p><p>Two.</p>')).toBe('One. Two.')
  })

  it('does not leave a space before the mark', () => {
    expect(excerpt('word '.repeat(40), 10)).toBe('word word…')
  })

  it('returns an empty string when there is no description', () => {
    expect(excerpt(null)).toBe('')
    expect(excerpt(undefined)).toBe('')
  })
})
