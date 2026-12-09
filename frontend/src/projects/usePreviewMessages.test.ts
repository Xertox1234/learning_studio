import { renderHook, cleanup } from '@testing-library/react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { CONSOLE_MAX_CHARS, usePreviewMessages } from './usePreviewMessages'

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

function setup() {
  const iframe = document.createElement('iframe')
  document.body.appendChild(iframe)
  const handlers = { onReady: vi.fn(), onConsole: vi.fn(), onNavigate: vi.fn() }
  const ref = { current: iframe }
  const view = renderHook((h: typeof handlers) => usePreviewMessages(ref, h), { initialProps: handlers })
  const send = (data: unknown, source: MessageEventSource | null = iframe.contentWindow) =>
    window.dispatchEvent(new MessageEvent('message', { data, source }))
  return { iframe, handlers, send, view, ref }
}

describe('usePreviewMessages', () => {
  it('passes valid messages from the frame to the handlers', () => {
    const { handlers, send } = setup()
    send({ type: 'ready' })
    send({ type: 'console', level: 'warn', text: 'hi', file: 'script.js', line: 3 })
    send({ type: 'navigate', file: 'about.html' })
    expect(handlers.onReady).toHaveBeenCalledTimes(1)
    expect(handlers.onConsole).toHaveBeenCalledWith({ level: 'warn', text: 'hi', file: 'script.js', line: 3 })
    expect(handlers.onNavigate).toHaveBeenCalledWith('about.html')
  })

  it('ignores a message whose source is not the frame', () => {
    const { handlers, send } = setup()
    const other = document.createElement('iframe')
    document.body.appendChild(other)
    send({ type: 'ready' }, other.contentWindow)
    send({ type: 'console', level: 'log', text: 'x' }, window)
    send({ type: 'navigate', file: 'about.html' }, null)
    expect(handlers.onReady).not.toHaveBeenCalled()
    expect(handlers.onConsole).not.toHaveBeenCalled()
    expect(handlers.onNavigate).not.toHaveBeenCalled()
  })

  it('ignores everything when the frame is not mounted', () => {
    const handlers = { onReady: vi.fn(), onConsole: vi.fn(), onNavigate: vi.fn() }
    renderHook(() => usePreviewMessages({ current: null }, handlers))
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'ready' }, source: window }))
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'ready' }, source: null }))
    expect(handlers.onReady).not.toHaveBeenCalled()
  })

  it.each([
    ['unknown type', { type: 'explode' }],
    ['no type', { level: 'log', text: 'x' }],
    ['a string', 'ready'],
    ['null', null],
    ['unknown level', { type: 'console', level: 'debug', text: 'x' }],
    ['non-string text', { type: 'console', level: 'log', text: 5 }],
    ['missing text', { type: 'console', level: 'log' }],
    ['non-string navigate file', { type: 'navigate', file: 7 }],
    ['over-long navigate file', { type: 'navigate', file: 'a'.repeat(500) }],
  ])('ignores a malformed message: %s', (_name, data) => {
    const { handlers, send } = setup()
    send(data)
    expect(handlers.onReady).not.toHaveBeenCalled()
    expect(handlers.onConsole).not.toHaveBeenCalled()
    expect(handlers.onNavigate).not.toHaveBeenCalled()
  })

  it('cuts long text to the limit', () => {
    const { handlers, send } = setup()
    send({ type: 'console', level: 'log', text: 'x'.repeat(CONSOLE_MAX_CHARS + 500) })
    expect(handlers.onConsole.mock.calls[0][0].text).toHaveLength(CONSOLE_MAX_CHARS)
  })

  it('drops a bad file or line but keeps the entry', () => {
    const { handlers, send } = setup()
    send({ type: 'console', level: 'error', text: 'a', file: 5, line: 1.5 })
    send({ type: 'console', level: 'error', text: 'b', file: 'f'.repeat(500), line: -1 })
    send({ type: 'console', level: 'error', text: 'c', file: 'x.js', line: Number.POSITIVE_INFINITY })
    send({ type: 'console', level: 'error', text: 'd', line: '3' })
    send({ type: 'console', level: 'error', text: 'e', line: 1e300 })
    expect(handlers.onConsole.mock.calls.map((c) => c[0])).toEqual([
      { level: 'error', text: 'a' },
      { level: 'error', text: 'b' },
      { level: 'error', text: 'c', file: 'x.js' },
      { level: 'error', text: 'd' },
      { level: 'error', text: 'e' },
    ])
  })

  it('adds one listener, reads the newest handlers, and removes it on unmount', () => {
    const add = vi.spyOn(window, 'addEventListener')
    const remove = vi.spyOn(window, 'removeEventListener')
    const { handlers, send, view } = setup()
    const next = { onReady: vi.fn(), onConsole: vi.fn(), onNavigate: vi.fn() }
    view.rerender(next)
    expect(add.mock.calls.filter((c) => c[0] === 'message')).toHaveLength(1)
    send({ type: 'ready' })
    expect(next.onReady).toHaveBeenCalledTimes(1)
    expect(handlers.onReady).not.toHaveBeenCalled()
    view.unmount()
    expect(remove.mock.calls.filter((c) => c[0] === 'message')).toHaveLength(1)
    send({ type: 'ready' })
    expect(next.onReady).toHaveBeenCalledTimes(1)
  })
})
