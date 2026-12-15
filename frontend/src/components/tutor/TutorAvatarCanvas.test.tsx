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
  setGaze: vi.fn(),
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
