import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../utils/api'
import { refreshAccessToken } from '../../forum/services/authService'
import { lessonCards, type LessonBlock } from './lessonCards'
import {
  cardKey,
  clearGuestPosition,
  createAccountSaver,
  moveGuestPositionsToAccount,
  positionAt,
  readGuestPosition,
  readGuestPositions,
  resumeIndex,
  saveGuestPosition,
} from './lessonPosition'

vi.mock('../../utils/api', () => ({ api: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() } }))
vi.mock('../../forum/services/authService', () => ({ refreshAccessToken: vi.fn() }))
const refresh = vi.mocked(refreshAccessToken)
const put = vi.mocked(api.put)
const post = vi.mocked(api.post)
const del = vi.mocked(api.delete)

const quiz = (id: string): LessonBlock => ({
  type: 'quiz',
  id,
  value: { question: 'Q?', options: ['a', 'b'], correct_answer: 0 },
})
const text = (id: string): LessonBlock => ({ type: 'text', id, value: '<p>x</p>' })
const heading = (id: string): LessonBlock => ({ type: 'heading', id, value: 'H' })

// reading(t1) · quiz(q1) · reading(h2, t2) · quiz(q2)
const lesson = lessonCards([text('t1'), quiz('q1'), heading('h2'), text('t2'), quiz('q2')])

beforeEach(() => {
  window.localStorage.clear()
  put.mockReset()
  post.mockReset()
  del.mockReset()
  refresh.mockReset().mockResolvedValue(true)
})
afterEach(() => vi.restoreAllMocks())

describe('cardKey', () => {
  it("is the id of the card's first block", () => {
    expect(lesson.map(cardKey)).toEqual(['t1', 'q1', 'h2', 'q2'])
  })

  it('covers broken cards and blocks with no id', () => {
    const [broken, reading] = lessonCards([
      { type: 'quiz', id: 'bad', value: { options: [], correct_answer: 0 } },
      { type: 'text', value: 'no id' },
    ])
    expect(cardKey(broken)).toBe('bad')
    expect(cardKey(reading)).toBe('')
    expect(cardKey(undefined)).toBe('')
  })
})

describe('resumeIndex', () => {
  it('starts at the first card with nothing saved', () => {
    expect(resumeIndex(lesson, null)).toBe(0)
  })

  it('finds the saved card by its key, even after the cards moved', () => {
    expect(resumeIndex(lesson, { card_index: 2, card_key: 'h2' })).toBe(2)
    const reordered = lessonCards([quiz('q2'), text('t1'), heading('h2'), text('t2')])
    expect(resumeIndex(reordered, { card_index: 3, card_key: 'q2' })).toBe(0)
  })

  it('starts over when the saved card is gone', () => {
    expect(resumeIndex(lesson, { card_index: 3, card_key: 'deleted' })).toBe(0)
  })

  it('clamps a position saved without a key to the cards there are', () => {
    expect(resumeIndex(lesson, { card_index: 2, card_key: '' })).toBe(2)
    expect(resumeIndex(lesson, { card_index: 40, card_key: '' })).toBe(3)
  })

  it('starts at 0 in an empty lesson', () => {
    expect(resumeIndex([], { card_index: 2, card_key: '' })).toBe(0)
  })
})

describe('guest positions', () => {
  it('saves, reads and clears per lesson', () => {
    expect(saveGuestPosition(7, positionAt(lesson, 1))).toBe(true)
    saveGuestPosition(8, positionAt(lesson, 3))
    expect(readGuestPosition(7)).toEqual({ card_index: 1, card_key: 'q1' })
    clearGuestPosition(7)
    expect(readGuestPosition(7)).toBeNull()
    expect(readGuestPosition(8)).toEqual({ card_index: 3, card_key: 'q2' })
  })

  it('drops entries the server would refuse', () => {
    window.localStorage.setItem(
      'lessonPositions',
      JSON.stringify({
        abc: { card_index: 1, card_key: '' },
        0: { card_index: 1, card_key: '' },
        4: { card_index: 1000, card_key: '' },
        5: { card_index: 1, card_key: 'k'.repeat(65) },
        6: { card_index: 1, card_key: 'ok' },
      }),
    )
    expect(readGuestPositions()).toEqual({ '6': { card_index: 1, card_key: 'ok' } })
  })

  it('ignores garbage in storage', () => {
    window.localStorage.setItem('lessonPositions', '{"1":{"card_index":-2,"card_key":""},"2":"x","3":{"card_index":1,"card_key":"k"}}')
    expect(readGuestPositions()).toEqual({ '3': { card_index: 1, card_key: 'k' } })
    window.localStorage.setItem('lessonPositions', 'not json')
    expect(readGuestPositions()).toEqual({})
  })

  it('reports a browser that will not store', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    expect(saveGuestPosition(7, positionAt(lesson, 1))).toBe(false)
  })
})

describe('moveGuestPositionsToAccount', () => {
  it('sends every guest position and then forgets them', async () => {
    saveGuestPosition(7, { card_index: 2, card_key: 'a' })
    saveGuestPosition(8, { card_index: 1, card_key: '' })
    post.mockResolvedValue({ data: { moved: [7, 8] }, status: 200, statusText: 'OK' })
    await moveGuestPositionsToAccount()
    expect(post).toHaveBeenCalledWith('/learning/lesson-positions/import/', {
      positions: [
        { lesson: 7, card_index: 2, card_key: 'a' },
        { lesson: 8, card_index: 1, card_key: '' },
      ],
    })
    expect(readGuestPositions()).toEqual({})
  })

  it('keeps them when the request fails', async () => {
    saveGuestPosition(7, { card_index: 2, card_key: 'a' })
    post.mockRejectedValue(new Error('offline'))
    await expect(moveGuestPositionsToAccount()).rejects.toThrow()
    expect(readGuestPosition(7)).toEqual({ card_index: 2, card_key: 'a' })
  })

  it('sends nothing when there is nothing', async () => {
    await moveGuestPositionsToAccount()
    expect(post).not.toHaveBeenCalled()
  })
})

describe('createAccountSaver', () => {
  const deferred = () => {
    let resolve!: () => void
    let reject!: () => void
    const promise = new Promise<{ data: null; status: number; statusText: string }>((res, rej) => {
      resolve = () => res({ data: null, status: 200, statusText: 'OK' })
      reject = () => rej(new Error('500'))
    })
    return { promise, resolve, reject }
  }
  const flush = () => new Promise((r) => setTimeout(r, 0))

  it('sends one request at a time, and only the latest of those waiting', async () => {
    const first = deferred()
    const second = deferred()
    put.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const onResult = vi.fn()
    const saver = createAccountSaver('c', 'l', onResult)

    saver.save({ card_index: 1, card_key: 'a' })
    saver.save({ card_index: 2, card_key: 'b' })
    saver.save({ card_index: 3, card_key: 'c' })
    expect(put).toHaveBeenCalledTimes(1)

    first.resolve()
    await flush()
    expect(put).toHaveBeenCalledTimes(2)
    expect(put).toHaveBeenLastCalledWith('/learning/courses/c/lessons/l/position/', { card_index: 3, card_key: 'c' })
    expect(onResult).not.toHaveBeenCalled() // the first result is stale

    second.reject()
    await flush()
    expect(onResult).toHaveBeenLastCalledWith(false)
  })

  it('renews an expired session once and sends the save again', async () => {
    put.mockRejectedValueOnce(new Error('HTTP error! status: 401')).mockResolvedValueOnce({ data: null, status: 200, statusText: 'OK' })
    const onResult = vi.fn()
    createAccountSaver('c', 'l', onResult).save({ card_index: 2, card_key: 'b' })
    await flush()
    await flush()
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(put).toHaveBeenCalledTimes(2)
    expect(onResult).toHaveBeenLastCalledWith(true)
  })

  it('reports failure when the session cannot be renewed', async () => {
    put.mockRejectedValue(new Error('HTTP error! status: 401'))
    refresh.mockResolvedValue(false)
    const onResult = vi.fn()
    createAccountSaver('c', 'l', onResult).save({ card_index: 2, card_key: 'b' })
    await flush()
    await flush()
    expect(put).toHaveBeenCalledTimes(1)
    expect(onResult).toHaveBeenLastCalledWith(false)
  })

  it('clears after a save still in flight, so the save cannot bring the card back', async () => {
    const first = deferred()
    put.mockReturnValueOnce(first.promise)
    del.mockResolvedValue({ data: null, status: 204, statusText: 'No Content' })
    const onResult = vi.fn()
    const saver = createAccountSaver('c', 'l', onResult)

    saver.save({ card_index: 3, card_key: 'c' })
    saver.clear()
    expect(del).not.toHaveBeenCalled()
    first.resolve()
    await flush()
    expect(del).toHaveBeenCalledWith('/learning/courses/c/lessons/l/position/')
    await flush()
    expect(onResult).toHaveBeenLastCalledWith(true)
  })
})
