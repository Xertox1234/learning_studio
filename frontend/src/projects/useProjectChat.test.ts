import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import * as api from './api'
import type { ChatMessage, ChatState } from './types'
import { NOT_SAVED, POLL_MS, SLOW_MS, normalise, useProjectChat } from './useProjectChat'

vi.mock('./api')
const m = vi.mocked(api)

const msg = (id: number, status: ChatMessage['status'] = 'answered', question = `q${id}`): ChatMessage => ({
  id,
  question,
  say: status === 'answered' ? `a${id}` : '',
  files: [],
  status,
  created_at: 't',
})
const chat = (messages: ChatMessage[], remaining = 10): ChatState => ({ messages, remaining, limit: 20 })
const ok = <T>(data: T) => ({ ok: true as const, data })
const fail = (error: string, status = 400, remaining?: number) =>
  remaining === undefined ? { ok: false as const, status, error } : { ok: false as const, status, error, remaining }
const reply = (id: number, remaining = 9) => ok({ id, say: `a${id}`, files: [{ name: 'a.js', content: 'x' }], remaining })

// A promise the test resolves by hand.
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

const flush = () => act(async () => {})
const advance = (ms: number) => act(async () => vi.advanceTimersByTime(ms))

async function load(state: ChatState = chat([msg(1)]), settle = vi.fn(async () => true)) {
  m.getChat.mockResolvedValueOnce(ok(state))
  const hook = renderHook(({ id }) => useProjectChat(id, settle), { initialProps: { id: 9 } })
  await flush()
  return { hook, settle }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.resetAllMocks()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useProjectChat loading', () => {
  it('loads the messages and the count left', async () => {
    const { hook } = await load(chat([msg(1), msg(2)], 7))
    expect(m.getChat).toHaveBeenCalledWith(9)
    const r = hook.result.current
    expect(r.status).toBe('ready')
    expect(r.messages.map((x) => x.id)).toEqual([1, 2])
    expect(r.remaining).toBe(7)
    expect(r.waiting).toBe(false)
    expect(r.error).toBeNull()
    expect(Object.keys(r).sort()).toEqual(['error', 'messages', 'remaining', 'send', 'slow', 'status', 'waiting'])
  })

  it('remaining is null until the load succeeds, and a failed load is an error', async () => {
    m.getChat.mockResolvedValueOnce(fail('boom', 500))
    const hook = renderHook(() => useProjectChat(9, async () => true))
    expect(hook.result.current.status).toBe('loading')
    expect(hook.result.current.remaining).toBeNull()
    await flush()
    expect(hook.result.current.status).toBe('error')
    expect(hook.result.current.remaining).toBeNull()
  })

  it('a pending newest message after load polls until it is answered', async () => {
    const { hook } = await load(chat([msg(1), msg(2, 'pending')], 5))
    expect(hook.result.current.waiting).toBe(true)
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'pending')], 5)))
    await advance(POLL_MS)
    expect(m.getChat).toHaveBeenCalledTimes(2)
    expect(hook.result.current.waiting).toBe(true)
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2)], 5)))
    await advance(POLL_MS)
    expect(m.getChat).toHaveBeenCalledTimes(3)
    expect(hook.result.current.waiting).toBe(false)
    expect(hook.result.current.messages[1].status).toBe('answered')
    await advance(POLL_MS * 3)
    expect(m.getChat).toHaveBeenCalledTimes(3)
  })

  it('a poll that finds the row failed ends the wait without an error', async () => {
    const { hook } = await load(chat([msg(2, 'pending')]))
    m.getChat.mockResolvedValueOnce(ok(chat([msg(2, 'failed')])))
    await advance(POLL_MS)
    expect(hook.result.current.waiting).toBe(false)
    expect(hook.result.current.error).toBeNull()
    expect(hook.result.current.messages[0].status).toBe('failed')
  })

  it('a failed poll keeps waiting and tries again', async () => {
    const { hook } = await load(chat([msg(2, 'pending')]))
    m.getChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    await advance(POLL_MS)
    expect(hook.result.current.waiting).toBe(true)
    expect(hook.result.current.status).toBe('ready')
    m.getChat.mockResolvedValueOnce(ok(chat([msg(2)], 4)))
    await advance(POLL_MS)
    expect(m.getChat).toHaveBeenCalledTimes(3)
    expect(hook.result.current.waiting).toBe(false)
    expect(hook.result.current.remaining).toBe(4)
  })

  it('slow turns true SLOW_MS into a wait and false when it ends', async () => {
    const { hook } = await load(chat([msg(2, 'pending')]))
    m.getChat.mockResolvedValue(ok(chat([msg(2, 'pending')])))
    await advance(SLOW_MS - 1)
    expect(hook.result.current.slow).toBe(false)
    await advance(1)
    expect(hook.result.current.slow).toBe(true)
    m.getChat.mockResolvedValue(ok(chat([msg(2)])))
    await advance(POLL_MS)
    expect(hook.result.current.waiting).toBe(false)
    expect(hook.result.current.slow).toBe(false)
  })

  it('unmount stops polling', async () => {
    const { hook } = await load(chat([msg(2, 'pending')]))
    m.getChat.mockResolvedValue(ok(chat([msg(2, 'pending')])))
    hook.unmount()
    await advance(POLL_MS * 4)
    expect(m.getChat).toHaveBeenCalledTimes(1)
  })
})

describe('useProjectChat send', () => {
  it('trims, waits for saves, appends the answer and updates remaining', async () => {
    const { hook, settle } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(reply(5, 9))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('  hello  ')
    })
    expect(result).toBe(true)
    expect(settle).toHaveBeenCalledTimes(1)
    expect(m.sendChat).toHaveBeenCalledWith(9, 'hello')
    const last = hook.result.current.messages.at(-1)
    expect(hook.result.current.messages).toHaveLength(2)
    expect(last).toMatchObject({ id: 5, question: 'hello', say: 'a5', status: 'answered' })
    expect(last?.files).toEqual([{ name: 'a.js', content: 'x' }])
    expect(typeof last?.created_at).toBe('string')
    expect(hook.result.current.remaining).toBe(9)
    expect(hook.result.current.waiting).toBe(false)
  })

  it('an empty question sends nothing', async () => {
    const { hook, settle } = await load()
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('   ')
    })
    expect(result).toBe(false)
    expect(settle).not.toHaveBeenCalled()
    expect(m.sendChat).not.toHaveBeenCalled()
  })

  it('shows the question as pending while the request is in flight', async () => {
    const { hook } = await load()
    const d = deferred<Awaited<ReturnType<typeof api.sendChat>>>()
    m.sendChat.mockReturnValueOnce(d.promise)
    let sent: Promise<boolean> | undefined
    act(() => {
      sent = hook.result.current.send('hi')
    })
    await flush()
    expect(hook.result.current.waiting).toBe(true)
    expect(hook.result.current.messages.at(-1)).toMatchObject({ id: -1, question: 'hi', status: 'pending' })
    await advance(SLOW_MS)
    expect(hook.result.current.slow).toBe(true)
    await act(async () => {
      d.resolve(reply(6))
      await sent
    })
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1, 6])
    expect(hook.result.current.slow).toBe(false)
    expect(hook.result.current.waiting).toBe(false)
  })

  it('unsaved changes stop the send', async () => {
    const { hook } = await load(chat([msg(1)]), vi.fn(async () => false))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('hi')
    })
    expect(result).toBe(false)
    expect(m.sendChat).not.toHaveBeenCalled()
    expect(hook.result.current.error).toBe(NOT_SAVED)
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1])
    expect(hook.result.current.waiting).toBe(false)
  })

  it.each([
    [403, 'No AI help.'],
    [503, 'The tutor is not set up.'],
    [400, 'Message too long.'],
    [429, 'Slow down.'],
  ])('a %i refusal keeps the messages and shows its sentence', async (status, sentence) => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail(sentence, status))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('hi')
    })
    expect(result).toBe(false)
    expect(hook.result.current.error).toBe(sentence)
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1])
    expect(hook.result.current.remaining).toBe(10)
    expect(hook.result.current.waiting).toBe(false)
    expect(m.getChat).toHaveBeenCalledTimes(1)
  })

  it('the daily limit sets remaining to 0', async () => {
    const { hook } = await load(chat([msg(1)], 1))
    m.sendChat.mockResolvedValueOnce(fail('No questions left today.', 429, 0))
    await act(async () => {
      await hook.result.current.send('hi')
    })
    expect(hook.result.current.remaining).toBe(0)
    expect(hook.result.current.error).toBe('No questions left today.')
  })

  it('a failed answer stays as a failed exchange and updates remaining from the refusal', async () => {
    const { hook } = await load(chat([msg(1)], 5))
    m.sendChat.mockResolvedValueOnce(fail('The AI could not answer that. Try again in a moment.', 503, 4))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('hi')
    })
    expect(result).toBe(false)
    expect(hook.result.current.remaining).toBe(4)
    expect(hook.result.current.messages).toHaveLength(2)
    expect(hook.result.current.messages.at(-1)).toMatchObject({ question: 'hi', status: 'failed' })
    // The failed exchange says so in the panel, as it does after a reload; no second alert.
    expect(hook.result.current.error).toBeNull()
    expect(hook.result.current.waiting).toBe(false)
  })

  it('two failed answers in a row each stay, with different ids', async () => {
    const { hook } = await load(chat([msg(1)], 5))
    m.sendChat.mockResolvedValueOnce(fail('The AI could not answer that. Try again in a moment.', 503, 4))
    m.sendChat.mockResolvedValueOnce(fail('The AI could not answer that. Try again in a moment.', 503, 3))
    await act(async () => {
      await hook.result.current.send('one')
    })
    await act(async () => {
      await hook.result.current.send('two')
    })
    const ids = hook.result.current.messages.map((x) => x.id)
    expect(ids).toHaveLength(3)
    expect(new Set(ids).size).toBe(3)
    expect(hook.result.current.messages.map((x) => x.status)).toEqual(['answered', 'failed', 'failed'])
  })

  it('error clears at the start of the next send', async () => {
    const { hook } = await load()
    m.sendChat.mockResolvedValueOnce(fail('Nope.', 400))
    await act(async () => {
      await hook.result.current.send('hi')
    })
    expect(hook.result.current.error).toBe('Nope.')
    const d = deferred<Awaited<ReturnType<typeof api.sendChat>>>()
    m.sendChat.mockReturnValueOnce(d.promise)
    let sent: Promise<boolean> | undefined
    act(() => {
      sent = hook.result.current.send('again')
    })
    expect(hook.result.current.error).toBeNull()
    await act(async () => {
      d.resolve(reply(7))
      await sent
    })
  })

  it('a send while waiting does not reach settle or the API', async () => {
    const { hook, settle } = await load(chat([msg(2, 'pending')]))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('hi')
    })
    expect(result).toBe(false)
    expect(settle).not.toHaveBeenCalled()
    expect(m.sendChat).not.toHaveBeenCalled()
  })

  it('a second send while the first is in flight is refused', async () => {
    const { hook, settle } = await load()
    const d = deferred<Awaited<ReturnType<typeof api.sendChat>>>()
    m.sendChat.mockReturnValueOnce(d.promise)
    let first: Promise<boolean> | undefined
    let second: boolean | undefined
    await act(async () => {
      first = hook.result.current.send('one')
      second = await hook.result.current.send('two')
    })
    expect(second).toBe(false)
    expect(settle).toHaveBeenCalledTimes(1)
    expect(m.sendChat).toHaveBeenCalledTimes(1)
    await act(async () => {
      d.resolve(reply(3))
      await first
    })
  })

  it('a send before the load finishes is refused', async () => {
    m.getChat.mockReturnValueOnce(new Promise(() => {}))
    const settle = vi.fn(async () => true)
    const hook = renderHook(() => useProjectChat(9, settle))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('hi')
    })
    expect(result).toBe(false)
    expect(settle).not.toHaveBeenCalled()
  })

  it('a network error whose message the server took polls until the answer comes', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(8, 'pending', 'hi')], 9)))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('hi')
    })
    expect(result).toBe(true)
    expect(hook.result.current.error).toBeNull()
    expect(hook.result.current.waiting).toBe(true)
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1, 8])
    expect(hook.result.current.remaining).toBe(9)
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(8, 'answered', 'hi')], 9)))
    await advance(POLL_MS)
    expect(hook.result.current.waiting).toBe(false)
    expect(hook.result.current.messages.at(-1)).toMatchObject({ id: 8, status: 'answered', say: 'a8' })
  })

  it('a proxy that gives up with 504 is recovered like a network error', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Something went wrong. Try again.', 504))
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(8, 'pending', 'hi')], 9)))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('hi')
    })
    expect(result).toBe(true)
    expect(hook.result.current.error).toBeNull()
    expect(hook.result.current.waiting).toBe(true)
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1, 8])
  })

  it('a network error the server never saw fails the send', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1)], 10)))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('hi')
    })
    expect(result).toBe(false)
    expect(hook.result.current.error).toBe('Could not reach the server.')
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1])
    expect(hook.result.current.waiting).toBe(false)
    await advance(POLL_MS * 2)
    expect(m.getChat).toHaveBeenCalledTimes(2)
  })

  it('a failed exchange kept on screen is not taken for a new message after a network error', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('The AI could not answer that. Try again in a moment.', 503, 9))
    await act(async () => {
      await hook.result.current.send('one')
    })
    m.sendChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    // The server has the failed row under its real id, and never saw the second question.
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'failed', 'one')], 9)))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('two')
    })
    expect(result).toBe(false)
    expect(hook.result.current.error).toBe('Could not reach the server.')
    expect(hook.result.current.waiting).toBe(false)
  })

  it('a 500 shows the failed exchange the server kept, as it reads after a reload', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Something went wrong. Try again.', 500))
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'failed', 'one')], 9)))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('one')
    })
    expect(result).toBe(false)
    expect(m.getChat).toHaveBeenCalledTimes(2)
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1, 2])
    expect(hook.result.current.messages.at(-1)).toMatchObject({ id: 2, question: 'one', status: 'failed' })
    expect(hook.result.current.remaining).toBe(9)
    // The failed exchange says so in the panel; no second alert.
    expect(hook.result.current.error).toBeNull()
    expect(hook.result.current.waiting).toBe(false)
  })

  it('a 500 that left no row keeps the messages and shows its sentence', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Something went wrong. Try again.', 500))
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1)], 10)))
    await act(async () => {
      await hook.result.current.send('one')
    })
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1])
    expect(hook.result.current.error).toBe('Something went wrong. Try again.')
    expect(hook.result.current.waiting).toBe(false)
  })

  it('a 500 after the server kept the answer counts as received', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Something went wrong. Try again.', 500))
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'answered', 'one')], 9)))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('one')
    })
    expect(result).toBe(true)
    expect(hook.result.current.messages.at(-1)).toMatchObject({ id: 2, status: 'answered' })
    expect(hook.result.current.error).toBeNull()
    expect(hook.result.current.waiting).toBe(false)
  })

  it('a 500 that left no row does not wait on another pending message, so its sentence stays', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Something went wrong. Try again.', 500))
    // No new row, but the newest message is pending (asked from another tab, say).
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1, 'pending')], 10)))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('one')
    })
    expect(result).toBe(false)
    expect(hook.result.current.error).toBe('Something went wrong. Try again.')
    expect(hook.result.current.waiting).toBe(false)
    await advance(POLL_MS * 2)
    expect(m.getChat).toHaveBeenCalledTimes(2)
    expect(hook.result.current.error).toBe('Something went wrong. Try again.')
  })

  it('a 500 whose re-read fails keeps the old messages and shows its sentence', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Something went wrong. Try again.', 500))
    m.getChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    await act(async () => {
      await hook.result.current.send('one')
    })
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1])
    expect(hook.result.current.error).toBe('Something went wrong. Try again.')
    expect(hook.result.current.waiting).toBe(false)
  })

  it('after a 500, a network error the server never saw fails the send', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Something went wrong. Try again.', 500))
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'failed', 'one')], 9)))
    await act(async () => {
      await hook.result.current.send('one')
    })
    m.sendChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    // The server still has only the failed row; it never saw the second question.
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'failed', 'one')], 9)))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('two')
    })
    expect(result).toBe(false)
    expect(hook.result.current.error).toBe('Could not reach the server.')
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1, 2])
    expect(hook.result.current.waiting).toBe(false)
    await advance(POLL_MS * 2)
    expect(m.getChat).toHaveBeenCalledTimes(3)
  })

  it('after a 500 whose re-read fails, the same question again is not taken as received', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Something went wrong. Try again.', 500))
    m.getChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    await act(async () => {
      await hook.result.current.send('one')
    })
    // The learner asks again. The chat is read first and shows the row the 500 left.
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'failed', 'one')], 9)))
    m.sendChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'failed', 'one')], 9)))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('one')
    })
    expect(m.sendChat).toHaveBeenCalledTimes(2)
    expect(result).toBe(false)
    expect(hook.result.current.error).toBe('Could not reach the server.')
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1, 2])
    expect(hook.result.current.remaining).toBe(9)
  })

  it('while the chat cannot be read after a 500, the next send is not sent', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Something went wrong. Try again.', 500))
    m.getChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    await act(async () => {
      await hook.result.current.send('one')
    })
    m.getChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('two')
    })
    expect(result).toBe(false)
    expect(m.sendChat).toHaveBeenCalledTimes(1)
    expect(hook.result.current.error).toBe('Could not reach the server.')
    expect(hook.result.current.waiting).toBe(false)
  })

  it('after a 500 whose re-read fails, the chat and the count left are read again in the background', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Something went wrong. Try again.', 500))
    m.getChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    await act(async () => {
      await hook.result.current.send('one')
    })
    expect(hook.result.current.remaining).toBe(10)
    m.getChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    await advance(POLL_MS)
    expect(hook.result.current.remaining).toBe(10)
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'failed', 'one')], 9)))
    await advance(POLL_MS)
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1, 2])
    expect(hook.result.current.remaining).toBe(9)
    // Once in line, it stops reading.
    await advance(POLL_MS * 3)
    expect(m.getChat).toHaveBeenCalledTimes(4)
    // The next send needs no read first.
    m.sendChat.mockResolvedValueOnce(reply(3, 8))
    await act(async () => {
      await hook.result.current.send('two')
    })
    expect(m.getChat).toHaveBeenCalledTimes(4)
  })

  it('a network error whose check fails also has the next send read the chat first', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    m.getChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    await act(async () => {
      await hook.result.current.send('hi')
    })
    // The server had taken it after all, and answered.
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'answered', 'hi')], 9)))
    m.sendChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'answered', 'hi')], 9)))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('hi')
    })
    expect(result).toBe(false)
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1, 2])
  })

  it('a row sent from another tab is not taken for this send after a network error', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(5, 'answered', 'from the other tab')], 9)))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('hi')
    })
    expect(result).toBe(false)
    expect(hook.result.current.error).toBe('Could not reach the server.')
    expect(hook.result.current.waiting).toBe(false)
    // The read was good, so it is shown, with the count left.
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1, 5])
    expect(hook.result.current.remaining).toBe(9)
  })

  it('a background read that comes back after a later send changes nothing', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Something went wrong. Try again.', 500))
    m.getChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    await act(async () => {
      await hook.result.current.send('one')
    })
    const late = deferred<Awaited<ReturnType<typeof api.getChat>>>()
    m.getChat.mockReturnValueOnce(late.promise)
    await advance(POLL_MS) // the background read starts and hangs
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'failed', 'one')], 9)))
    m.sendChat.mockResolvedValueOnce(fail('Something went wrong. Try again.', 500))
    m.getChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    await act(async () => {
      await hook.result.current.send('two')
    })
    await act(async () => late.resolve(ok(chat([msg(1)], 10))))
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1, 2])
    expect(hook.result.current.remaining).toBe(9)
    // Still stale: the next send reads first.
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'failed', 'one'), msg(3, 'failed', 'two')], 8)))
    m.sendChat.mockResolvedValueOnce(reply(4, 7))
    await act(async () => {
      await hook.result.current.send('three')
    })
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1, 2, 3, 4])
  })

  it('a background read during a send that stops early tries again later', async () => {
    const settle = vi.fn(async () => true)
    const { hook } = await load(chat([msg(1)], 10), settle)
    m.sendChat.mockResolvedValueOnce(fail('Something went wrong. Try again.', 500))
    m.getChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    await act(async () => {
      await hook.result.current.send('one')
    })
    const saving = deferred<boolean>()
    settle.mockReturnValueOnce(saving.promise)
    let sending: Promise<boolean> | undefined
    act(() => {
      sending = hook.result.current.send('two')
    })
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'failed', 'one')], 9)))
    await advance(POLL_MS) // read during the send: not applied
    expect(hook.result.current.remaining).toBe(10)
    await act(async () => {
      saving.resolve(false)
      await sending
    })
    expect(hook.result.current.error).toBe(NOT_SAVED)
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'failed', 'one')], 9)))
    await advance(POLL_MS)
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1, 2])
    expect(hook.result.current.remaining).toBe(9)
  })

  it('a background read that finds an answer still coming waits for it', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    m.getChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    await act(async () => {
      await hook.result.current.send('hi')
    })
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'pending', 'hi')], 9)))
    await advance(POLL_MS)
    expect(hook.result.current.waiting).toBe(true)
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'answered', 'hi')], 9)))
    await advance(POLL_MS)
    expect(hook.result.current.waiting).toBe(false)
    expect(hook.result.current.messages.at(-1)?.status).toBe('answered')
  })

  it('trims a question as the server does, so it can be matched when read back', async () => {
    expect(normalise('\u001f hi \u0085\n')).toBe('hi')
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(2, 'pending', 'hi')], 9)))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('hi\u001f')
    })
    expect(m.sendChat).toHaveBeenCalledWith(9, 'hi')
    expect(result).toBe(true)
  })

  it('a new project stops the background read of the old one', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Something went wrong. Try again.', 500))
    m.getChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    await act(async () => {
      await hook.result.current.send('one')
    })
    m.getChat.mockResolvedValueOnce(ok(chat([msg(7)], 5)))
    hook.rerender({ id: 10 })
    await flush()
    await advance(POLL_MS * 3)
    expect(m.getChat).toHaveBeenCalledTimes(3)
    expect(m.getChat).toHaveBeenLastCalledWith(10)
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([7])
  })

  it('a network error with the check failing too fails the send', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    m.getChat.mockResolvedValueOnce(fail('Could not reach the server.', 0))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('hi')
    })
    expect(result).toBe(false)
    expect(hook.result.current.error).toBe('Could not reach the server.')
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1])
    expect(hook.result.current.waiting).toBe(false)
  })

  it('a 409 reloads and waits for the earlier answer', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Wait for the answer to your last message.', 409))
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(4, 'pending')], 9)))
    let result: boolean | undefined
    await act(async () => {
      result = await hook.result.current.send('hi')
    })
    expect(result).toBe(false)
    expect(hook.result.current.error).toBe('Wait for the answer to your last message.')
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([1, 4])
    expect(hook.result.current.waiting).toBe(true)
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(4)], 9)))
    await advance(POLL_MS)
    expect(hook.result.current.waiting).toBe(false)
    expect(hook.result.current.messages.at(-1)?.status).toBe('answered')
    // The earlier answer has come, so the sentence asking to wait for it goes.
    expect(hook.result.current.error).toBeNull()
  })

  it('a 409 whose earlier answer has already come clears the sentence at once', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    m.sendChat.mockResolvedValueOnce(fail('Wait for the answer to your last message.', 409))
    m.getChat.mockResolvedValueOnce(ok(chat([msg(1), msg(4)], 9)))
    await act(async () => {
      await hook.result.current.send('hi')
    })
    expect(hook.result.current.waiting).toBe(false)
    expect(hook.result.current.error).toBeNull()
  })
})

describe('useProjectChat project changes', () => {
  it('a reply for the old project does not land in the new one', async () => {
    const { hook } = await load(chat([msg(1)], 10))
    const d = deferred<Awaited<ReturnType<typeof api.sendChat>>>()
    m.sendChat.mockReturnValueOnce(d.promise)
    let sent: Promise<boolean> | undefined
    act(() => {
      sent = hook.result.current.send('hi')
    })
    await flush()
    m.getChat.mockResolvedValueOnce(ok(chat([msg(50)], 3)))
    hook.rerender({ id: 10 })
    await flush()
    expect(m.getChat).toHaveBeenLastCalledWith(10)
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([50])
    expect(hook.result.current.waiting).toBe(false)
    let result: boolean | undefined
    await act(async () => {
      d.resolve(reply(6, 1))
      result = await sent
    })
    expect(result).toBe(false)
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([50])
    expect(hook.result.current.remaining).toBe(3)
    expect(hook.result.current.waiting).toBe(false)
  })

  it('a new project resets the state and stops the old polling', async () => {
    const { hook } = await load(chat([msg(2, 'pending')], 4))
    const d = deferred<Awaited<ReturnType<typeof api.getChat>>>()
    m.getChat.mockReturnValueOnce(d.promise)
    hook.rerender({ id: 10 })
    expect(hook.result.current.status).toBe('loading')
    expect(hook.result.current.messages).toEqual([])
    expect(hook.result.current.remaining).toBeNull()
    expect(hook.result.current.waiting).toBe(false)
    await act(async () => {
      d.resolve(ok(chat([msg(60)], 8)))
    })
    expect(hook.result.current.messages.map((x) => x.id)).toEqual([60])
    await advance(POLL_MS * 3)
    expect(m.getChat).toHaveBeenCalledTimes(2)
  })
})
