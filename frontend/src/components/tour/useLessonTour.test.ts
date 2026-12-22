import { act, renderHook } from '@testing-library/react'
import axios from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLessonTour } from './useLessonTour'

const auth: {
  user: { lesson_tour_seen?: unknown } | null
  updateUser?: ReturnType<typeof vi.fn>
} = { user: null }
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('axios', () => ({ default: { patch: vi.fn(() => Promise.resolve({ data: {} })) } }))
const patch = vi.mocked(axios.patch)

const hook = () => renderHook(() => useLessonTour())
/** As AuthContext does: the fields join the signed-in user. */
const liveUpdate = () =>
  vi.fn((fields: { lesson_tour_seen: unknown }) => {
    auth.user = { ...auth.user, ...fields }
  })

describe('useLessonTour', () => {
  beforeEach(() => {
    auth.user = { lesson_tour_seen: [] }
    auth.updateUser = liveUpdate()
    patch.mockClear()
  })

  it.each([
    ['nobody is signed in', null],
    ['the field is missing', {}],
    ['the field is null', { lesson_tour_seen: null }],
    ['the field is a word', { lesson_tour_seen: 'opening' }],
    ['the field is an object', { lesson_tour_seen: { opening: true } }],
  ])('shows no tour, and saves nothing, when %s', (_, user) => {
    auth.user = user
    const { result } = hook()
    expect(result.current.seen).toBeNull()
    act(() => {
      result.current.markSeen(['opening'])
      result.current.restart()
    })
    expect(patch).not.toHaveBeenCalled()
    expect(auth.updateUser).not.toHaveBeenCalled()
  })

  it('ignores parts it does not know', () => {
    auth.user = { lesson_tour_seen: ['later', 'question', 7] }
    expect(hook().result.current.seen).toEqual(['question'])
  })

  it('adds to what was seen, on the account and in the signed-in user', () => {
    auth.user = { lesson_tour_seen: ['opening'] }
    const { result, rerender } = hook()
    act(() => result.current.markSeen(['question']))
    rerender()
    expect(result.current.seen).toEqual(['opening', 'question'])
    expect(patch).toHaveBeenCalledExactlyOnceWith('/auth/lesson-tour/', { seen: ['opening', 'question'] })
  })

  it('keeps both of two calls in a row', () => {
    const { result } = hook()
    act(() => {
      result.current.markSeen(['opening'])
      result.current.markSeen(['question'])
    })
    expect(patch).toHaveBeenLastCalledWith('/auth/lesson-tour/', { seen: ['opening', 'question'] })
    expect(auth.updateUser).toHaveBeenLastCalledWith({ lesson_tour_seen: ['opening', 'question'] })
  })

  it('does not save what the account already has', () => {
    auth.user = { lesson_tour_seen: ['opening'] }
    const { result } = hook()
    act(() => result.current.markSeen(['opening']))
    expect(patch).not.toHaveBeenCalled()
  })

  it('brings the whole tour back with an empty list, and can be seen again after', () => {
    auth.user = { lesson_tour_seen: ['opening', 'question', 'puzzle'] }
    const { result, rerender } = hook()
    act(() => result.current.restart())
    rerender()
    expect(result.current.seen).toEqual([])
    expect(patch).toHaveBeenLastCalledWith('/auth/lesson-tour/', { seen: [] })
    act(() => result.current.markSeen(['opening']))
    expect(patch).toHaveBeenLastCalledWith('/auth/lesson-tour/', { seen: ['opening'] })
  })

  it('lasts the visit when the save fails', async () => {
    patch.mockRejectedValueOnce(new Error('offline'))
    const { result, rerender } = hook()
    await act(async () => result.current.markSeen(['opening']))
    rerender()
    expect(result.current.seen).toEqual(['opening'])
  })
})
