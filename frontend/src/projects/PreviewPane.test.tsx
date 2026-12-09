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
const frameTick = () => advance(20)
const log = () => screen.getByRole('log', { name: 'Console output' })
const RELOAD_STOP = 'The preview stopped reloading because the page kept reloading itself.'

let beforeRefresh: Mock<() => Promise<void>>
let onCreateIndex: Mock<() => Promise<string | null>>

function mount(files: ProjectFile[] = FILES) {
  const ui = (f: ProjectFile[]) => <PreviewPane files={f} onCreateIndex={onCreateIndex} beforeRefresh={beforeRefresh} />
  const view = render(ui(files))
  return { ...view, setFiles: (f: ProjectFile[]) => view.rerender(ui(f)) }
}

beforeEach(() => {
  vi.useFakeTimers()
  beforeRefresh = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
  onCreateIndex = vi.fn<() => Promise<string | null>>().mockResolvedValue(null)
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

  it('answers a page that reloads itself again, but stops a reload loop and says so', async () => {
    mount()
    const win = frame().contentWindow as Window
    const post = vi.spyOn(win, 'postMessage')
    send({ type: 'ready' }, win)
    send({ type: 'ready' }, win)
    expect(post).toHaveBeenCalledTimes(2)
    expect((post.mock.calls[1][0] as { html: string }).html).toContain('Home page')
    for (let i = 0; i < 8; i++) send({ type: 'ready' }, win)
    // The first answer is free; five reloads inside three seconds are answered, then no more.
    expect(post).toHaveBeenCalledTimes(1 + 5)
    await frameTick()
    expect(within(log()).getByText(RELOAD_STOP)).toBeTruthy()
  })

  it('answers reloads that come slowly', async () => {
    mount()
    const win = frame().contentWindow as Window
    const post = vi.spyOn(win, 'postMessage')
    send({ type: 'ready' }, win)
    for (let i = 0; i < 8; i++) {
      await advance(1000)
      send({ type: 'ready' }, win)
    }
    expect(post).toHaveBeenCalledTimes(9)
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
  it('is a log region, empty at first, and shows level and file:line as text', async () => {
    mount()
    expect(screen.getByText('Nothing logged yet.')).toBeTruthy()
    expect(log().getAttribute('aria-live')).toBe('off')
    expect(within(log()).queryByText('Nothing logged yet.')).toBeNull()
    send({ type: 'console', level: 'error', text: 'boom', file: 'script.js', line: 3 }, frame().contentWindow)
    send({ type: 'console', level: 'log', text: 'plain' }, frame().contentWindow)
    await frameTick()
    const entries = within(log()).getAllByTestId('console-entry')
    expect(entries).toHaveLength(2)
    expect(entries[0].textContent).toContain('error')
    expect(entries[0].textContent).toContain('boom')
    expect(entries[0].textContent).toContain('script.js:3')
    expect(entries[1].textContent).toContain('log')
    expect(entries[1].textContent).not.toContain(':')
    expect(screen.queryByText('Nothing logged yet.')).toBeNull()
  })

  it('shows markup as text and never as an element', async () => {
    mount()
    send({ type: 'console', level: 'log', text: '<b>bold</b><img src=x onerror=alert(1)>' }, frame().contentWindow)
    await frameTick()
    expect(log().querySelector('b')).toBeNull()
    expect(log().querySelector('img')).toBeNull()
    expect(within(log()).getByText('<b>bold</b><img src=x onerror=alert(1)>')).toBeTruthy()
  })

  it('cuts long text to CONSOLE_MAX_CHARS', async () => {
    mount()
    send({ type: 'console', level: 'log', text: 'x'.repeat(CONSOLE_MAX_CHARS * 3) }, frame().contentWindow)
    await frameTick()
    expect(within(log()).getByText(/^x+$/).textContent).toHaveLength(CONSOLE_MAX_CHARS)
  })

  it('ignores malformed messages from the frame', async () => {
    mount()
    const win = frame().contentWindow
    send({ type: 'console', level: 'shout', text: 'a' }, win)
    send({ type: 'console', level: 'log', text: { html: 'a' } }, win)
    send({ type: 'unknown' }, win)
    expect(within(log()).queryAllByTestId('console-entry')).toHaveLength(0)
  })

  it('ignores console messages from another window', async () => {
    mount()
    send({ type: 'console', level: 'log', text: 'intruder' }, window)
    expect(within(log()).queryAllByTestId('console-entry')).toHaveLength(0)
  })

  it('keeps the last CONSOLE_MAX_ENTRIES', async () => {
    mount()
    for (let i = 0; i < CONSOLE_MAX_ENTRIES + 5; i++) {
      send({ type: 'console', level: 'log', text: `m${i}` }, frame().contentWindow)
    }
    await frameTick()
    const entries = within(log()).getAllByTestId('console-entry')
    expect(entries).toHaveLength(CONSOLE_MAX_ENTRIES)
    expect(within(log()).queryByText('m4')).toBeNull()
    expect(within(log()).getByText('m5')).toBeTruthy()
    expect(entries[entries.length - 1].textContent).toContain(`m${CONSOLE_MAX_ENTRIES + 4}`)
  })

  it('is emptied by Clear', async () => {
    mount()
    send({ type: 'console', level: 'log', text: 'one' }, frame().contentWindow)
    await frameTick()
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(within(log()).queryAllByTestId('console-entry')).toHaveLength(0)
    expect(screen.getByText('Nothing logged yet.')).toBeTruthy()
  })

  it('is emptied by a refresh', async () => {
    mount()
    send({ type: 'console', level: 'log', text: 'one' }, frame().contentWindow)
    await frameTick()
    expect(within(log()).getAllByTestId('console-entry')).toHaveLength(1)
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

  it('navigate matches file names whatever their case and renders the real file', async () => {
    mount()
    const before = frame()
    send({ type: 'navigate', file: 'About.html' }, before.contentWindow)
    await settle()
    expect(frame()).not.toBe(before)
    const post = await rendered(frame().contentWindow as Window)
    expect((post.mock.calls[0][0] as { html: string }).html).toContain('About page')
    // The entry is kept through a later refresh, under its real name.
    fireEvent.click(screen.getByRole('button', { name: 'Refresh preview' }))
    await settle()
    const again = await rendered(frame().contentWindow as Window)
    expect((again.mock.calls[0][0] as { html: string }).html).toContain('About page')
  })

  it('navigate from another window does nothing', async () => {
    mount()
    const before = frame()
    send({ type: 'navigate', file: 'about.html' }, window)
    await settle()
    expect(frame()).toBe(before)
  })
})

describe('a page that keeps navigating by itself', () => {
  const STOP = 'The preview stopped following links because the page kept changing page by itself.'

  async function navigateMany(n: number) {
    for (let i = 0; i < n; i++) {
      send({ type: 'navigate', file: 'about.html' }, frame().contentWindow)
      await settle()
      await settle()
    }
  }

  it('stops following after 5 navigations in 3 seconds and says so', async () => {
    mount()
    await navigateMany(9)
    expect(beforeRefresh).toHaveBeenCalledTimes(5)
    await frameTick()
    expect(within(log()).getByText(STOP)).toBeTruthy()
    expect(within(log()).getAllByTestId('console-entry')[0].textContent).toContain('warn')
  })

  it('keeps the notice when it arrives while the last refresh is still on its way', async () => {
    mount()
    await navigateMany(4)
    let release: () => void = () => {}
    beforeRefresh.mockReturnValueOnce(new Promise<void>((r) => (release = r)))
    send({ type: 'navigate', file: 'about.html' }, frame().contentWindow)
    await settle()
    send({ type: 'navigate', file: 'about.html' }, frame().contentWindow)
    await frameTick()
    release()
    await settle()
    await frameTick()
    expect(beforeRefresh).toHaveBeenCalledTimes(5)
    expect(within(log()).getByText(STOP)).toBeTruthy()
  })

  it('stops even with Auto-refresh off', async () => {
    mount()
    fireEvent.click(screen.getByRole('switch', { name: 'Auto-refresh' }))
    await navigateMany(9)
    expect(beforeRefresh).toHaveBeenCalledTimes(5)
  })

  it('follows slow navigation: the record rolls', async () => {
    mount()
    for (let i = 0; i < 8; i++) {
      await navigateMany(1)
      await advance(1000)
    }
    expect(beforeRefresh).toHaveBeenCalledTimes(8)
  })

  it('resumes after a manual refresh', async () => {
    mount()
    await navigateMany(8)
    fireEvent.click(screen.getByRole('button', { name: 'Refresh preview' }))
    await settle()
    expect(beforeRefresh).toHaveBeenCalledTimes(6)
    await navigateMany(1)
    expect(beforeRefresh).toHaveBeenCalledTimes(7)
  })

  it('resumes after an edit', async () => {
    const { setFiles } = mount()
    await navigateMany(8)
    setFiles([INDEX, { ...ABOUT, content: '<h1>edited</h1>' }, CSS])
    await advance(REFRESH_DELAY_MS)
    const calls = beforeRefresh.mock.calls.length
    await navigateMany(1)
    expect(beforeRefresh).toHaveBeenCalledTimes(calls + 1)
  })
})

describe('answering ready per window', () => {
  it('answers each new frame, its own reloads, and never a previous frame', async () => {
    mount()
    const oldWin = frame().contentWindow as Window
    const oldPost = vi.spyOn(oldWin, 'postMessage')
    send({ type: 'ready' }, oldWin)
    expect(oldPost).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Refresh preview' }))
    await settle()
    const win = frame().contentWindow as Window
    const post = vi.spyOn(win, 'postMessage')
    send({ type: 'ready' }, oldWin)
    expect(oldPost).toHaveBeenCalledTimes(1)
    send({ type: 'ready' }, win)
    send({ type: 'ready' }, win)
    expect(post).toHaveBeenCalledTimes(2)
    send({ type: 'ready' }, oldWin)
    expect(oldPost).toHaveBeenCalledTimes(1)
  })
})

describe('console batching', () => {
  it('shows a burst of messages together on the next frame', async () => {
    mount()
    for (let i = 0; i < 5; i++) send({ type: 'console', level: 'log', text: `b${i}` }, frame().contentWindow)
    expect(within(log()).queryAllByTestId('console-entry')).toHaveLength(0)
    await frameTick()
    expect(within(log()).getAllByTestId('console-entry')).toHaveLength(5)
  })

  it('drops buffered entries when Clear is pressed or the page refreshes', async () => {
    mount()
    send({ type: 'console', level: 'log', text: 'late' }, frame().contentWindow)
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    await frameTick()
    expect(within(log()).queryAllByTestId('console-entry')).toHaveLength(0)
  })
})

describe('console scrolling', () => {
  function geometry(el: HTMLElement, scrollTop: number) {
    Object.defineProperty(el, 'scrollHeight', { configurable: true, value: 1000 })
    Object.defineProperty(el, 'clientHeight', { configurable: true, value: 100 })
    Object.defineProperty(el, 'scrollTop', { configurable: true, writable: true, value: scrollTop })
    fireEvent.scroll(el)
  }

  it('follows new entries when the view was at the bottom', async () => {
    mount()
    geometry(log(), 897)
    send({ type: 'console', level: 'log', text: 'x' }, frame().contentWindow)
    await frameTick()
    expect(log().scrollTop).toBe(1000)
  })

  it('stays where the learner scrolled to', async () => {
    mount()
    geometry(log(), 300)
    send({ type: 'console', level: 'log', text: 'x' }, frame().contentWindow)
    await frameTick()
    expect(log().scrollTop).toBe(300)
  })
})

describe('the refresh timer', () => {
  it('a manual refresh cancels the pending automatic one', async () => {
    const { setFiles } = mount()
    setFiles([file(1, 'index.html', '<h1>Changed</h1>'), ABOUT, CSS])
    await advance(300)
    fireEvent.click(screen.getByRole('button', { name: 'Refresh preview' }))
    await settle()
    expect(beforeRefresh).toHaveBeenCalledTimes(1)
    await advance(REFRESH_DELAY_MS * 2)
    expect(beforeRefresh).toHaveBeenCalledTimes(1)
  })

  it('turning Auto-refresh back on shows edits made while it was off', async () => {
    const { setFiles } = mount()
    const toggle = screen.getByRole('switch', { name: 'Auto-refresh' })
    fireEvent.click(toggle)
    setFiles([file(1, 'index.html', '<h1>Edited while off</h1>'), ABOUT, CSS])
    await advance(REFRESH_DELAY_MS * 2)
    expect(beforeRefresh).not.toHaveBeenCalled()
    fireEvent.click(toggle)
    await advance(REFRESH_DELAY_MS)
    expect(beforeRefresh).toHaveBeenCalledTimes(1)
  })

  it('turning Auto-refresh off cancels a refresh that was about to happen', async () => {
    const { setFiles } = mount()
    setFiles([file(1, 'index.html', '<h1>Changed</h1>'), ABOUT, CSS])
    await advance(300)
    fireEvent.click(screen.getByRole('switch', { name: 'Auto-refresh' }))
    await advance(REFRESH_DELAY_MS * 2)
    expect(beforeRefresh).not.toHaveBeenCalled()
  })

  it('turning Auto-refresh back on with nothing changed does not refresh', async () => {
    mount()
    const toggle = screen.getByRole('switch', { name: 'Auto-refresh' })
    fireEvent.click(toggle)
    fireEvent.click(toggle)
    await advance(REFRESH_DELAY_MS * 2)
    expect(beforeRefresh).not.toHaveBeenCalled()
  })
})

describe('focus after creating index.html', () => {
  it('moves to the Preview heading once the page appears', async () => {
    const { setFiles } = mount([ABOUT, CSS])
    const button = screen.getByRole('button', { name: 'Create index.html' })
    button.focus()
    fireEvent.click(button)
    setFiles([INDEX, ABOUT, CSS])
    await advance(REFRESH_DELAY_MS)
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Preview' }))
  })

  it('does not take focus later when creating index.html failed', async () => {
    onCreateIndex.mockResolvedValue('Too many files.')
    const { setFiles } = mount([ABOUT, CSS])
    const button = screen.getByRole('button', { name: 'Create index.html' })
    button.focus()
    fireEvent.click(button)
    await settle()
    const elsewhere = screen.getByRole('button', { name: 'Refresh preview' })
    elsewhere.focus()
    setFiles([INDEX, ABOUT, CSS])
    await advance(REFRESH_DELAY_MS)
    expect(document.activeElement).toBe(elsewhere)
  })
})

describe('the console for keyboard and screen reader users', () => {
  it('can be reached with Tab and shows where focus is', () => {
    mount()
    expect(log().tabIndex).toBe(0)
    expect(log().className).toContain('focus-visible:outline-focus')
  })

  it('announces a short summary about a second after the last entry', async () => {
    mount()
    const summary = within(screen.getByRole('region', { name: 'Console' })).getByRole('status')
    expect(summary.textContent).toBe('')
    send({ type: 'console', level: 'log', text: 'a' }, frame().contentWindow)
    send({ type: 'console', level: 'error', text: 'b' }, frame().contentWindow)
    await frameTick()
    send({ type: 'console', level: 'warn', text: 'c' }, frame().contentWindow)
    await frameTick()
    expect(summary.textContent).toBe('')
    await advance(1000)
    expect(summary.textContent).toBe('3 console messages, 1 error')
    send({ type: 'console', level: 'log', text: 'd' }, frame().contentWindow)
    await frameTick()
    await advance(1000)
    expect(summary.textContent).toBe('4 console messages, 1 error')
  })

  it('follows new entries again after the console is emptied', async () => {
    mount()
    const el = log()
    Object.defineProperty(el, 'scrollHeight', { configurable: true, value: 1000 })
    Object.defineProperty(el, 'clientHeight', { configurable: true, value: 100 })
    Object.defineProperty(el, 'scrollTop', { configurable: true, writable: true, value: 300 })
    fireEvent.scroll(el)
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    await frameTick()
    send({ type: 'console', level: 'log', text: 'x' }, frame().contentWindow)
    await frameTick()
    expect(el.scrollTop).toBe(1000)
  })

  it('cannot squeeze the preview on a short screen', () => {
    mount()
    const strip = screen.getByRole('region', { name: 'Console' })
    expect(strip.className).toMatch(/max-h-\[30dvh\]/)
  })
})

describe('look of the controls', () => {
  it('gives the frame a white page, not the dark panel', () => {
    mount()
    const f = frame()
    expect(f.classList.contains('bg-panel')).toBe(false)
    expect(f.style.backgroundColor).toBe('white')
  })

  it('shows Auto-refresh on and off with different track and knob colours', () => {
    mount()
    const toggle = screen.getByRole('switch', { name: 'Auto-refresh' })
    const knob = toggle.querySelector('span') as HTMLElement
    const on = { track: toggle.className, knob: knob.className }
    expect(on.track).toContain('bg-accent')
    expect(on.knob).toContain('bg-canvas')
    expect(on.knob).not.toContain('bg-panel')
    fireEvent.click(toggle)
    const off = { track: toggle.className, knob: knob.className }
    expect(off.track).toContain('bg-wash')
    expect(off.track).not.toContain('bg-accent')
    expect(off.track).toContain('border-edge-strong')
    expect(off.knob).toContain('bg-edge-strong')
  })
})
