import type { Framing, Gesture } from './avatarMachine'

// The robots the tutor can be drawn as, and what differs between them. No
// three.js and no model files here, so these rules can be tested on their own.

export type Character = 'robot' | 'floater' | 'orb' | 'shard' | 'joe'

export const CHARACTERS: readonly Character[] = ['robot', 'floater', 'orb', 'shard', 'joe']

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
  /** The gesture for a right answer in a lesson, if not the usual happy_hop. */
  celebration?: AnyGesture
  /**
   * Gestures whose hands leave the bust view. While one plays there, the
   * camera eases back to the full view, then in again before it ends.
   */
  wideGestures?: readonly AnyGesture[]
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
  /** Seconds the face goes on after that, to finish a blink and look at the learner. */
  faceSettleSeconds?: number
}

export const CHARACTER_SPECS: Record<Character, CharacterSpec> = {
  robot: {
    name: 'Alto',
    label: 'Alto, the tutor robot',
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
    // Alto stands a metre tall with his head in the top 30 cm, so both views
    // aim higher than they did for the first, shorter robot. He is also wide:
    // the full view stands back far enough to keep both hands in the frame.
    views: {
      full: { from: [0.34, 0.58, 3.0], at: [0, 0.5, 0] },
      // Close enough that the face reads when the robot is drawn thumb-sized.
      bust: { from: [0.15, 0.84, 1.5], at: [0, 0.8, 0] },
    },
    settleSeconds: 0,
    faceSettleSeconds: 0.3,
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
  // Orb comes from the character workshop (~/projects/tripo-models,
  // characters/orb2): rebuilt to Joe's standard, a chibi robot about a metre
  // tall whose helmet is the top 45 cm. His file has the seven standard clips
  // and his extras no, cheer and spin under their own names; boost borrows
  // happy_hop.
  orb: {
    name: 'Orb',
    label: 'Orb, the tutor robot',
    gestures: ['wave', 'think', 'point', 'nod', 'happy_hop', 'turn_point_up', 'no', 'cheer', 'spin'],
    clips: {
      idle: 'idle',
      wave: 'wave',
      think: 'think',
      point: 'point',
      nod: 'nod',
      happy_hop: 'happy_hop',
      turn_point_up: 'turn_point_up',
      no: 'no',
      cheer: 'cheer',
      spin: 'spin',
      boost: 'happy_hop',
    },
    // Most of him is helmet (its visor centre is 0.76 m up), so the bust
    // view aims at the helmet and the full view at his middle.
    views: {
      full: { from: [0.3, 0.52, 2.6], at: [0, 0.48, 0] },
      bust: { from: [0.15, 0.78, 1.5], at: [0, 0.72, 0] },
    },
    settleSeconds: 0,
  },
  // Shard, a crystal fox, also comes from the character workshop. Her file has
  // the seven standard clips under their own names. Of her extras only
  // tail_swirl has a gesture here; ear_flick, sit_listen and curl_rest are in
  // the file with nothing to ask for them yet.
  shard: {
    name: 'Shard',
    label: 'Shard, the tutor fox',
    gestures: ['wave', 'think', 'point', 'nod', 'happy_hop', 'turn_point_up', 'spin'],
    clips: {
      idle: 'idle',
      wave: 'wave',
      think: 'think',
      point: 'point',
      nod: 'nod',
      happy_hop: 'happy_hop',
      turn_point_up: 'turn_point_up',
      spin: 'tail_swirl',
      no: 'think',
      cheer: 'happy_hop',
      boost: 'happy_hop',
    },
    // She stands on four legs facing the camera, about 0.9 m to her ear tips
    // and 1.2 m from nose to tail, with her head well in front of where a
    // robot's is. The full view stands far enough back that she fits when she
    // turns side on; the bust view aims at her head, not at the origin.
    views: {
      full: { from: [0.33, 0.5, 3.3], at: [0.03, 0.47, 0] },
      bust: { from: [0.15, 0.72, 1.7], at: [0, 0.69, 0.3] },
    },
    settleSeconds: 0,
  },
  // Joe, a gentle-giant robot gorilla, also comes from the character workshop.
  // His file has the seven standard clips under their own names, plus
  // chest_tap, knuckle_lean, shrug and cheer. He is 1.74 m tall and 1.85 m across
  // his hands, nearly twice Alto's size, so both views stand much further
  // back and aim higher: the full view keeps both hands in the 4:5 frame, and
  // the bust view aims at his head, which sits low between high shoulders.
  joe: {
    name: 'Joe',
    label: 'Joe, the tutor gorilla',
    gestures: ['wave', 'think', 'point', 'nod', 'happy_hop', 'turn_point_up', 'cheer'],
    celebration: 'cheer',
    wideGestures: ['cheer'],
    clips: {
      idle: 'idle',
      wave: 'wave',
      think: 'think',
      point: 'point',
      nod: 'nod',
      happy_hop: 'happy_hop',
      turn_point_up: 'turn_point_up',
      cheer: 'cheer',
      no: 'shrug',
      spin: 'turn_point_up',
      boost: 'happy_hop',
    },
    views: {
      full: { from: [0.64, 1.0, 5.9], at: [0, 0.86, 0] },
      bust: { from: [0.2, 1.52, 2.3], at: [0, 1.42, 0.1] },
    },
    // His cheer nearly fills the time he may move: on a slow page he would
    // otherwise stop with his arms up and the camera pulled back.
    settleSeconds: 0.5,
  },
}

/** Only the resting clip repeats; a gesture plays once and hands back to it. */
export function clipLoops(spec: CharacterSpec, clipName: string): boolean {
  return clipName === spec.clips.idle
}
