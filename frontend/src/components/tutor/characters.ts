import type { Framing, Gesture } from './avatarMachine'

// The robots the tutor can be drawn as, and what differs between them. No
// three.js and no model files here, so these rules can be tested on their own.

export type Character = 'robot' | 'floater' | 'orb'

export const CHARACTERS: readonly Character[] = ['robot', 'floater', 'orb']

/** The tutor a learner gets until they choose one. */
export const DEFAULT_CHARACTER: Character = 'robot'

export function isCharacter(value: unknown): value is Character {
  return typeof value === 'string' && (CHARACTERS as readonly string[]).includes(value)
}

/** Floater's own gestures, named as art/robot/build_floater.py names his clips. */
export type FloaterGesture = 'wave' | 'think' | 'nod' | 'no' | 'cheer' | 'spin' | 'boost'

/** Every gesture any character has. Each character answers all of them. */
export type AnyGesture = Gesture | FloaterGesture

export interface CameraView {
  /** Where the camera stands and what it looks at, in metres. */
  from: [number, number, number]
  at: [number, number, number]
}

export interface CharacterSpec {
  /** The short name the tutor picker shows. */
  name: string
  /** What a screen reader announces when no label is given. */
  label: string
  /** The gestures this character has clips of its own for. */
  gestures: readonly AnyGesture[]
  /**
   * The clip in the model file for the resting pose and for every gesture.
   * A gesture the character has no clip for borrows its nearest one.
   */
  clips: Record<'idle' | AnyGesture, string>
  views: Record<Framing, CameraView>
  /**
   * Seconds this character takes to ease back to its resting pose before it
   * holds still. 0 for one that stops as it stands.
   */
  settleSeconds: number
}

export const CHARACTER_SPECS: Record<Character, CharacterSpec> = {
  robot: {
    name: 'Robot',
    label: 'Tutor robot',
    gestures: ['wave', 'think', 'point', 'nod', 'happy_hop', 'turn_point_up'],
    clips: {
      idle: 'idle',
      wave: 'wave',
      think: 'think',
      point: 'point',
      nod: 'nod',
      happy_hop: 'happy_hop',
      turn_point_up: 'turn_point_up',
      no: 'think',
      cheer: 'happy_hop',
      spin: 'turn_point_up',
      boost: 'happy_hop',
    },
    views: {
      full: { from: [0.3, 0.5, 2.55], at: [0, 0.43, 0] },
      // Close enough that the face reads when the robot is drawn thumb-sized.
      bust: { from: [0.15, 0.52, 1.5], at: [0, 0.47, 0] },
    },
    settleSeconds: 0,
  },
  floater: {
    name: 'Floater',
    label: 'Floater, the tutor robot',
    gestures: ['wave', 'think', 'nod', 'no', 'cheer', 'spin', 'boost'],
    clips: {
      idle: 'floater_idle',
      wave: 'floater_wave',
      think: 'floater_think',
      nod: 'floater_nod',
      no: 'floater_no',
      cheer: 'floater_cheer',
      spin: 'floater_spin',
      boost: 'floater_boost',
      point: 'floater_nod',
      happy_hop: 'floater_cheer',
      turn_point_up: 'floater_spin',
    },
    // He hovers about the origin, so the camera aims lower than for a robot
    // that stands on the floor. The full view leaves room for his hops.
    views: {
      full: { from: [0.28, 0.05, 2.35], at: [0.02, -0.09, 0] },
      // Far enough back that both arms fit the footer's narrow stand.
      bust: { from: [0.16, 0.05, 1.75], at: [0.035, -0.02, 0] },
    },
    // He hovers, so stopped as he stands he would hang at any height.
    settleSeconds: 0.4,
  },
  // Orb comes from the character workshop (~/projects/tripo-models). His file
  // has the seven standard clips under their own names, and his extras keep
  // an orb_ prefix.
  orb: {
    name: 'Orb',
    label: 'Orb, the tutor robot',
    gestures: ['wave', 'think', 'point', 'nod', 'happy_hop', 'turn_point_up', 'no', 'cheer', 'spin', 'boost'],
    clips: {
      idle: 'idle',
      wave: 'wave',
      think: 'think',
      point: 'point',
      nod: 'nod',
      happy_hop: 'happy_hop',
      turn_point_up: 'turn_point_up',
      no: 'orb_no',
      cheer: 'orb_cheer',
      spin: 'orb_spin',
      boost: 'orb_hop',
    },
    // He stands about a metre tall like the robot, but most of him is helmet,
    // so the bust view aims higher.
    views: {
      full: { from: [0.3, 0.5, 2.55], at: [0, 0.45, 0] },
      bust: { from: [0.15, 0.7, 1.5], at: [0, 0.66, 0] },
    },
    settleSeconds: 0,
  },
}

/** Only the resting clip repeats; a gesture plays once and hands back to it. */
export function clipLoops(spec: CharacterSpec, clipName: string): boolean {
  return clipName === spec.clips.idle
}
