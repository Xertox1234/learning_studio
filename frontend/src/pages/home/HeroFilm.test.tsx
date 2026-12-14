import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import HeroFilm from './HeroFilm'

const stubMotion = (reduced: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduced && query === '(prefers-reduced-motion: reduce)',
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))

beforeEach(() => {
  // jsdom has no media playback: play() resolves here unless a test says otherwise.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const film = () => document.querySelector('.lp-film') as HTMLElement
const clip = () => document.querySelector('video')

describe('HeroFilm', () => {
  it('always shows the still, described for people who cannot see it', () => {
    stubMotion(false)
    render(<HeroFilm />)
    expect(screen.getByRole('img', { name: /Alto the bear.*Orb.*Shard.*Joe/ })).toBeTruthy()
  })

  it('leaves the clip off the page for visitors who ask for less motion', () => {
    stubMotion(true)
    render(<HeroFilm />)
    expect(clip()).toBeNull()
    expect(film().dataset.phase).toBe('still')
  })

  it('plays the clip once, silently, and hides it from assistive technology', () => {
    stubMotion(false)
    render(<HeroFilm />)
    const video = clip() as HTMLVideoElement
    expect(video.muted).toBe(true)
    expect(video.loop).toBe(false)
    expect(video.controls).toBe(false)
    expect(video.getAttribute('aria-hidden')).toBe('true')
    expect(video.tabIndex).toBe(-1)
  })

  it('shows the clip while it plays and goes back to the still when it ends', () => {
    stubMotion(false)
    render(<HeroFilm />)
    expect(film().dataset.phase).toBe('still')
    fireEvent.playing(clip() as HTMLVideoElement)
    expect(film().dataset.phase).toBe('playing')
    fireEvent.ended(clip() as HTMLVideoElement)
    expect(film().dataset.phase).toBe('done')
  })

  it('keeps the still when the clip fails to load', () => {
    stubMotion(false)
    render(<HeroFilm />)
    fireEvent.error(clip() as HTMLVideoElement)
    expect(film().dataset.phase).toBe('done')
  })

  it('keeps the still when the browser refuses to autoplay', async () => {
    stubMotion(false)
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new DOMException('blocked', 'NotAllowedError'))
    await act(async () => {
      render(<HeroFilm />)
    })
    expect(film().dataset.phase).toBe('done')
  })

  it('leaves the clip off the page for visitors who ask to save data', () => {
    stubMotion(false)
    vi.stubGlobal('navigator', { connection: { saveData: true } })
    render(<HeroFilm />)
    expect(clip()).toBeNull()
  })

  it('drops a clip that has not started four seconds after the page opened', () => {
    vi.useFakeTimers()
    stubMotion(false)
    render(<HeroFilm />)
    act(() => {
      vi.advanceTimersByTime(3999)
    })
    expect(clip()).not.toBeNull()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(clip()).toBeNull()
    expect(film().dataset.phase).toBe('done')
  })

  it('drops a clip that started and then stopped part-way', () => {
    vi.useFakeTimers()
    stubMotion(false)
    render(<HeroFilm />)
    fireEvent.playing(clip() as HTMLVideoElement)
    act(() => {
      vi.advanceTimersByTime(8999)
    })
    expect(film().dataset.phase).toBe('playing')
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(clip()).toBeNull()
    expect(film().dataset.phase).toBe('done')
  })

  it('leaves a clip that finished on the page, to fade out over the still', () => {
    vi.useFakeTimers()
    stubMotion(false)
    render(<HeroFilm />)
    fireEvent.playing(clip() as HTMLVideoElement)
    fireEvent.ended(clip() as HTMLVideoElement)
    act(() => {
      vi.advanceTimersByTime(60000)
    })
    expect(clip()).not.toBeNull()
  })

  it('renders where matchMedia does not exist', () => {
    vi.stubGlobal('matchMedia', undefined)
    render(<HeroFilm />)
    expect(clip()).not.toBeNull()
  })
})
