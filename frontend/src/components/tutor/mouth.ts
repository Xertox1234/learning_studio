import { type Object3D, Quaternion, Vector3 } from 'three'

// Moves a mouth made of a jaw bone and a bone in each corner. Alto and Joe have one.

/** The bones a model needs to talk, as three.js names them: the loader drops the dot from "mouth.L". */
export const MOUTH_BONES = ['jaw', 'mouthL', 'mouthR'] as const

/** How far the jaw drops when the mouth is wide open. */
const WIDEST = (24 * Math.PI) / 180
/** How far each corner moves in and forward for a round mouth, as a part of half the mouth's width. */
const CORNER = { inward: 0.268, forward: 0.12 }
/** Seconds to cover two thirds of the way: a mouth cut short closes, and never snaps. */
const EASE_SECONDS = 1 / 45
const SHUT = 0.004

/** How open and how round a mouth is now, 0 to 1 each, or null for whoever asked to decide. */
export type MouthShape = () => readonly [number, number] | null

export interface Mouth {
  /** Moves toward `open` and `round`, 0 to 1 each. Call after the clips have posed the model. */
  update(deltaSeconds: number, open: number, round: number): void
  /** True while the mouth is not shut. */
  readonly open: boolean
}

/** How open a mouth is while the tutor speaks at `level` (0 to 1), `time` seconds in: an uneven babble. */
export function babble(level: number, time: number): number {
  return level * (0.4 + 0.22 * Math.sin(time * 17) + 0.18 * Math.sin(time * 10.3 + 1))
}

/** Call once with the model as it was built, before a clip moves it. No jaw: no mouth. */
export function createMouth(model: Object3D): Mouth | undefined {
  const [jaw, left, right] = MOUTH_BONES.map((name) => model.getObjectByName(name))
  if (!jaw?.parent || !left?.parent || !right?.parent) return undefined
  model.updateMatrixWorld(true)
  const intoHead = left.parent.getWorldQuaternion(new Quaternion()).invert()
  const hinge = new Vector3(1, 0, 0).applyQuaternion(jaw.getWorldQuaternion(new Quaternion()).invert())
  const jawRest = jaw.quaternion.clone()
  // His left corner is on the right as the learner sees him.
  const corners = [left, right].map((bone) => {
    const out = bone.getWorldPosition(new Vector3()).x
    const pull = new Vector3(-out * CORNER.inward, 0, Math.abs(out) * CORNER.forward).applyQuaternion(intoHead)
    return { bone, rest: bone.position.clone(), pull }
  })
  const turn = new Quaternion()
  let open = 0
  let round = 0
  return {
    get open() {
      return open > SHUT || round > SHUT
    },
    update(deltaSeconds, wantOpen, wantRound) {
      const ease = 1 - Math.exp(-Math.max(0, deltaSeconds) / EASE_SECONDS)
      open += (wantOpen - open) * ease
      round += (wantRound - round) * ease
      jaw.quaternion.copy(jawRest).multiply(turn.setFromAxisAngle(hinge, open * WIDEST))
      for (const { bone, rest, pull } of corners) bone.position.copy(rest).addScaledVector(pull, round)
    },
  }
}
