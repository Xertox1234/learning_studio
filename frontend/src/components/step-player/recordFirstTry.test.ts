import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../utils/api'
import { recordFirstTry, RETRY_MS } from './recordFirstTry'

vi.mock('../../utils/api', () => ({ api: { post: vi.fn() } }))

const post = vi.mocked(api.post)
const answered = (status: number) => Object.assign(new Error('refused'), { response: { status } })
const save = () => recordFirstTry('html', 'links', { cardKey: 'quiz-1', correct: false, hinted: false })
const waitOut = () => vi.advanceTimersByTimeAsync(RETRY_MS.reduce((a, b) => a + b, 0) * 2)

describe('recordFirstTry', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    post.mockReset()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([['no connection', new TypeError('Failed to fetch')], ['a server fault', answered(503)], ['too many requests', answered(429)]])(
    'sends the same answer again after %s, until it is saved',
    async (_name, error) => {
      post.mockRejectedValueOnce(error).mockResolvedValue({ data: { saved: true }, status: 201, statusText: 'Created' })
      save()
      await waitOut()
      expect(post).toHaveBeenCalledTimes(2)
      expect(post.mock.calls[1]).toEqual(post.mock.calls[0])
    },
  )

  it('gives up in the end', async () => {
    post.mockRejectedValue(new TypeError('Failed to fetch'))
    save()
    await waitOut()
    expect(post).toHaveBeenCalledTimes(RETRY_MS.length + 1)
  })

  it('does not repeat what the server refused', async () => {
    post.mockRejectedValue(answered(404))
    save()
    await waitOut()
    expect(post).toHaveBeenCalledTimes(1)
  })
})
