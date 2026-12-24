/** The app's own words around a course's welcome. The screens' words come from the course. */
export const welcomeCopy = {
  pageTitle: (course: string) => `Welcome to ${course}`,
  loading: 'Loading the welcome…',
  step: (current: number, total: number) => `Screen ${current} of ${total}`,
  next: 'Next',
  back: 'Back',
  skip: (lesson: number) => `Skip to lesson ${lesson}`,
  start: (lesson: number) => `Start lesson ${lesson}`,
  /** On the pressed button, Skip or Start, until the lesson opens. */
  opening: (lesson: number) => `Opening lesson ${lesson}…`,

  errorTitle: 'The welcome could not be opened',
  notFound: 'This course could not be found.',
  error: 'This page could not be loaded.',
  browse: 'See all courses',

  /** The course page's link back to the welcome. */
  howItWorks: 'How this course works',
}
