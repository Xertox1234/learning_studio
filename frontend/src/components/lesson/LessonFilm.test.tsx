import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FilmDialog from './FilmDialog'
import LessonFilm, { type LessonFilmProps } from './LessonFilm'
import { stubDialogs } from './dialogStub'

const video = {
  title: 'Two notices',
  src: '/media/a.mp4',
  poster: '/media/a.jpg',
  captions: '/media/a.vtt',
  transcript: ['Hello.', ' ', 'Goodbye.'],
}
const play = vi.fn<() => Promise<void>>()
const show = (props: Partial<LessonFilmProps> = {}) => render(<LessonFilm video={video} start="polite" {...props} />)
const film = () => screen.getByLabelText('Two notices') as HTMLVideoElement
const playButton = () => screen.queryByRole('button', { name: 'Play the video' })
const lessMotion = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('prefers-reduced-motion') }))

stubDialogs()

beforeEach(() => {
  play.mockReset().mockResolvedValue()
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('LessonFilm', () => {
  it('starts by itself, with controls, captions and the transcript', () => {
    show()
    expect(play).toHaveBeenCalledTimes(1)
    expect(playButton()).toBeNull()
    expect(film().controls).toBe(true)
    expect(film().getAttribute('poster')).toBe('/media/a.jpg')
    expect(film().querySelector('track[kind="captions"]')?.getAttribute('src')).toBe('/media/a.vtt')
    expect(screen.getByText('Goodbye.').parentElement?.children).toHaveLength(2)
  })

  it('waits for a press when less motion is asked for', () => {
    lessMotion()
    show()
    expect(play).not.toHaveBeenCalled()
    expect(film().getAttribute('preload')).toBe('none')
    fireEvent.click(playButton()!)
    expect(play).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(film())
    fireEvent.play(film())
    expect(playButton()).toBeNull()
  })

  it('waits for a press when data is being saved', () => {
    vi.stubGlobal('navigator', { connection: { saveData: true } })
    show()
    expect(play).not.toHaveBeenCalled()
    expect(playButton()).toBeTruthy()
  })

  it('offers the play button when the browser refuses to start it', async () => {
    play.mockRejectedValue(new DOMException('no', 'NotAllowedError'))
    show()
    await waitFor(() => expect(playButton()).toBeTruthy())
  })

  it('opens the transcript and reports it is done when the film fails', () => {
    const onDone = vi.fn()
    show({ onDone })
    fireEvent.error(film())
    expect(screen.getByRole('status').textContent).toContain("can't be played")
    expect(document.querySelector('details')?.open).toBe(true)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('does not take captions that fail to load for a failed film', () => {
    show()
    fireEvent.error(film().querySelector('track')!)
    expect(film()).toBeTruthy()
  })
})

describe('FilmDialog', () => {
  it('starts even with less motion, since it was asked for, and closes with Escape or its button', () => {
    lessMotion()
    const onClose = vi.fn()
    render(<FilmDialog video={video} onClose={onClose} />)
    expect(play).toHaveBeenCalledTimes(1)
    const dialog = screen.getByRole('dialog', { name: 'Two notices' })
    fireEvent.click(screen.getByText('Read the transcript'))
    expect(onClose).not.toHaveBeenCalled()
    // The browser turns Escape into this event, and must not close the dialog by itself.
    expect(fireEvent(dialog, new Event('cancel', { cancelable: true }))).toBe(false)
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Close the film' }))
    expect(onClose).toHaveBeenCalledTimes(2)
    fireEvent.click(dialog)
    expect(onClose).toHaveBeenCalledTimes(3)
  })
})
