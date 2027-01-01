import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createCast } from './cast'
import { createClock } from './clock'
import { said } from './questions/testStage'

const scenes: Record<string, Record<string, ReturnType<typeof vi.fn>>> = {}
let fails = false
vi.mock('@/components/tutor/avatarScene', () => ({
  createAvatarScene: async (_canvas: HTMLCanvasElement, _view: string, character: string) => {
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

  it('gives Alto a mouth, and Shard less glow', async () => {
    const { cast } = make()
    await cast.enter('alto')
    expect(scenes.robot.setMouth).toHaveBeenCalledWith(expect.any(Function))
    expect(scenes.robot.setGlow).not.toHaveBeenCalled()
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
})
