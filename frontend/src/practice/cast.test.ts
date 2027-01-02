import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createCast, LATE_MS } from './cast'
import { createClock } from './clock'
import { said } from './questions/testStage'

const scenes: Record<string, Record<string, ReturnType<typeof vi.fn>>> = {}
let fails = false
let arrives: Promise<void> | undefined
vi.mock('@/components/tutor/avatarScene', () => ({
  createAvatarScene: async (_canvas: HTMLCanvasElement, _view: string, character: string) => {
    await arrives
    if (fails) throw new Error('no WebGL')
    const names = ['setPaused', 'setGlow', 'setExpression', 'playGesture', 'setMouth', 'setSpeaking', 'setGaze', 'setBodyStill', 'dispose']
    return (scenes[character] = Object.fromEntries(names.map((name) => [name, vi.fn()])))
  },
}))

let host: HTMLElement
const make = (still = false) => {
  const clock = createClock()
  return { clock, cast: createCast(host, clock, () => [0.5, 0], still) }
}

beforeEach(() => {
  for (const name of Object.keys(scenes)) delete scenes[name]
  fails = false
  arrives = undefined
  host = document.createElement('div')
  document.body.replaceChildren(host)
})

describe('the cast', () => {
  it('is loaded ahead standing still, and moves once on stage', async () => {
    const { cast } = make()
    await cast.call('orb')
    expect(scenes.orb.setPaused).toHaveBeenLastCalledWith(true)
    await cast.enter('orb')
    expect(scenes.orb.setPaused).toHaveBeenLastCalledWith(false)
    expect(host.querySelector('.on')!.getAttribute('aria-label')).toBe('Orb')
  })

  it('is loaded once however often it is called', async () => {
    const { cast } = make()
    await Promise.all([cast.call('alto'), cast.call('alto'), cast.enter('alto')])
    expect(host.querySelectorAll('canvas')).toHaveLength(1)
  })

  it('gives Alto a mouth, and him and Shard less glow', async () => {
    const { cast } = make()
    await cast.enter('alto')
    expect(scenes.robot.setMouth).toHaveBeenCalledWith(expect.any(Function))
    expect(scenes.robot.setGlow).toHaveBeenCalledWith(0.12)
    await cast.enter('shard')
    expect(scenes.shard.setGlow).toHaveBeenCalledWith(0.18)
    expect(scenes.shard.setMouth).not.toHaveBeenCalled()
  })

  it('lets go of who has left', async () => {
    const { cast } = make()
    await cast.enter('alto')
    await cast.enter('orb')
    await vi.waitFor(() => expect(scenes.robot.dispose).toHaveBeenCalled())
    expect(host.querySelectorAll('canvas')).toHaveLength(1)
  })

  it('shows what a line asks for, and a plain face when it asks for nothing', async () => {
    const { cast } = make()
    await cast.enter('orb')
    cast.act({ ...said('a'), mood: 'happy', gesture: 'nod' })
    expect(scenes.orb.setExpression).toHaveBeenLastCalledWith('happy')
    expect(scenes.orb.playGesture).toHaveBeenLastCalledWith('nod')
    cast.act(said('b'))
    expect(scenes.orb.setExpression).toHaveBeenLastCalledWith('neutral')
    expect(scenes.orb.playGesture).toHaveBeenCalledTimes(1)
  })

  it('stands still while the session is paused, whoever comes on', async () => {
    const { cast, clock } = make()
    await cast.enter('orb')
    clock.pause()
    expect(scenes.orb.setPaused).toHaveBeenLastCalledWith(true)
    await cast.enter('shard')
    expect(scenes.shard.setPaused).toHaveBeenLastCalledWith(true)
    clock.resume()
    expect(scenes.shard.setPaused).toHaveBeenLastCalledWith(false)
  })

  it('holds its body still, and not its face, for who has asked for less motion', async () => {
    const { cast } = make(true)
    await cast.enter('alto')
    expect(scenes.robot.setBodyStill).toHaveBeenCalledWith(true)
    expect(scenes.robot.setPaused).toHaveBeenLastCalledWith(false)
  })

  it('is a portrait where there is no 3D, and the session goes on', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    fails = true
    const { cast } = make()
    await cast.enter('joe')
    const portrait = host.querySelector('img')!
    expect(portrait.className).toBe('on')
    expect(portrait.alt).toBe('Joe')
    expect(() => cast.act(said('a'))).not.toThrow()
    expect(host.querySelector('canvas')).toBeNull()
  })

  it('is a portrait when its model does not come in time, and stays one', async () => {
    vi.useFakeTimers()
    try {
      let come = (): void => {}
      arrives = new Promise((resolve) => (come = resolve))
      const { cast } = make()
      void cast.call('joe')
      await vi.advanceTimersByTimeAsync(LATE_MS * 2) // not wanted yet, so it may take its time
      expect(host.querySelector('img')).toBeNull()
      let there = false
      void cast.enter('joe').then(() => (there = true))
      await vi.advanceTimersByTimeAsync(LATE_MS - 100)
      expect(there).toBe(false)
      await vi.advanceTimersByTimeAsync(200)
      expect(there).toBe(true)
      expect(host.querySelector('img')!.className).toBe('on')
      come()
      await vi.advanceTimersByTimeAsync(10)
      expect(scenes.joe.dispose).toHaveBeenCalled()
      expect(host.querySelectorAll('canvas')).toHaveLength(0)
      expect(host.querySelectorAll('img')).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
