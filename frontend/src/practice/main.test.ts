import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const html = readFileSync(resolve(__dirname, '../../practice.html'), 'utf8')
const played = vi.fn(async (..._given: unknown[]): Promise<void> => {})
vi.mock('./play', () => ({ play: (...given: unknown[]) => played(...given) }))
vi.mock('./practice.css', () => ({}))

const posted: unknown[] = []
type Page = Window & { practiceSession?: { open(message: unknown): void; pause(): void }; PracticeApp?: unknown }
const page = window as Page
const message = { version: 1, session: { title: 'T' }, solved: 1, firstTime: 1, sound: false, textScale: 1.2 }
const load = async (): Promise<void> => {
  vi.resetModules()
  await import('./main')
}

beforeEach(() => {
  document.documentElement.innerHTML = html.slice(html.indexOf('<head>'), html.lastIndexOf('<script'))
  document.documentElement.removeAttribute('style')
  posted.length = 0
  played.mockReset().mockResolvedValue(undefined)
  page.PracticeApp = { postMessage: (json: string) => posted.push(JSON.parse(json)) }
})
afterEach(() => {
  delete page.PracticeApp
  delete page.practiceSession
})

describe('between the app and the page', () => {
  it('says it is ready, and plays what it is given', async () => {
    await load()
    expect(posted).toEqual([{ version: 1, type: 'ready' }])
    page.practiceSession!.open(message)
    expect(played.mock.calls[0].slice(0, 2)).toEqual([message.session, { solved: 1, firstTime: 1 }])
    expect(played.mock.calls[0][3]).toMatchObject({ sound: false })
    expect(document.documentElement.style.getPropertyValue('--text')).toBe('1.2')
    expect(document.querySelector<HTMLElement>('#app')!.hidden).toBe(false)
    expect(document.querySelector<HTMLElement>('#alone')!.hidden).toBe(true)
  })

  it('passes on what the session tells', async () => {
    await load()
    page.practiceSession!.open(message)
    const app = played.mock.calls[0][2] as { part(a: number, b: number): void; finished(a: number): void; close(): void; sound(on: boolean): void }
    posted.length = 0
    app.part(2, 1)
    app.finished(2)
    app.sound(true)
    app.close()
    expect(posted).toEqual([
      { version: 1, type: 'part', solved: 2, firstTime: 1 },
      { version: 1, type: 'finished', firstTime: 2 },
      { version: 1, type: 'sound', on: true },
      { version: 1, type: 'close' },
    ])
  })

  it('says it failed when it is given something it does not know', async () => {
    for (const bad of [{ ...message, version: 2 }, null, { version: 1 }]) {
      await load()
      posted.length = 0
      page.practiceSession!.open(bad)
      expect(posted).toEqual([{ version: 1, type: 'failed' }])
      expect(played).not.toHaveBeenCalled()
    }
  })

  it('says it failed when the session breaks', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    played.mockRejectedValue(new Error('broken'))
    await load()
    page.practiceSession!.open(message)
    await vi.waitFor(() => expect(posted.at(-1)).toEqual({ version: 1, type: 'failed' }))
  })

  it('plays once', async () => {
    await load()
    page.practiceSession!.open(message)
    page.practiceSession!.open(message)
    expect(played).toHaveBeenCalledTimes(1)
  })

  it('keeps large text within what fits', async () => {
    await load()
    page.practiceSession!.open({ ...message, textScale: 3 })
    expect(document.documentElement.style.getPropertyValue('--text')).toBe('1.3')
  })

  it('keeps clear of the clock and the edges the app tells it of', async () => {
    await load()
    const edge = (side: string): string => document.documentElement.style.getPropertyValue(`--inset-${side}`)
    page.practiceSession!.open({ ...message, insets: { top: 62, bottom: 34 } })
    expect([edge('top'), edge('bottom')]).toEqual(['62px', '34px'])
  })

  it('leaves the edges to the browser when it is told of none', async () => {
    await load()
    page.practiceSession!.open({ ...message, insets: { top: 'url(x)', bottom: -4 } })
    expect(document.documentElement.style.getPropertyValue('--inset-top')).toBe('')
    expect(document.documentElement.style.getPropertyValue('--inset-bottom')).toBe('')
  })

  it('pauses when the app says so, and when the page is hidden', async () => {
    await load()
    page.practiceSession!.open(message)
    const { clock } = played.mock.calls[0][3] as { clock: { paused: boolean; resume(): void } }
    page.practiceSession!.pause()
    expect(clock.paused).toBe(true)
    clock.resume()
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(clock.paused).toBe(true)
    vi.restoreAllMocks()
  })

  it('outside the app shows what it is and nothing else', async () => {
    delete page.PracticeApp
    await load()
    expect(page.practiceSession).toBeUndefined()
    expect(document.querySelector<HTMLElement>('#app')!.hidden).toBe(true)
  })

  it('listens for touches, or an iPhone loses the tap after a dragged piece is gone', async () => {
    const listen = vi.spyOn(document, 'addEventListener')
    await load()
    expect(listen).toHaveBeenCalledWith('touchstart', expect.any(Function), { passive: true })
    listen.mockRestore()
  })
})
