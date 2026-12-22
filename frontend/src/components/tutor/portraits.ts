import floaterPortraitUrl from '@/assets/tutor/floater-portrait.webp'
import joePortraitUrl from '@/assets/tutor/joe-portrait.webp'
import orbPortraitUrl from '@/assets/tutor/orb-portrait.webp'
import robotPortraitUrl from '@/assets/tutor/robot-portrait.webp'
import shardPortraitUrl from '@/assets/tutor/shard-portrait.webp'
import type { Character } from './characters'

// Pictures only: a page that shows a still portrait imports this file, not
// TutorAvatar, and so leaves three.js alone.

/** Each character's still picture: head to foot, on a transparent ground. */
export const PORTRAITS: Record<Character, string> = {
  robot: robotPortraitUrl,
  floater: floaterPortraitUrl,
  orb: orbPortraitUrl,
  shard: shardPortraitUrl,
  joe: joePortraitUrl,
}
