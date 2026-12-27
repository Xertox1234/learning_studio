/** Every word of practice outside the lesson player. */
export const practiceCopy = {
  pageTitle: 'Practice',
  loading: 'Choosing your questions',
  error: 'Your practice could not be loaded.',
  tryAgain: 'Try again',
  nothingDue: 'Nothing to practise right now',
  nothingDueBody: 'Your skills come back here when it is time to go over them again.',
  dashboard: 'Back to the dashboard',

  title: 'Practice',
  /** A question takes a little over half a minute. */
  length: (questions: number) =>
    `${questions} ${questions === 1 ? 'question' : 'questions'}, about ${Math.max(1, Math.round(questions * 0.6))} ` +
    `${questions > 2 ? 'minutes' : 'minute'}`,
  covers: 'Skills in this set',
  start: 'Start practice',

  well: 'Went well',
  wellNote: 'These will come back later, to keep them fresh.',
  again: 'Coming back soon',
  againNote: 'You will get another go at these.',

  afterChapter: 'Practise first',
}
