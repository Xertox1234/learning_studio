import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../../utils/api'
import { askTutor } from './askTutor'

vi.mock('../../utils/api', () => ({ apiRequest: vi.fn() }))
const request = vi.mocked(apiRequest)

const answer = (status: number, body: unknown) =>
  ({ ok: status < 400, status, json: () => Promise.resolve(body) }) as Response
const target = { pageId: 7, cardKey: 'q1' }

describe('askTutor', () => {
  // Braces matter: Vitest runs a function returned from beforeEach as cleanup.
  beforeEach(() => {
    request.mockReset()
  })

  it('posts where the learner is and what they asked', async () => {
    request.mockResolvedValue(answer(200, { say: 'Hi', emotion: 'happy', gesture: 'nod', remaining: 3, card_points: 8 }))
    expect(await askTutor(target, 'Help')).toEqual({
      ok: true,
      say: 'Hi',
      expression: 'happy',
      gesture: 'nod',
      remaining: 3,
      cardPoints: 8,
      mode: 'ai',
      last: false,
      closing: false,
    })
    expect(request).toHaveBeenCalledWith('/api/v1/tutor/', {
      method: 'POST',
      body: JSON.stringify({ page_id: 7, card_key: 'q1', message: 'Help' }),
    })
  })

  it('falls back when the face or gesture is not one the robot has', async () => {
    request.mockResolvedValue(answer(200, { say: 'Hi', emotion: 'furious', gesture: '' }))
    expect(await askTutor(target, 'Help')).toEqual({
      ok: true,
      say: 'Hi',
      expression: 'neutral',
      gesture: undefined,
      remaining: null,
      cardPoints: null,
      mode: 'ai',
      last: false,
      closing: false,
    })
  })

  it("passes on the server's own words for a refusal", async () => {
    request.mockResolvedValue(answer(429, { error: "You have used all of today's tutor messages." }))
    expect(await askTutor(target, 'Help')).toEqual({
      ok: false,
      error: "You have used all of today's tutor messages.",
      remaining: null,
    })
  })

  it('says how many messages are left after a failure that used one up', async () => {
    request.mockResolvedValue(answer(503, { error: "The tutor can't answer right now.", remaining: 4 }))
    expect(await askTutor(target, 'Help')).toEqual({ ok: false, error: "The tutor can't answer right now.", remaining: 4 })
  })

  it('words a rate limit, a lost login and a broken reply itself', async () => {
    request.mockResolvedValue(answer(429, null))
    expect(await askTutor(target, 'x')).toMatchObject({ ok: false, error: expect.stringContaining('Wait a minute') })
    request.mockResolvedValue(answer(401, { detail: 'no' }))
    expect(await askTutor(target, 'x')).toMatchObject({ ok: false, error: 'Please log in to ask the tutor.' })
    request.mockResolvedValue(answer(200, { say: '' }))
    expect(await askTutor(target, 'x')).toMatchObject({ ok: false })
  })

  it('survives a request that never reaches the server', async () => {
    request.mockImplementation(() => Promise.reject(new Error('offline')))
    const result = await askTutor(target, 'x')
    expect(result.ok).toBe(false)
  })

  it("a 403 shows the server's words", async () => {
    request.mockResolvedValue(answer(403, { error: 'AI help comes with a subscription.' }))
    expect(await askTutor(target, 'Help')).toEqual({
      ok: false,
      error: 'AI help comes with a subscription.',
      remaining: null,
    })
  })

  it('says when the answer is a scripted hint, and takes anything else as AI', async () => {
    request.mockResolvedValue(answer(200, { say: 'A hint', mode: 'scripted' }))
    expect(await askTutor(target, 'Next hint')).toMatchObject({ ok: true, mode: 'scripted' })
    request.mockResolvedValue(answer(200, { say: 'Hi', mode: 'ai' }))
    expect(await askTutor(target, 'Help')).toMatchObject({ ok: true, mode: 'ai' })
    request.mockResolvedValue(answer(200, { say: 'Hi' }))
    expect(await askTutor(target, 'Help')).toMatchObject({ ok: true, mode: 'ai' })
  })

  it('says when a scripted reply ends the card: the last hint, or the closing line', async () => {
    request.mockResolvedValue(answer(200, { say: 'One', mode: 'scripted', hint: true, hints_left: 1 }))
    expect(await askTutor(target, 'Next hint')).toMatchObject({ ok: true, last: false })
    request.mockResolvedValue(answer(200, { say: 'Two', mode: 'scripted', hint: true, hints_left: 0 }))
    expect(await askTutor(target, 'Next hint')).toMatchObject({ ok: true, last: true })
    request.mockResolvedValue(answer(200, { say: 'The end', mode: 'scripted', hint: false, hints_left: 0 }))
    expect(await askTutor(target, 'Next hint')).toMatchObject({ ok: true, last: true, closing: true })
    // Only hint: false marks the reply as the closing line itself.
    request.mockResolvedValue(answer(200, { say: 'Two', mode: 'scripted', hint: true, hints_left: 0 }))
    expect(await askTutor(target, 'Next hint')).toMatchObject({ closing: false })
    // An AI answer, or a server that does not say, ends nothing.
    request.mockResolvedValue(answer(200, { say: 'Hi', mode: 'ai' }))
    expect(await askTutor(target, 'Help')).toMatchObject({ ok: true, last: false })
  })
})
