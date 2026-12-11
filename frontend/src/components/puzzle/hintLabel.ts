/** The next hint's name, given how many are left: the card's Hint button and the hints panel both use it. */
export function hintLabel(left: number): string {
  return left === 1 ? 'Show answer' : `Hint · ${left} left`
}
