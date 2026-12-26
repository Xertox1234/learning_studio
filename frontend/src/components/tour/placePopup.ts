export interface Size {
  width: number
  height: number
}

/** A box, measured from the viewport's top left corner. */
export interface Rect extends Size {
  top: number
  left: number
}

/** The least space between the pop-up and the edge of the screen. */
export const MARGIN = 8
/** The space between the pop-up and its anchor, where the arrow stands. */
export const GAP = 16

/** Inside the screen; of something too large for it, the start shows. */
const fit = (start: number, size: number, space: number): number =>
  Math.max(MARGIN, Math.min(start, space - size - MARGIN))

/**
 * Where a pop-up goes: below its anchor, else above it, else over it at the
 * bottom of the screen. Always inside the viewport, whatever the anchor's place.
 * `covered` is how much of the screen's top is taken, so not room for "above".
 * `first` 'above' tries that side first, for an anchor with something below it to keep in sight.
 */
export function placePopup(
  anchor: Rect,
  popup: Size,
  viewport: Size,
  covered = 0,
  first: 'above' | 'below' = 'below',
): { top: number; left: number; side: 'above' | 'below' | 'over' } {
  const lowest = viewport.height - popup.height - MARGIN
  const below = anchor.top + anchor.height + GAP
  const above = anchor.top - GAP - popup.height
  const fitsAbove = above >= covered + MARGIN
  const side = fitsAbove && first === 'above' ? 'above' : below <= lowest ? 'below' : fitsAbove ? 'above' : 'over'
  const top = side === 'below' ? below : side === 'above' ? above : lowest
  return {
    top: fit(top, popup.height, viewport.height),
    left: fit(anchor.left + anchor.width / 2 - popup.width / 2, popup.width, viewport.width),
    side,
  }
}
