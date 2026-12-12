import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../utils/api'
import { refreshAccessToken } from '../forum/services/authService'
import { createProject, deleteFile, getChat, getProject, sendChat, updateFile } from './api'

vi.mock('../utils/api', () => ({ apiRequest: vi.fn() }))
vi.mock('../forum/services/authService', () => ({ refreshAccessToken: vi.fn() }))
const request = vi.mocked(apiRequest)
const renew = vi.mocked(refreshAccessToken)

const reply = (status: number, body?: string) => new Response(body ?? null, { status })

beforeEach(() => {
  request.mockClear()
  renew.mockReset().mockResolvedValue(true)
})
afterEach(() => request.mockReset())

const SIGNED_OUT = 'You are signed out. Sign in again in another tab, then press Try again.'

describe('project api', () => {
  it('turns a refusal into its error sentence', async () => {
    request.mockResolvedValue(reply(400, '{"error": "x"}'))
    expect(await createProject('a')).toEqual({ ok: false, status: 400, error: 'x' })
  })

  it('uses detail when there is no error, and a plain sentence for a non-JSON body', async () => {
    request.mockResolvedValueOnce(reply(404, '{"detail": "Not found."}'))
    expect(await getProject(1)).toEqual({ ok: false, status: 404, error: 'Not found.' })
    request.mockResolvedValueOnce(reply(500, '<html>oops</html>'))
    expect(await getProject(1)).toEqual({ ok: false, status: 500, error: 'Something went wrong. Try again.' })
    request.mockResolvedValueOnce(reply(429, '{"detail": {"a": 1}}'))
    expect(await getProject(1)).toEqual({ ok: false, status: 429, error: 'Something went wrong. Try again.' })
  })

  it('turns a thrown fetch into a could-not-reach sentence', async () => {
    request.mockImplementation(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(await getProject(1)).toEqual({ ok: false, status: 0, error: 'Could not reach the server.' })
  })

  it('returns the parsed body on success and nothing for a 204', async () => {
    request.mockResolvedValueOnce(reply(200, '{"id": 3}'))
    expect(await getProject(3)).toEqual({ ok: true, data: { id: 3 } })
    request.mockResolvedValueOnce(reply(204))
    expect(await deleteFile(3, 4)).toEqual({ ok: true, data: undefined })
    expect(request).toHaveBeenLastCalledWith('/api/v1/projects/3/files/4/', { method: 'DELETE' })
  })

  it('sends keepalive only when asked', async () => {
    request.mockResolvedValue(reply(200, '{}'))
    await updateFile(1, 2, { content: 'a' }, { keepalive: true })
    expect(request).toHaveBeenLastCalledWith('/api/v1/projects/1/files/2/', {
      method: 'PATCH',
      body: '{"content":"a"}',
      keepalive: true,
    })
    await updateFile(1, 2, { content: 'a' })
    expect(request.mock.calls[1][1]).not.toHaveProperty('keepalive')
  })

  it('renews the session once on a 401 and repeats the request', async () => {
    request.mockResolvedValueOnce(reply(401, '{"detail": "expired"}')).mockResolvedValueOnce(reply(200, '{"id": 3}'))
    expect(await getProject(3)).toEqual({ ok: true, data: { id: 3 } })
    expect(renew).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledTimes(2)
    expect(request.mock.calls[1]).toEqual(request.mock.calls[0])
  })

  it('says the learner is signed out when renewal is refused or the retry is 401 again', async () => {
    renew.mockResolvedValueOnce(false)
    request.mockResolvedValueOnce(reply(401, '{"detail": "expired"}'))
    expect(await getProject(3)).toEqual({ ok: false, status: 401, error: SIGNED_OUT })
    expect(request).toHaveBeenCalledTimes(1)
    request.mockResolvedValue(reply(401, '{"detail": "expired"}'))
    expect(await updateFile(1, 2, { content: 'a' }, { keepalive: true })).toEqual({ ok: false, status: 401, error: SIGNED_OUT })
    expect(request).toHaveBeenCalledTimes(3)
    expect(request.mock.calls[2][1]).toHaveProperty('keepalive', true)
  })

  it('two requests refused at once share one renewal', async () => {
    let finish!: (v: boolean) => void
    renew.mockImplementation(() => new Promise((res) => (finish = res)))
    request
      .mockResolvedValueOnce(reply(401))
      .mockResolvedValueOnce(reply(401))
      .mockImplementation(async () => reply(200, '{"id": 1}'))
    const both = Promise.all([getProject(1), getProject(1)])
    await vi.waitFor(() => expect(renew).toHaveBeenCalled())
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2))
    finish(true)
    expect(await both).toEqual([{ ok: true, data: { id: 1 } }, { ok: true, data: { id: 1 } }])
    expect(renew).toHaveBeenCalledTimes(1)
  })
})

describe('project chat api', () => {
  it('getChat reads the state from the chat address', async () => {
    const state = {
      messages: [
        { id: 1, question: 'q', say: 's', files: [{ name: 'a.html', content: '<p>' }], status: 'answered', created_at: 't' },
      ],
      remaining: 4,
      limit: 5,
    }
    request.mockResolvedValueOnce(reply(200, JSON.stringify(state)))
    expect(await getChat(3)).toEqual({ ok: true, data: state })
    expect(request).toHaveBeenLastCalledWith('/api/v1/projects/3/chat/', {})
  })

  it('sendChat posts the message and returns the answer', async () => {
    const answer = { id: 2, say: 'hi', files: [], remaining: 3 }
    request.mockResolvedValueOnce(reply(200, JSON.stringify(answer)))
    expect(await sendChat(3, 'help')).toEqual({ ok: true, data: answer })
    expect(request).toHaveBeenLastCalledWith('/api/v1/projects/3/chat/', { method: 'POST', body: '{"message":"help"}' })
  })

  it('sendChat returns remaining from a 503 or 429 body', async () => {
    const sorry = 'The AI could not answer that. Try again in a moment.'
    request.mockResolvedValueOnce(reply(503, JSON.stringify({ error: sorry, remaining: 2 })))
    expect(await sendChat(3, 'help')).toEqual({ ok: false, status: 503, error: sorry, remaining: 2 })
    request.mockResolvedValueOnce(reply(429, JSON.stringify({ error: 'Limit reached.', remaining: 0 })))
    expect(await sendChat(3, 'help')).toEqual({ ok: false, status: 429, error: 'Limit reached.', remaining: 0 })
  })

  it('leaves remaining out when the error body has no number for it', async () => {
    request.mockResolvedValueOnce(reply(400, JSON.stringify({ error: 'x', remaining: '2' })))
    const result = await sendChat(3, 'help')
    expect(result).toEqual({ ok: false, status: 400, error: 'x' })
    expect(result).not.toHaveProperty('remaining')
  })
})
