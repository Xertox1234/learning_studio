import { describe, expect, it } from 'vitest'
import { tutorAccess, UPGRADE_NOTE } from './tutorMode'

describe('tutorAccess', () => {
  it('gives a free course the hints, with no upgrade note', () => {
    expect(tutorAccess(true, true)).toEqual({ mode: 'scripted', upgrade: false })
    expect(tutorAccess(true, false)).toEqual({ mode: 'scripted', upgrade: false })
  })

  it('gives a learner whose AI help ended the hints and the upgrade note', () => {
    expect(tutorAccess(false, false)).toEqual({ mode: 'scripted', upgrade: true })
    expect(tutorAccess(undefined, false)).toEqual({ mode: 'scripted', upgrade: true })
  })

  it('gives everyone else the AI tutor', () => {
    expect(tutorAccess(false, true)).toEqual({ mode: 'ai', upgrade: false })
  })

  it('does not count what is not known yet as no AI', () => {
    expect(tutorAccess(undefined, undefined)).toEqual({ mode: 'ai', upgrade: false })
  })

  it('words the upgrade note as the spec does', () => {
    expect(UPGRADE_NOTE).toBe('Your free AI help has ended. Subscribe to get the AI tutor back.')
  })
})
