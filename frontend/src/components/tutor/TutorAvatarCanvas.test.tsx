import { act, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AvatarScene } from './avatarScene'
import TutorAvatarCanvas from './TutorAvatarCanvas'

// The real scene needs WebGL. This stand-in lets the test decide when the
// model has "loaded".
const scene: AvatarScene = {
  setExpression: vi.fn(),
  playGesture: vi.fn(),
  setSpeaking: vi.fn(),
  setPaused: vi.fn(),
  setMouth: vi.fn(),
  setGaze: vi.fn(),
  setFraming: vi.fn(),
  glow: 0.4,
  setGlow: vi.fn(),
  dispose: vi.fn(),
}
let finishLoading: (value: AvatarScene) => void
let failLoading: (reason: Error) => void
const created = vi.fn()
vi.mock('./avatarScene', () => ({
  createAvatarScene: (_canvas: HTMLCanvasElement, framing: string, character: string) => {
    created(framing, character)
    return new Promise<AvatarScene>((resolve, reject) => {
      finishLoading = resolve
      failLoading = reject
    })
  },
}))

const base = { expression: 'neutral' as const, speaking: 0, paused: false, onReady: vi.fn(), onError: vi.fn() }

describe('TutorAvatarCanvas', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('plays a gesture that was asked for while the model was loading', async () => {
    render(<TutorAvatarCanvas {...base} expression="happy" gesture={{ name: 'wave', id: 1 }} />)
    expect(scene.playGesture).not.toHaveBeenCalled()
    await act(async () => finishLoading(scene))
    expect(scene.setExpression).toHaveBeenCalledWith('happy')
    expect(scene.playGesture).toHaveBeenCalledWith('wave')
    expect(base.onReady).toHaveBeenCalledOnce()
  })

  it('plays the same gesture again when its id changes', async () => {
    const { rerender } = render(<TutorAvatarCanvas {...base} />)
    await act(async () => finishLoading(scene))
    rerender(<TutorAvatarCanvas {...base} gesture={{ name: 'nod', id: 1 }} />)
    rerender(<TutorAvatarCanvas {...base} gesture={{ name: 'nod', id: 1 }} />)
    rerender(<TutorAvatarCanvas {...base} gesture={{ name: 'nod', id: 2 }} />)
    expect(scene.playGesture).toHaveBeenCalledTimes(2)
  })

  it('changes the view without building the scene again, also while the model loads', async () => {
    const { rerender } = render(<TutorAvatarCanvas {...base} framing="bust" />)
    rerender(<TutorAvatarCanvas {...base} framing="full" />)
    await act(async () => finishLoading(scene))
    expect(scene.setFraming).toHaveBeenLastCalledWith('full')
    rerender(<TutorAvatarCanvas {...base} framing="bust" />)
    expect(scene.setFraming).toHaveBeenLastCalledWith('bust')
    expect(created).toHaveBeenCalledOnce()
  })

  it('reports the character glow, and passes a glow strength on and back again', async () => {
    const onGlow = vi.fn()
    const { rerender } = render(<TutorAvatarCanvas {...base} glow={0.7} onGlow={onGlow} />)
    await act(async () => finishLoading(scene))
    expect(onGlow).toHaveBeenCalledWith(0.4)
    expect(scene.setGlow).toHaveBeenLastCalledWith(0.7)
    rerender(<TutorAvatarCanvas {...base} glow={0.25} onGlow={onGlow} />)
    expect(scene.setGlow).toHaveBeenLastCalledWith(0.25)
    // Back to no override: the character's own strength.
    rerender(<TutorAvatarCanvas {...base} onGlow={onGlow} />)
    expect(scene.setGlow).toHaveBeenLastCalledWith(0.4)
  })

  it('passes on later changes and tidies up when removed', async () => {
    const { rerender, unmount } = render(<TutorAvatarCanvas {...base} />)
    await act(async () => finishLoading(scene))
    rerender(<TutorAvatarCanvas {...base} expression="worried" speaking={1} paused />)
    expect(scene.setExpression).toHaveBeenLastCalledWith('worried')
    expect(scene.setSpeaking).toHaveBeenLastCalledWith(1)
    expect(scene.setPaused).toHaveBeenLastCalledWith(true)
    unmount()
    expect(scene.dispose).toHaveBeenCalledOnce()
  })

  it('disposes a model that finishes loading after the canvas is gone', async () => {
    const { unmount } = render(<TutorAvatarCanvas {...base} />)
    unmount()
    await act(async () => finishLoading(scene))
    expect(scene.dispose).toHaveBeenCalledOnce()
    expect(base.onReady).not.toHaveBeenCalled()
  })

  it('turns the eyes toward the pointer only when asked to follow it', async () => {
    const { rerender } = render(<TutorAvatarCanvas {...base} />)
    await act(async () => finishLoading(scene))
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 40, clientY: 40 }))
    expect(scene.setGaze).not.toHaveBeenCalled()

    rerender(<TutorAvatarCanvas {...base} followPointer />)
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 40, clientY: 40 }))
    expect(scene.setGaze).toHaveBeenCalledOnce()

    // Told to stop: it looks straight ahead again and ignores the pointer.
    rerender(<TutorAvatarCanvas {...base} />)
    expect(scene.setGaze).toHaveBeenLastCalledWith(0, 0)
    window.dispatchEvent(new MouseEvent('pointermove', { clientX: 90, clientY: 90 }))
    expect(scene.setGaze).toHaveBeenCalledTimes(2)
  })

  it('looks where it is told, the head too, except for a glance or while held still', async () => {
    vi.useFakeTimers()
    const look = vi.fn((): { x: number; y: number; glance?: boolean } | null => ({ x: 40, y: 0 }))
    const { rerender } = render(<TutorAvatarCanvas {...base} look={look} />)
    await act(async () => finishLoading(scene))
    vi.advanceTimersByTime(100)
    expect(scene.setGaze).toHaveBeenLastCalledWith(expect.any(Number), expect.any(Number), true)
    look.mockReturnValue({ x: 40, y: 0, glance: true })
    vi.advanceTimersByTime(100)
    expect(scene.setGaze).toHaveBeenLastCalledWith(expect.any(Number), expect.any(Number), false)
    look.mockReturnValue(null)
    vi.advanceTimersByTime(100)
    expect(scene.setGaze).toHaveBeenLastCalledWith(0, 0)

    rerender(<TutorAvatarCanvas {...base} look={look} paused />)
    look.mockClear()
    vi.advanceTimersByTime(500)
    expect(look).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('hands the scene the shape of the mouth, also when it is given before the model is there', async () => {
    const mouth = (): [number, number] => [1, 0]
    const { rerender } = render(<TutorAvatarCanvas {...base} mouth={mouth} />)
    await act(async () => finishLoading(scene))
    expect(scene.setMouth).toHaveBeenLastCalledWith(mouth)
    rerender(<TutorAvatarCanvas {...base} />)
    expect(scene.setMouth).toHaveBeenLastCalledWith(undefined)
  })

  it('draws the robot unless told otherwise, and builds a new scene for another character', async () => {
    const { rerender } = render(<TutorAvatarCanvas {...base} />)
    expect(created).toHaveBeenLastCalledWith('full', 'robot')
    await act(async () => finishLoading(scene))
    rerender(<TutorAvatarCanvas {...base} character="floater" />)
    expect(scene.dispose).toHaveBeenCalledOnce()
    expect(created).toHaveBeenLastCalledWith('full', 'floater')
  })

  it('reports a model that fails to load', async () => {
    render(<TutorAvatarCanvas {...base} />)
    await act(async () => failLoading(new Error('no model')))
    expect(base.onError).toHaveBeenCalledOnce()
  })
})
