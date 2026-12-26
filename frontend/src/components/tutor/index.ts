export { default as TutorAvatar } from './TutorAvatar'
export type { GestureRequest, Look } from './TutorAvatarCanvas'
export { GESTURES, type Framing, type Gesture } from './avatarMachine'
export {
  type AnyGesture,
  type Character,
  CHARACTERS,
  CHARACTER_SPECS,
  DEFAULT_CHARACTER,
  isCharacter,
} from './characters'
export { EXPRESSIONS, type Expression } from './faces'
export {
  FIRST_TUTOR_STATE,
  moodFor,
  nextTutorState,
  type TutorCue,
  type TutorMood,
  type TutorState,
} from './tutorMood'
