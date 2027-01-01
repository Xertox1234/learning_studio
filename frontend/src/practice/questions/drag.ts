// A thing that can be dragged, or tapped instead.

interface Moves {
  /** False while nothing may be moved. */
  allowed(): boolean
  held?(): void
  /** It is this far from its place now. */
  moved(x: number, y: number): void
  /** It was let go after a drag. */
  dropped(): void
  /** The drag was broken off, by a call for example. */
  broken(): void
  tapped(): void
}

/** Less than this is a tap with an unsteady finger. */
const STEADY = 7

export function draggable(element: HTMLElement, moves: Moves): void {
  let finger: number | null = null
  let from = { x: 0, y: 0 }
  let dragged = false

  element.onpointerdown = (event) => {
    if (finger !== null || !moves.allowed()) return
    finger = event.pointerId
    from = { x: event.clientX, y: event.clientY }
    dragged = false
    element.setPointerCapture?.(finger)
    moves.held?.()
  }
  element.onpointermove = (event) => {
    if (event.pointerId !== finger) return
    const [x, y] = [event.clientX - from.x, event.clientY - from.y]
    if (Math.hypot(x, y) > STEADY) dragged = true
    if (dragged) moves.moved(x, y)
  }
  element.onpointerup = (event) => {
    if (event.pointerId !== finger) return
    finger = null
    if (dragged) moves.dropped()
  }
  element.onpointercancel = (event) => {
    if (event.pointerId !== finger) return
    finger = null
    dragged = false
    moves.broken()
  }
  element.onclick = (event) => {
    // The click a browser sends after a drag is no tap; one from the keyboard has no detail.
    if (dragged && event.detail > 0) return
    if (moves.allowed()) moves.tapped()
  }
}
