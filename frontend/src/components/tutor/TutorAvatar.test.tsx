import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TutorAvatar from './TutorAvatar'

// jsdom has no WebGL, so the live robot is replaced by a stand-in that
// records what it was given.
const canvasProps = vi.fn()
vi.mock('./TutorAvatarCanvas', () => ({
  default: (props: { onReady: () => void; onError: () => void }) => {
    canvasProps(props)
    return <div data-testid="live-robot" />
  },
}))

function setEnvironment({ reducedMotion, webgl }: { reducedMotion: boolean; webgl: boolean }) {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: reducedMotion,
    addEventListener: vi.fn(),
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
    expect(screen.getByRole('img', { name: 'Tutor robot' }).getAttribute('data-mode')).toBe('portrait')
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
    expect(screen.getByRole('img', { name: 'Tutor robot' }).getAttribute('data-mode')).toBe('portrait')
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
})
