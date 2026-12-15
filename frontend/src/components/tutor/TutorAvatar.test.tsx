import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TutorAvatar from './TutorAvatar'
import { resetWebGLProbe } from './webglProbe'

// jsdom has no WebGL, so the live robot is replaced by a stand-in that
// records what it was given.
const canvasProps = vi.fn()
vi.mock('./TutorAvatarCanvas', () => ({
  default: (props: { onReady: () => void; onError: () => void }) => {
    canvasProps(props)
    return <div data-testid="live-robot" />
  },
}))

const motionQuery = { matches: false, onChange: () => {} }

function setEnvironment({ reducedMotion, webgl }: { reducedMotion: boolean; webgl: boolean }) {
  motionQuery.matches = reducedMotion
  window.matchMedia = vi.fn().mockReturnValue({
    get matches() {
      return motionQuery.matches
    },
    addEventListener: (_type: string, listener: () => void) => {
      motionQuery.onChange = listener
    },
    removeEventListener: vi.fn(),
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    (webgl ? {} : null) as unknown as RenderingContext,
  )
}

const lastProps = () => canvasProps.mock.calls.at(-1)?.[0]

describe('TutorAvatar', () => {
  beforeEach(() => {
    canvasProps.mockClear()
    resetWebGLProbe()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('names the picture for screen readers', () => {
    setEnvironment({ reducedMotion: false, webgl: false })
    render(<TutorAvatar label="Your tutor" />)
    expect(screen.getByRole('img', { name: 'Your tutor' })).toBeTruthy()
  })

  it('keeps the still portrait when reduced motion is requested', async () => {
    setEnvironment({ reducedMotion: true, webgl: true })
    render(<TutorAvatar />)
    expect(screen.getByRole('img', { name: 'Alto, the tutor robot' }).getAttribute('data-mode')).toBe('portrait')
    await act(async () => {})
    expect(screen.queryByTestId('live-robot')).toBeNull()
  })

  it('keeps the still portrait when the browser has no WebGL', async () => {
    setEnvironment({ reducedMotion: false, webgl: false })
    render(<TutorAvatar />)
    await act(async () => {})
    expect(screen.queryByTestId('live-robot')).toBeNull()
  })

  it('loads the live robot and passes it the expression and gesture', async () => {
    setEnvironment({ reducedMotion: false, webgl: true })
    render(<TutorAvatar expression="happy" gesture={{ name: 'wave', id: 1 }} speaking={0.5} />)
    expect(await screen.findByTestId('live-robot')).toBeTruthy()
    expect(lastProps()).toMatchObject({
      expression: 'happy',
      gesture: { name: 'wave', id: 1 },
      speaking: 0.5,
      paused: false,
    })
  })

  it('shows the portrait until the live robot is ready', async () => {
    setEnvironment({ reducedMotion: false, webgl: true })
    const { container } = render(<TutorAvatar />)
    await screen.findByTestId('live-robot')
    const portrait = container.querySelector('.tutor-avatar__portrait')
    expect(portrait?.getAttribute('data-hidden')).toBeNull()
    act(() => lastProps().onReady())
    expect(portrait?.getAttribute('data-hidden')).toBe('true')
  })

  it('falls back to the portrait when the live robot fails to start', async () => {
    setEnvironment({ reducedMotion: false, webgl: true })
    render(<TutorAvatar />)
    await screen.findByTestId('live-robot')
    act(() => lastProps().onError())
    await waitFor(() => expect(screen.queryByTestId('live-robot')).toBeNull())
    expect(screen.getByRole('img', { name: 'Alto, the tutor robot' }).getAttribute('data-mode')).toBe('portrait')
  })

  it('shows the portrait again while a second live robot loads', async () => {
    setEnvironment({ reducedMotion: false, webgl: true })
    const { container } = render(<TutorAvatar />)
    await screen.findByTestId('live-robot')
    act(() => lastProps().onReady())
    const setReducedMotion = (on: boolean) =>
      act(() => {
        motionQuery.matches = on
        motionQuery.onChange()
      })
    setReducedMotion(true)
    expect(screen.queryByTestId('live-robot')).toBeNull()
    setReducedMotion(false)
    await screen.findByTestId('live-robot')
    expect(container.querySelector('.tutor-avatar__portrait')?.getAttribute('data-hidden')).toBeNull()
  })

  it('pauses the live robot while the tab is hidden', async () => {
    setEnvironment({ reducedMotion: false, webgl: true })
    render(<TutorAvatar />)
    await screen.findByTestId('live-robot')
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(lastProps().paused).toBe(true)
  })

  it('draws another character with its own still, name and live model', async () => {
    setEnvironment({ reducedMotion: false, webgl: true })
    const { container, rerender } = render(<TutorAvatar />)
    const robotStill = container.querySelector('.tutor-avatar__portrait')?.getAttribute('src')
    await screen.findByTestId('live-robot')
    act(() => lastProps().onReady())
    expect(container.querySelector('.tutor-avatar__portrait')?.getAttribute('data-hidden')).toBe('true')

    rerender(<TutorAvatar character="floater" />)
    const picture = screen.getByRole('img', { name: 'Floater, the tutor robot' })
    expect(picture.getAttribute('data-character')).toBe('floater')
    const portrait = container.querySelector('.tutor-avatar__portrait')
    expect(portrait?.getAttribute('src')).not.toBe(robotStill)
    // His still covers the gap while his model loads.
    expect(portrait?.getAttribute('data-hidden')).toBeNull()
    expect(lastProps().character).toBe('floater')
  })

  it('tries the live model again for another character after one failed to load', async () => {
    setEnvironment({ reducedMotion: false, webgl: true })
    const { rerender } = render(<TutorAvatar character="floater" />)
    await screen.findByTestId('live-robot')
    act(() => lastProps().onError())
    await waitFor(() => expect(screen.queryByTestId('live-robot')).toBeNull())
    rerender(<TutorAvatar />)
    expect(await screen.findByTestId('live-robot')).toBeTruthy()
  })

  it('passes the bust framing on to the live robot', async () => {
    setEnvironment({ reducedMotion: false, webgl: true })
    render(<TutorAvatar framing="bust" />)
    await waitFor(() => expect(lastProps()?.framing).toBe('bust'))
    expect(screen.getByRole('img').getAttribute('data-framing')).toBe('bust')
  })
})
