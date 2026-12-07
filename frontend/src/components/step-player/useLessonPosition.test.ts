import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { api } from '../../utils/api'
import { lessonCards, type LessonBlock } from './lessonCards'
import { readGuestPosition, saveGuestPosition } from './lessonPosition'
import { useLessonPosition } from './useLessonPosition'

vi.mock('../../utils/api', () => ({ api: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() } }))
vi.mock('../../forum/services/authService', () => ({ refreshAccessToken: vi.fn(() => Promise.resolve(false)) }))
const get = vi.mocked(api.get)
const put = vi.mocked(api.put)
const del = vi.mocked(api.delete)

const quiz = (id: string): LessonBlock => ({
  type: 'quiz',
  id,
  value: { question: 'Q?', options: ['a', 'b'], correct_answer: 0 },
})
const cards = lessonCards([quiz('a'), quiz('b'), quiz('c'), quiz('d')])
const lesson = { id: 5, slug: 'first' }
const ok = { data: null, status: 200, statusText: 'OK' }

function open(isAuthenticated: boolean, authLoading = false) {
  return renderHook(() => useLessonPosition({ lesson, courseSlug: 'py', cards, isAuthenticated, authLoading }))
}

beforeEach(() => {
  window.localStorage.clear()
  get.mockReset()
  put.mockReset().mockResolvedValue(ok)
  del.mockReset().mockResolvedValue(ok)
})

describe('useLessonPosition', () => {
  it('waits while sign-in is unknown', () => {
    expect(open(false, true).result.current.ready).toBe(false)
  })

  it('opens a guest at the card saved in this browser, and saves the next', () => {
    saveGuestPosition(5, { card_index: 2, card_key: 'c' })
    const { result } = open(false)
    expect(result.current).toMatchObject({ ready: true, initialIndex: 2, saved: true })
    act(() => result.current.onIndexChange(3))
    expect(readGuestPosition(5)).toEqual({ card_index: 3, card_key: 'd' })
    expect(put).not.toHaveBeenCalled()
  })

  it('forgets a guest position when the lesson is finished, and never saves the finished screen', () => {
    saveGuestPosition(5, { card_index: 2, card_key: 'c' })
    const { result } = open(false)
    act(() => result.current.onIndexChange(cards.length))
    expect(readGuestPosition(5)).toEqual({ card_index: 2, card_key: 'c' })
    act(() => result.current.onFinished())
    expect(readGuestPosition(5)).toBeNull()
  })

  it('opens a signed-in learner at the further of the account and an unmoved guest position', async () => {
    get.mockResolvedValue({ data: { card_index: 1, card_key: 'b' }, status: 200, statusText: 'OK' })
    saveGuestPosition(5, { card_index: 2, card_key: 'c' })
    const { result } = open(true)
    expect(result.current.ready).toBe(false)
    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(result.current.initialIndex).toBe(2)
    expect(get).toHaveBeenCalledWith('/learning/courses/py/lessons/first/position/')
  })

  it('starts at the first card if the account position cannot be read', async () => {
    get.mockRejectedValue(new Error('offline'))
    const { result } = open(true)
    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(result.current.initialIndex).toBe(0)
  })

  it('saves nothing for a guest on the first card, and only then claims progress is saved', () => {
    const { result } = open(false)
    expect(result.current).toMatchObject({ ready: true, initialIndex: 0, saved: false })
    act(() => result.current.onIndexChange(0))
    expect(readGuestPosition(5)).toBeNull()
    expect(result.current.saved).toBe(false)
    act(() => result.current.onIndexChange(1))
    expect(readGuestPosition(5)).toEqual({ card_index: 1, card_key: 'b' })
    expect(result.current.saved).toBe(true)
  })

  it('saves nothing to the account on the first card', async () => {
    get.mockResolvedValue({ data: { card_index: null, card_key: null }, status: 200, statusText: 'OK' })
    const { result } = open(true)
    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(result.current.saved).toBe(false)
    act(() => result.current.onIndexChange(0))
    expect(put).not.toHaveBeenCalled()
    expect(result.current.saved).toBe(false)
  })

  it('forgets a stored place when the learner is back on the first card', async () => {
    saveGuestPosition(5, { card_index: 2, card_key: 'c' })
    const guest = open(false)
    act(() => guest.result.current.onIndexChange(0))
    expect(readGuestPosition(5)).toBeNull()
    expect(guest.result.current.saved).toBe(false)

    get.mockResolvedValue({ data: { card_index: 2, card_key: 'c' }, status: 200, statusText: 'OK' })
    const account = open(true)
    await waitFor(() => expect(account.result.current.ready).toBe(true))
    act(() => account.result.current.onIndexChange(0))
    await waitFor(() => expect(del).toHaveBeenCalledWith('/learning/courses/py/lessons/first/position/'))
    expect(put).not.toHaveBeenCalled()
  })

  it('still forgets the account place on the first card when it could not be read', async () => {
    get.mockRejectedValue(new Error('offline'))
    const { result } = open(true)
    await waitFor(() => expect(result.current.ready).toBe(true))
    act(() => result.current.onIndexChange(0))
    await waitFor(() => expect(del).toHaveBeenCalledWith('/learning/courses/py/lessons/first/position/'))
  })

  it('saves to the account, and stops claiming it is saved when that fails', async () => {
    get.mockResolvedValue({ data: { card_index: null, card_key: null }, status: 200, statusText: 'OK' })
    const { result } = open(true)
    await waitFor(() => expect(result.current.ready).toBe(true))
    put.mockRejectedValueOnce(new Error('500'))
    act(() => result.current.onIndexChange(1))
    expect(put).toHaveBeenCalledWith('/learning/courses/py/lessons/first/position/', { card_index: 1, card_key: 'b' })
    await waitFor(() => expect(result.current.saved).toBe(false))
    act(() => result.current.onIndexChange(2))
    await waitFor(() => expect(result.current.saved).toBe(true))
    act(() => result.current.onFinished())
    await waitFor(() => expect(del).toHaveBeenCalledTimes(1))
  })
})
