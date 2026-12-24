/** Every word the Dashboard shows, except points (utils/points.ts). */
export const dashboardCopy = {
  pageTitle: 'Dashboard',
  greeting: (name: string) => `Welcome back, ${name}`,
  intro: 'Here is how you are getting on.',
  noCourses: 'You have not started a course yet. Choose one to begin.',
  loading: 'Loading your courses…',
  error: 'Your courses could not be loaded.',
  tryAgain: 'Try again',
  explore: 'Explore courses',

  progress: 'Lessons done',
  lessonsDone: (done: number, total: number) => `${done} of ${total} lessons done`,
  nextLesson: 'Next lesson',
  continue: 'Continue',
  allDone: 'You have finished every lesson.',
  allDoneSoFar: 'You have finished every lesson so far. More are on the way.',
  review: 'Review course',
  noLessons: 'No lessons yet',
  openCourse: 'See the course',

  chapters: 'Lessons done in each chapter',
  chapterDone: (done: number, total: number, quizDone: boolean) =>
    `${done} of ${total}${quizDone ? ', quiz done' : ''}`,
  notStarted: 'Not started',
  showAllChapters: (count: number) => `Show all ${count} chapters`,
  showFewerChapters: 'Show fewer chapters',
  skills: 'Skills practised',
}
