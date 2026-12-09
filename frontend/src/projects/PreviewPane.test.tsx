import { render, screen, cleanup, act, fireEvent, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest'
import PreviewPane from './PreviewPane'
import { CONSOLE_MAX_ENTRIES, CONSOLE_MAX_CHARS, REFRESH_DELAY_MS } from './usePreviewMessages'
import type { ProjectFile } from './types'

const file = (id: number, name: string, content = `content ${name}`): ProjectFile => ({ id, name, content, updated_at: '' })
const INDEX = file(1, 'index.html', '<h1>Home page</h1><a href="about.html">About</a>')
const ABOUT = file(2, 'about.html', '<h1>About page</h1>')
const CSS = file(3, 'style.css', 'h1 { color: red }')
const FILES = [INDEX, ABOUT, CSS]

const frame = () => screen.getByTitle('Preview of your page') as HTMLIFrameElement
const settle = () => act(async () => { await Promise.resolve() })
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
function send(data: unknown, source: MessageEventSource | null) {
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data, source }))
  })
}
const log = () => screen.getByRole('log', { name: 'Console output' })

let beforeRefresh: Mock<() => Promise<void>>
let onCreateIndex: Mock<() => void>

function mount(files: ProjectFile[] = FILES) {
  const ui = (f: ProjectFile[]) => <PreviewPane files={f} onCreateIndex={onCreateIndex} beforeRefresh={beforeRefresh} />
  const view = render(ui(files))
  return { ...view, setFiles: (f: ProjectFile[]) => view.rerender(ui(f)) }
}

beforeEach(() => {
  vi.useFakeTimers()
  beforeRefresh = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
  onCreateIndex = vi.fn<() => void>()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the frame', () => {
  it('is sandboxed with exactly two tokens, has the shell as its source and no allow attribute', () => {
    mount()
    const f = frame()
    expect(f.getAttribute('sandbox')).toBe('allow-scripts allow-forms')
    expect(f.getAttribute('src')).toBe('/preview-frame/')
    expect(f.hasAttribute('allow')).toBe(false)
    expect(screen.getByText('Preview')).toBeTruthy()
  })

  it('gets the built page, with target "*", when its window says ready', () => {
    mount()
    const win = frame().contentWindow as Window
    const post = vi.spyOn(win, 'postMessage')
    send({ type: 'ready' }, win)
    expect(post).toHaveBeenCalledTimes(1)
    const [message, target] = post.mock.calls[0] as [{ type: string; html: string }, string]
    expect(target).toBe('*')
    expect(message.type).toBe('render')
    expect(message.html).toContain('Home page')
  })

  it('answers only the first ready of a frame, so a page cannot loop itself', () => {
    mount()
    const win = frame().contentWindow as Window
    const post = vi.spyOn(win, 'postMessage')
    send({ type: 'ready' }, win)
    send({ type: 'ready' }, win)
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('ignores a ready from another window', () => {
    mount()
    const win = frame().contentWindow as Window
    const post = vi.spyOn(win, 'postMessage')
    send({ type: 'ready' }, window)
    send({ type: 'ready' }, null)
    expect(post).not.toHaveBeenCalled()
  })
})

describe('messages from the previous frame', () => {
  it('change nothing after a refresh', async () => {
    mount()
    const oldWin = frame().contentWindow as Window
    send({ type: 'console', level: 'log', text: 'before' }, oldWin)
    fireEvent.click(screen.getByRole('button', { name: 'Refresh preview' }))
    await settle()
    const newFrame = frame()
    expect(newFrame.contentWindow).not.toBe(oldWin)
    const newPost = vi.spyOn(newFrame.contentWindow as Window, 'postMessage')
    const oldPost = vi.spyOn(oldWin, 'postMessage')
    send({ type: 'ready' }, oldWin)
    send({ type: 'console', level: 'error', text: 'stale' }, oldWin)
    send({ type: 'navigate', file: 'about.html' }, oldWin)
    expect(newPost).not.toHaveBeenCalled()
    expect(oldPost).not.toHaveBeenCalled()
    expect(within(log()).queryByText('stale')).toBeNull()
    expect(frame()).toBe(newFrame)
    send({ type: 'ready' }, newFrame.contentWindow)
    expect(newPost).toHaveBeenCalledTimes(1)
  })
})

describe('refreshing', () => {
  it('refreshes REFRESH_DELAY_MS after the last change, flushing first', async () => {
    const { setFiles } = mount()
    const before = frame()
    setFiles([file(1, 'index.html', '<h1>One</h1>'), ABOUT, CSS])
    await advance(REFRESH_DELAY_MS - 200)
    setFiles([file(1, 'index.html', '<h1>Two</h1>'), ABOUT, CSS])
    await advance(REFRESH_DELAY_MS - 1)
    expect(beforeRefresh).not.toHaveBeenCalled()
    expect(frame()).toBe(before)
    await advance(1)
    expect(beforeRefresh).toHaveBeenCalledTimes(1)
    expect(frame()).not.toBe(before)
    const win = frame().contentWindow as Window
    const post = vi.spyOn(win, 'postMessage')
    send({ type: 'ready' }, win)
    expect((post.mock.calls[0][0] as { html: string }).html).toContain('Two')
  })

  it('waits for beforeRefresh before building the new frame', async () => {
    let release: () => void = () => {}
    beforeRefresh.mockReturnValue(new Promise<void>((r) => (release = r)))
    mount()
    const before = frame()
    fireEvent.click(screen.getByRole('button', { name: 'Refresh preview' }))
    await settle()
    expect(beforeRefresh).toHaveBeenCalledTimes(1)
    expect(frame()).toBe(before)
    release()
    await settle()
    expect(frame()).not.toBe(before)
  })

  it('still refreshes when beforeRefresh rejects', async () => {
    beforeRefresh.mockRejectedValue(new Error('offline'))
    mount()
    const before = frame()
    fireEvent.click(screen.getByRole('button', { name: 'Refresh preview' }))
    await settle()
    await settle()
    expect(frame()).not.toBe(before)
  })

  it('does nothing when the files are re-rendered equal', async () => {
    const { setFiles } = mount()
    const before = frame()
    setFiles(FILES.map((f) => ({ ...f })))
    await advance(REFRESH_DELAY_MS * 3)
    expect(beforeRefresh).not.toHaveBeenCalled()
    expect(frame()).toBe(before)
  })

  it('refreshes for a rename and for a new file', async () => {
    const { setFiles } = mount()
    setFiles([INDEX, ABOUT, { ...CSS, name: 'main.css' }])
    await advance(REFRESH_DELAY_MS)
    expect(beforeRefresh).toHaveBeenCalledTimes(1)
    setFiles([INDEX, ABOUT, { ...CSS, name: 'main.css' }, file(9, 'script.js')])
    await advance(REFRESH_DELAY_MS)
    expect(beforeRefresh).toHaveBeenCalledTimes(2)
  })

  it('with Auto-refresh off, only the button refreshes', async () => {
    const { setFiles } = mount()
    const toggle = screen.getByRole('switch', { name: 'Auto-refresh' })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    const before = frame()
    setFiles([file(1, 'index.html', '<h1>Changed</h1>'), ABOUT, CSS])
    await advance(REFRESH_DELAY_MS * 3)
    expect(beforeRefresh).not.toHaveBeenCalled()
    expect(frame()).toBe(before)
    fireEvent.click(screen.getByRole('button', { name: 'Refresh preview' }))
    await settle()
    expect(beforeRefresh).toHaveBeenCalledTimes(1)
    expect(frame()).not.toBe(before)
  })

  it('does not refresh after it is unmounted', async () => {
    const { setFiles, unmount } = mount()
    setFiles([file(1, 'index.html', '<h1>Changed</h1>'), ABOUT, CSS])
    unmount()
    await advance(REFRESH_DELAY_MS * 2)
    expect(beforeRefresh).not.toHaveBeenCalled()
  })
})

describe('the console', () => {
  it('is a log region, empty at first, and shows level and file:line as text', () => {
    mount()
    expect(within(log()).getByText('Nothing logged yet.')).toBeTruthy()
    send({ type: 'console', level: 'error', text: 'boom', file: 'script.js', line: 3 }, frame().contentWindow)
    send({ type: 'console', level: 'log', text: 'plain' }, frame().contentWindow)
    const entries = within(log()).getAllByTestId('console-entry')
    expect(entries).toHaveLength(2)
    expect(entries[0].textContent).toContain('error')
    expect(entries[0].textContent).toContain('boom')
    expect(entries[0].textContent).toContain('script.js:3')
    expect(entries[1].textContent).toContain('log')
    expect(entries[1].textContent).not.toContain(':')
    expect(within(log()).queryByText('Nothing logged yet.')).toBeNull()
  })

  it('shows markup as text and never as an element', () => {
    mount()
    send({ type: 'console', level: 'log', text: '<b>bold</b><img src=x onerror=alert(1)>' }, frame().contentWindow)
    expect(log().querySelector('b')).toBeNull()
    expect(log().querySelector('img')).toBeNull()
    expect(within(log()).getByText('<b>bold</b><img src=x onerror=alert(1)>')).toBeTruthy()
  })

  it('cuts long text to CONSOLE_MAX_CHARS', () => {
    mount()
    send({ type: 'console', level: 'log', text: 'x'.repeat(CONSOLE_MAX_CHARS * 3) }, frame().contentWindow)
    expect(within(log()).getByText(/^x+$/).textContent).toHaveLength(CONSOLE_MAX_CHARS)
  })

  it('ignores malformed messages from the frame', () => {
    mount()
    const win = frame().contentWindow
    send({ type: 'console', level: 'shout', text: 'a' }, win)
    send({ type: 'console', level: 'log', text: { html: 'a' } }, win)
    send({ type: 'unknown' }, win)
    expect(within(log()).queryAllByTestId('console-entry')).toHaveLength(0)
  })

  it('ignores console messages from another window', () => {
    mount()
    send({ type: 'console', level: 'log', text: 'intruder' }, window)
    expect(within(log()).queryAllByTestId('console-entry')).toHaveLength(0)
  })

  it('keeps the last CONSOLE_MAX_ENTRIES', () => {
    mount()
    for (let i = 0; i < CONSOLE_MAX_ENTRIES + 5; i++) {
      send({ type: 'console', level: 'log', text: `m${i}` }, frame().contentWindow)
    }
    const entries = within(log()).getAllByTestId('console-entry')
    expect(entries).toHaveLength(CONSOLE_MAX_ENTRIES)
    expect(within(log()).queryByText('m4')).toBeNull()
    expect(within(log()).getByText('m5')).toBeTruthy()
    expect(entries[entries.length - 1].textContent).toContain(`m${CONSOLE_MAX_ENTRIES + 4}`)
  })

  it('is emptied by Clear', () => {
    mount()
    send({ type: 'console', level: 'log', text: 'one' }, frame().contentWindow)
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(within(log()).queryAllByTestId('console-entry')).toHaveLength(0)
    expect(within(log()).getByText('Nothing logged yet.')).toBeTruthy()
  })

  it('is emptied by a refresh', async () => {
    mount()
    send({ type: 'console', level: 'log', text: 'one' }, frame().contentWindow)
    fireEvent.click(screen.getByRole('button', { name: 'Refresh preview' }))
    await settle()
    expect(within(log()).queryAllByTestId('console-entry')).toHaveLength(0)
  })
})

describe('a project with no index.html', () => {
  it('says so and offers to create it', () => {
    mount([ABOUT, CSS])
    expect(screen.getByText('This project has no index.html.')).toBeTruthy()
    expect(screen.queryByTitle('Preview of your page')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Create index.html' }))
    expect(onCreateIndex).toHaveBeenCalledTimes(1)
  })

  it('shows the page once index.html exists, even with Auto-refresh off', async () => {
    const { setFiles } = mount([ABOUT, CSS])
    fireEvent.click(screen.getByRole('switch', { name: 'Auto-refresh' }))
    setFiles([INDEX, ABOUT, CSS])
    await advance(REFRESH_DELAY_MS)
    expect(screen.getByTitle('Preview of your page')).toBeTruthy()
  })
})

describe('links between pages', () => {
  async function rendered(win: Window) {
    const post = vi.spyOn(win, 'postMessage')
    send({ type: 'ready' }, win)
    return post
  }

  it('navigate to an existing .html file renders that file', async () => {
    mount()
    const before = frame()
    send({ type: 'navigate', file: 'about.html' }, before.contentWindow)
    await settle()
    expect(frame()).not.toBe(before)
    const post = await rendered(frame().contentWindow as Window)
    expect((post.mock.calls[0][0] as { html: string }).html).toContain('About page')
  })

  it.each(['nope.html', 'style.css', '../index.html'])('navigate to %s does nothing', async (target) => {
    mount()
    const before = frame()
    send({ type: 'navigate', file: target }, before.contentWindow)
    await settle()
    expect(frame()).toBe(before)
    expect(beforeRefresh).not.toHaveBeenCalled()
  })

  it('navigate from another window does nothing', async () => {
    mount()
    const before = frame()
    send({ type: 'navigate', file: 'about.html' }, window)
    await settle()
    expect(frame()).toBe(before)
  })
})
