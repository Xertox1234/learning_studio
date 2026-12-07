/** How few messages are left before the tutor chat says so. */
const WARN_BELOW = 6

/** The words about today's tutor messages, or '' while there are plenty. */
export function remainingNote(remaining: number | null): string {
  if (remaining === null || remaining >= WARN_BELOW) return ''
  return remaining === 1 ? '1 tutor message left today' : `${remaining} tutor messages left today`
}
