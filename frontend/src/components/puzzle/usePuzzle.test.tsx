import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { api } from '../../utils/api'
import { fromFillBlankBlock } from './parse'
import type { ParseResult, PuzzleSpec } from './types'
import { usePuzzle } from './usePuzzle'

vi.mock('../../utils/api', () => ({ api: { post: vi.fn() } }))
const post = vi.mocked(api.post)

function spec(r: ParseResult): PuzzleSpec {
  if (!r.ok) throw new Error(r.error)
  return r.spec
}

const one = spec(fromFillBlankBlock({ template: 'x = {{BLANK_1}}', solutions: { '1': 'abc' } }))
const target = { pageId: 7, puzzleKey: 'block-1' }

beforeEach(() => {
  post.mockReset()
  post.mockResolvedValue({ data: null, status: 201, statusText: 'Created' })
})

describe('usePuzzle hints', () => {
  it('counts down three hints and records each level', () => {
    const { result } = renderHook(() => usePuzzle(one, target))
    expect(result.current.hintsLeft).toBe(3)
    expect(result.current.hintMessage).toBe('')
    for (const left of [2, 1, 0]) {
      act(() => result.current.hint())
      expect(result.current.hintsLeft).toBe(left)
    }
    expect(post.mock.calls.map((c) => c[1])).toEqual([1, 2, 3].map((level) => ({
      page_id: 7,
      puzzle_key: 'block-1',
      level,
    })))
    expect(post.mock.calls[0]?.[0]).toBe('/puzzle-hints/')
    expect(result.current.hintMessage).toBe('Every gap now holds the answer. Press Check.')
    act(() => result.current.hint())
    expect(result.current.hintsLeft).toBe(0)
    expect(post).toHaveBeenCalledTimes(3)
  })

  it('a failed recording is not shown and still uses the hint', async () => {
    post.mockRejectedValue(new Error('offline'))
    const { result } = renderHook(() => usePuzzle(one, target))
    act(() => result.current.hint())
    await Promise.resolve()
    expect(result.current.hintsLeft).toBe(2)
    expect(result.current.hintMessage).toBe('Line 1: a 3-character answer.')
  })

  it('keeps every hint message shown so far, in order', () => {
    const { result } = renderHook(() => usePuzzle(one, target))
    expect(result.current.hintMessages).toEqual([])
    act(() => result.current.hint())
    act(() => result.current.hint())
    expect(result.current.hintMessages).toHaveLength(2)
    expect(result.current.hintMessages[0]).toBe('Line 1: a 3-character answer.')
    expect(result.current.hintMessages[1]).toBe(result.current.hintMessage)
    act(() => result.current.hint())
    act(() => result.current.hint())
    // No hint is left for a fourth message.
    expect(result.current.hintMessages).toHaveLength(3)
  })

  it('records nothing without a target', () => {
    const { result } = renderHook(() => usePuzzle(one))
    act(() => result.current.hint())
    expect(result.current.hintsLeft).toBe(2)
    expect(post).not.toHaveBeenCalled()
  })

  it('does nothing once the puzzle is correct', () => {
    const { result } = renderHook(() => usePuzzle(one, target))
    act(() => result.current.store.setText('BLANK_1', 'abc'))
    act(() => {
      result.current.check()
    })
    expect(result.current.status).toBe('correct')
    act(() => result.current.hint())
    expect(result.current.hintsLeft).toBe(3)
    expect(post).not.toHaveBeenCalled()
  })

  it('starting over does not give hints back', () => {
    const { result } = renderHook(() => usePuzzle(one, target))
    act(() => result.current.hint())
    act(() => result.current.store.reset())
    expect(result.current.hintsLeft).toBe(2)
  })

  it('a different puzzle starts with three hints', () => {
    const other = spec(fromFillBlankBlock({ template: 'y = {{BLANK_1}}', solutions: { '1': 'z' } }))
    const { result, rerender } = renderHook(({ s }) => usePuzzle(s, target), {
      initialProps: { s: one },
    })
    act(() => result.current.hint())
    rerender({ s: other })
    expect(result.current.hintsLeft).toBe(3)
    expect(result.current.hintMessage).toBe('')
    expect(result.current.hintMessages).toEqual([])
  })

  it.each([
    ['another page', { pageId: 8, puzzleKey: 'block-1' }],
    ['another puzzle on the page', { pageId: 7, puzzleKey: 'block-2' }],
  ])('the same content on %s starts empty, with three hints', (_, other) => {
    const { result, rerender } = renderHook(({ t }) => usePuzzle(one, t), {
      initialProps: { t: target },
    })
    act(() => result.current.hint())
    act(() => result.current.store.setText('BLANK_1', 'abc'))
    // A new object for the same place keeps the answers.
    rerender({ t: { ...target } })
    expect(result.current.store.getSnapshot().text.BLANK_1).toBe('abc')
    expect(result.current.hintsLeft).toBe(2)
    rerender({ t: other })
    expect(result.current.store.getSnapshot().text.BLANK_1).toBe('')
    expect(result.current.hintsLeft).toBe(3)
    act(() => result.current.hint())
    expect(post).toHaveBeenLastCalledWith('/puzzle-hints/', {
      page_id: other.pageId,
      puzzle_key: other.puzzleKey,
      level: 1,
    })
  })
})
