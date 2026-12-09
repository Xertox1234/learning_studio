/** Shown in the tutor panel (and the site banner) when the learner's free AI help is over. */
export const UPGRADE_NOTE = 'Your free AI help has ended. Subscribe to get the AI tutor back.'

export type TutorMode = 'ai' | 'scripted'

/**
 * Who gets which tutor (apps/users/access.py tutor_mode has the same table).
 * A free course always gets the hints, and never the upgrade note. Otherwise a
 * learner the server says has no AI gets the hints and the note. Not known yet
 * is not "no AI": the server decides each answer's mode anyway.
 */
export function tutorAccess(
  courseIsFree: boolean | undefined,
  canUseAi: boolean | undefined,
): { mode: TutorMode; upgrade: boolean } {
  if (courseIsFree === true) return { mode: 'scripted', upgrade: false }
  if (canUseAi === false) return { mode: 'scripted', upgrade: true }
  return { mode: 'ai', upgrade: false }
}
