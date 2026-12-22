/**
 * Points in words. In a free course nothing is taken off, so points only say
 * "finished": they are given bare, never against what was possible.
 */
export function pointsText(points: { earned: number; possible: number }, isFree: boolean): string {
  if (!isFree) return `${points.earned} of ${points.possible} points`
  return `${points.earned} ${points.earned === 1 ? 'point' : 'points'}`
}
