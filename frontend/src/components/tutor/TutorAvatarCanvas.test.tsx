import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
  afterEach(() => {
    vi.restoreAllMocks()
    document.body.replaceChildren()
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

  it('looks at the field the learner is typing in, and at its resting place when the pointer leaves', async () => {
    const lesson = { left: 300, top: 0, right: 900, bottom: 600, width: 600, height: 600 } as DOMRect
    const hostBox = { left: 0, top: 600, right: 100, bottom: 700, width: 100, height: 100 } as DOMRect
    const field = document.createElement('input')
    document.body.appendChild(field)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this === field) return { left: 400, top: 200, right: 600, bottom: 240, width: 200, height: 40 } as DOMRect
      return hostBox
    })
    render(<TutorAvatarCanvas {...base} followPointer restAt={() => lesson} />)
    await act(async () => finishLoading(scene))
    // Ready: it turns to the lesson, up and to the right of where it stands.
    const [restX, restY] = vi.mocked(scene.setGaze).mock.lastCall as [number, number]
    expect(restX).toBeGreaterThan(0)
    expect(restY).toBeLessThan(0)

    vi.mocked(scene.setGaze).mockClear()
    field.focus()
    expect(scene.setGaze).toHaveBeenCalledOnce()
    const [fieldX, fieldY] = vi.mocked(scene.setGaze).mock.lastCall as [number, number]
    expect(fieldX).toBeGreaterThan(0)
    expect(fieldY).toBeLessThan(0)
    expect([fieldX, fieldY]).not.toEqual([restX, restY])

    document.documentElement.dispatchEvent(new MouseEvent('pointerleave'))
    expect(scene.setGaze).toHaveBeenLastCalledWith(restX, restY)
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
