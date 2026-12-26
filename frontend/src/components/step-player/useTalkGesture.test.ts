import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { VoiceLine } from './lessonVoice'
import { useTalkGesture } from './useTalkGesture'

const line = (text: string): VoiceLine => ({ card: 'c', when: 'opens', text, audio: null, marks: [], mouth: [] }) as unknown as VoiceLine
const [first, second, third] = [line('one'), line('two'), line('three')]

function start(greeting = false) {
  const { result, rerender } = renderHook(
    ({ said, pointing, moment }: { said: VoiceLine | null; pointing: boolean; moment: string }) =>
      useTalkGesture(said, pointing, { moment, greeting }),
    { initialProps: { said: null as VoiceLine | null, pointing: false, moment: '0' } },
  )
  return (said: VoiceLine | null, pointing = false, moment = '0') => {
    rerender({ said, pointing, moment })
    return result.current
  }
}

describe('what he does while he explains', () => {
  it('nods as a line starts, then points once, however many parts light up', () => {
    const now = start()
    expect(now(null)).toBeUndefined()
    expect(now(first)?.name).toBe('nod')
    const point = now(first, true)
    expect(point?.name).toBe('point')
    // The light goes out and another part lights up: nothing plays again.
    expect(now(first, false)).toEqual(point)
    expect(now(first, true)).toEqual(point)
    expect(now(null)).toEqual(point)
  })

  it('takes turns between his two ways to point, and asks for each gesture anew', () => {
    const now = start()
    const ids = [now(first)?.id, now(first, true)?.id, now(second)?.id]
    const turned = now(second, true)
    expect(turned?.name).toBe('turn_point_up')
    expect(new Set([...ids, turned?.id]).size).toBe(4)
    expect(now(third, true)?.name).toBe('point')
  })

  it('does it again when the line is said again', () => {
    const now = start()
    const once = now(first)
    now(null)
    expect(now(first)?.id).not.toBe(once?.id)
  })

  it('leaves the wave alone when he says hello, and a new cue its own gesture', () => {
    const now = start(true)
    expect(now(first)).toBeUndefined()
    expect(now(first, true)?.name).toBe('point')
    expect(now(null, false, '1')).toBeUndefined()
  })
})
