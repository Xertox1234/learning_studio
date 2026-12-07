export { default as TutorAvatar } from './TutorAvatar'
export type { GestureRequest } from './TutorAvatarCanvas'
export { GESTURES, type Framing, type Gesture } from './avatarMachine'
export { EXPRESSIONS, type Expression } from './faces'
export {
  FIRST_TUTOR_STATE,
  moodFor,
  nextTutorState,
  type TutorCue,
  type TutorMood,
  type TutorState,
} from './tutorMood'
