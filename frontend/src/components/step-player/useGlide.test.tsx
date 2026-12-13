import { useRef, useState } from 'react'
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useGlide } from './useGlide'

const PARTS = [{ selector: '.robot', duration: 460 }]

/** A row whose robot stands at x = 100 when closed and x = 20 when open. */
function Row() {
  const root = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const capture = useGlide(root, PARTS, open)
  return (
    <div ref={root}>
      <div className="robot" data-open={open} />
      <div className="other" />
      <button
        onClick={() => {
          capture()
          setOpen((was) => !was)
        }}
      >
        toggle
      </button>
    </div>
  )
}

const animate = vi.fn((..._: unknown[]) => ({ cancel: vi.fn() }))
let reduced = false

beforeEach(() => {
  reduced = false
  animate.mockClear()
  Element.prototype.animate = animate as unknown as Element['animate']
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const left = this.getAttribute('data-open') === 'true' ? 20 : 100
    return { left, top: 50, right: left + 84, bottom: 155, width: 84, height: 105, x: left, y: 50 } as DOMRect
  })
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduce') })) as typeof window.matchMedia
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useGlide', () => {
  it('starts a part where it stood and eases it to its new place', () => {
    render(<Row />)
    act(() => screen.getByText('toggle').click())
    expect(animate).toHaveBeenCalledOnce()
    expect(animate).toHaveBeenCalledWith(
      [{ transform: 'translate(80px, 0px)' }, { transform: 'none' }],
      expect.objectContaining({ duration: 460 }),
    )
  })

  it('stops the glide under way when the layout changes again', () => {
    render(<Row />)
    act(() => screen.getByText('toggle').click())
    const first = animate.mock.results[0].value
    act(() => screen.getByText('toggle').click())
    expect(first.cancel).toHaveBeenCalledOnce()
    expect(animate).toHaveBeenLastCalledWith(
      [{ transform: 'translate(-80px, 0px)' }, { transform: 'none' }],
      expect.anything(),
    )
  })

  it('does not start from a measure taken for an earlier change that moved nothing', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
    function Late() {
      const root = useRef<HTMLDivElement>(null)
      const [open, setOpen] = useState(false)
      const capture = useGlide(root, PARTS, open)
      return (
        <div ref={root}>
          <div className="robot" data-open={open} />
          <button onClick={capture}>measure</button>
          <button onClick={() => setOpen(true)}>open</button>
        </div>
      )
    }
    render(<Late />)
    act(() => screen.getByText('measure').click())
    now.mockReturnValue(9000)
    act(() => screen.getByText('open').click())
    expect(animate).not.toHaveBeenCalled()
  })

  it('moves nothing for a learner who asked for reduced motion', () => {
    reduced = true
    render(<Row />)
    act(() => screen.getByText('toggle').click())
    expect(animate).not.toHaveBeenCalled()
  })
})
