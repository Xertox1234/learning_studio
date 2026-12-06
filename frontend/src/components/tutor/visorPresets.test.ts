import { describe, expect, it } from 'vitest'
import { easeStep, EXPRESSIONS, isExpression, mixPreset, VISOR_PRESETS } from './visorPresets'

describe('visor presets', () => {
  it('has a preset for every expression', () => {
    expect(Object.keys(VISOR_PRESETS).sort()).toEqual([...EXPRESSIONS].sort())
  })

  it('keeps every preset inside what the shader can draw', () => {
    for (const name of EXPRESSIONS) {
      const preset = VISOR_PRESETS[name]
      expect(preset.open).toBeGreaterThan(0)
      expect(preset.width).toBeGreaterThan(0)
      for (const value of [preset.smile, preset.lid, ...preset.color]) {
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThanOrEqual(1)
      }
    }
  })

  it('recognises expression names and nothing else', () => {
    expect(isExpression('happy')).toBe(true)
    expect(isExpression('furious')).toBe(false)
    expect(isExpression(undefined)).toBe(false)
  })

  it('mixes two presets and clamps the amount', () => {
    const { neutral, error } = VISOR_PRESETS
    expect(mixPreset(neutral, error, 0)).toEqual(neutral)
    expect(mixPreset(neutral, error, 1)).toEqual(error)
    expect(mixPreset(neutral, error, 5)).toEqual(error)
    expect(mixPreset(neutral, error, -1)).toEqual(neutral)
    const half = mixPreset(neutral, error, 0.5)
    expect(half.open).toBeCloseTo((neutral.open + error.open) / 2)
    expect(half.color[0]).toBeCloseTo((neutral.color[0] + error.color[0]) / 2)
  })

  it('eases by the same amount whatever the frame rate', () => {
    const oneStep = easeStep(10, 0.1)
    const twoSteps = 1 - (1 - easeStep(10, 0.05)) ** 2
    expect(twoSteps).toBeCloseTo(oneStep)
    expect(easeStep(10, 0)).toBe(0)
    expect(easeStep(10, -1)).toBe(0)
  })
})
