/**
 * Every word of the lesson tour, and of the Dashboard's way back to it.
 *
 * `control` is for screen readers only: it names the control a stop points at, by
 * the name the control has in the player. LessonTour.test.tsx checks that they match.
 */
export const tourCopy = {
  next: 'Next',
  done: 'Got it',
  skip: 'Skip the tour',
  count: (current: number, total: number) => `${current} of ${total}`,

  dots: {
    title: 'One dot, one card',
    body: 'A lesson is a few short cards. The dots show how far you have come.',
    control: 'The dots are the progress bar named “Lesson progress”.',
  },
  /** Where the tutor hands out hints. */
  tutorHints: {
    title: 'Stuck on a puzzle?',
    body: 'Press your tutor for a hint.',
    control: 'Your tutor is the button named “Hints”.',
  },
  /** Where the tutor is AI. */
  tutorAi: {
    title: 'Stuck?',
    body: 'Ask your tutor. A question about a quiz or puzzle can take up to 2 points off it.',
    control: 'Your tutor is the button named “Ask the tutor”.',
  },
  leave: {
    title: 'Leave when you like',
    body: 'Your place is saved, so you can carry on later.',
    control: 'To leave, press the button named “Leave the lesson”.',
  },
  question: {
    title: 'Your first question',
    body: 'Choose an answer and press Check. If it is not right, try again.',
  },
  puzzle: {
    title: 'Your first puzzle',
    pieces: 'Tap the pieces in the order they belong.',
    choices: 'Tap the right piece for each gap.',
    typed: 'Type what is missing in each gap.',
  },

  /** On the Dashboard. */
  again: 'Show the lesson tour again',
  againDone: 'The tour will show again in the next lesson you open.',
}
