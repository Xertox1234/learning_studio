import { afterEach, describe, expect, it } from 'vitest'
import { tutorLook } from './tutorLook'

afterEach(() => document.body.replaceChildren())

describe('what the tutor looks at', () => {
  it('watches a film while it plays, and nothing once it stops', () => {
    const player = document.createElement('div')
    player.className = 'sp-player'
    const tutor = document.createElement('div')
    const film = document.createElement('video')
    let paused = false
    Object.defineProperty(film, 'paused', { get: () => paused })
    film.getBoundingClientRect = () => new DOMRect(400, 100, 800, 400)
    player.append(tutor, film)
    document.body.append(player)
    const { look } = tutorLook(tutor)
    expect(look()).toEqual({ x: 800, y: 300 })
    paused = true
    expect(look()).toBeNull()
  })
})
