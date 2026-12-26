import { describe, expect, it } from 'vitest'
import { GAP, MARGIN, placePopup, type Rect, type Size } from './placePopup'

const phone: Size = { width: 390, height: 844 }
const popup: Size = { width: 350, height: 190 }

const inside = (anchor: Rect, size: Size, viewport: Size): void => {
  const { top, left } = placePopup(anchor, size, viewport)
  const where = JSON.stringify(anchor)
  expect(top, where).toBeGreaterThanOrEqual(MARGIN)
  expect(left, where).toBeGreaterThanOrEqual(MARGIN)
  expect(top + size.height, where).toBeLessThanOrEqual(viewport.height - MARGIN)
  expect(left + size.width, where).toBeLessThanOrEqual(viewport.width - MARGIN)
}

describe('placePopup', () => {
  it('goes below its anchor when it fits there', () => {
    const anchor = { top: 176, left: 8, width: 374, height: 196 }
    expect(placePopup(anchor, popup, phone)).toEqual({ top: 176 + 196 + GAP, left: 20, side: 'below' })
  })

  it('goes above when there is no room below', () => {
    const anchor = { top: 684, left: 10, width: 88, height: 88 }
    expect(placePopup(anchor, popup, phone)).toEqual({ top: 684 - GAP - 190, left: MARGIN, side: 'above' })
  })

  it('does not go above into what already covers the top, such as the header', () => {
    const anchor = { top: 230, left: 8, width: 374, height: 700 }
    expect(placePopup(anchor, popup, phone).side).toBe('above')
    expect(placePopup(anchor, popup, phone, 61)).toMatchObject({ top: 844 - 190 - MARGIN, side: 'over' })
  })

  it('goes over an anchor that fills the screen, at the bottom and wholly visible', () => {
    const anchor = { top: -200, left: 0, width: 390, height: 2000 }
    expect(placePopup(anchor, popup, phone)).toEqual({ top: 844 - 190 - MARGIN, left: 20, side: 'over' })
  })

  it('goes below at the last pixel that fits, and not one further', () => {
    const at = (bottom: number) => placePopup({ top: 0, left: 0, width: 50, height: bottom }, popup, phone)
    const lowest = 844 - MARGIN - 190 - GAP
    expect(at(lowest).side).toBe('below')
    expect(at(lowest + 1).side).toBe('over')
  })

  it('stays inside a small phone wherever the anchor is, half off each edge included', () => {
    const small: Size = { width: 320, height: 568 }
    const size: Size = { width: 288, height: 214 }
    for (const width of [44, 300, 700]) {
      for (const height of [44, 260, 1200]) {
        for (const left of [-width, -width / 2, 0, 160, 320 - width / 2, 400]) {
          for (const top of [-height - 90, -height / 2, 0, 280, 568 - height / 2, 700]) {
            inside({ top, left, width, height }, size, small)
          }
        }
      }
    }
  })

  it('shows the start of a pop-up too large for the screen', () => {
    const anchor = { top: 20, left: 20, width: 40, height: 40 }
    expect(placePopup(anchor, { width: 500, height: 900 }, phone)).toMatchObject({ top: MARGIN, left: MARGIN })
  })

  it('goes above first when asked, and below when there is no room above', () => {
    const size = { width: 100, height: 100 }
    const screen = { width: 1000, height: 800 }
    const at = (top: number) => placePopup({ top, left: 400, width: 100, height: 40 }, size, screen, 0, 'above').side
    expect(at(400)).toBe('above')
    expect(at(60)).toBe('below')
  })
})
