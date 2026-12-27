import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import DashboardPage from './DashboardPage'
import { api } from '../utils/api'
import { dashboardCopy as copy } from '../components/dashboard/dashboardCopy'
import type { MyCourse } from '../components/dashboard/CourseProgress'
import { practiceCopy } from '../components/practice/practiceCopy'
import { PRACTICE_URL } from '../components/practice/practiceSet'
import { pointsText } from '../utils/points'
import { tourCopy } from '../components/tour/tourCopy'

const auth = vi.hoisted(() => ({ user: { username: 'sam_1', first_name: 'Sam', last_name: 'Lee' } }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
const tour = vi.hoisted(() => ({ seen: null as string[] | null, restart: vi.fn() }))
vi.mock('../components/tour/useLessonTour', () => ({ useLessonTour: () => tour }))
vi.mock('../utils/api', () => ({ api: { get: vi.fn() } }))

const html: MyCourse = {
  slug: 'html',
  title: 'HTML',
  is_free: true,
  lessons_done: 3,
  lesson_count: 8,
  points: { earned: 90, possible: 90 },
  next_lesson: { slug: 'lists', title: 'Lists' },
  more_to_come: false,
  chapters: [],
  skills: [],
}

const chapter = (number: number, lessons_done = 0, quiz_done = false, lesson_count = 4) => ({
  number,
  title: `Topic ${number}`,
  lessons_done,
  lesson_count,
  quiz_done,
})

const answer = (courses: MyCourse[]) => ({ data: { courses }, status: 200, statusText: 'OK' })

const show = () => render(<MemoryRouter><DashboardPage /></MemoryRouter>)

const showCourse = async (extra: Partial<MyCourse> = {}) => {
  vi.mocked(api.get).mockResolvedValue(answer([{ ...html, ...extra }]))
  show()
  return within(await screen.findByRole('region', { name: 'HTML' }))
}

const chapterTitles = (panel: ReturnType<typeof within>) =>
  within(panel.getByRole('list', { name: copy.chapters }))
    .getAllByRole('listitem')
    .map((item) => item.textContent?.match(/Topic \d/)?.[0])

const exploreHref = () => screen.getByRole('link', { name: copy.explore }).getAttribute('href')

describe('DashboardPage', () => {
  beforeEach(() => {
    // What a request the test does not mention gets, such as the practice card's: nothing due.
    vi.mocked(api.get).mockReset().mockResolvedValue({ data: { cards: [] }, status: 200, statusText: 'OK' })
    tour.seen = null
    tour.restart.mockReset()
  })

  it('greets the learner and shows how far each course is', async () => {
    const panel = await showCourse()

    expect(api.get).toHaveBeenCalledWith('/learning/my-courses/')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(copy.greeting('Sam'))
    expect(panel.getByRole('heading', { level: 2, name: 'HTML' })).toBeTruthy()
    expect(panel.getByText(/3 of 8/)).toBeTruthy()
    const bar = panel.getByRole('progressbar', { name: copy.progress })
    expect(bar.getAttribute('aria-valuenow')).toBe('3')
    expect(bar.getAttribute('aria-valuemax')).toBe('8')
    // Without its own text, a screen reader turns the bar into a percentage.
    expect(bar.getAttribute('aria-valuetext')).toBe(copy.lessonsDone(3, 8))
    expect(panel.getByText('Lists')).toBeTruthy()
    const next = panel.getByRole('link', { name: `${copy.continue} HTML` })
    expect(next.getAttribute('href')).toBe('/courses/html/lessons/lists')
    expect(exploreHref()).toBe('/courses')
  })

  it('keeps the order the server gave the courses', async () => {
    vi.mocked(api.get).mockResolvedValue(answer([html, { ...html, slug: 'css', title: 'CSS' }]))
    show()
    const headings = await screen.findAllByRole('heading', { level: 2 })
    expect(headings.map((heading) => heading.textContent)).toEqual(['HTML', 'CSS'])
  })

  it('gives bare points in a free course, and points out of the possible in others', async () => {
    const paid = { earned: 84, possible: 90 }
    vi.mocked(api.get).mockResolvedValue(
      answer([html, { ...html, slug: 'css', title: 'CSS', is_free: false, points: paid }])
    )
    show()
    expect(await screen.findByText(pointsText(html.points, true))).toBeTruthy()
    expect(screen.getByText(pointsText(paid, false))).toBeTruthy()
  })

  it('says nothing about points before any are earned', async () => {
    const panel = await showCourse({ lessons_done: 0, points: { earned: 0, possible: 0 } })
    expect(panel.queryByText(/points/)).toBeNull()
  })

  it('leads to the course for a review once every lesson is done', async () => {
    const panel = await showCourse({ lessons_done: 8, next_lesson: null })
    const review = panel.getByRole('link', { name: `${copy.review} HTML` })
    expect(review.getAttribute('href')).toBe('/courses/html')
    expect(panel.getByText(copy.allDone)).toBeTruthy()
  })

  it('says more is on the way once every published lesson of an unfinished course is done', async () => {
    const panel = await showCourse({ lessons_done: 8, next_lesson: null, more_to_come: true })
    expect(panel.getByText('You have finished every lesson so far. More are on the way.')).toBeTruthy()
    expect(panel.queryByText(copy.allDone)).toBeNull()
    expect(panel.getByRole('link', { name: `${copy.review} HTML` })).toBeTruthy()
  })

  it('shows no bar for a course without lessons, only the way to it', async () => {
    const panel = await showCourse({
      lessons_done: 0,
      lesson_count: 0,
      next_lesson: null,
      chapters: [chapter(1, 0, false, 0)],
    })
    expect(panel.queryByRole('progressbar')).toBeNull()
    expect(panel.queryByRole('list')).toBeNull()
    expect(panel.getByText(copy.noLessons)).toBeTruthy()
    const link = panel.getByRole('link', { name: `${copy.openCourse} HTML` })
    expect(link.getAttribute('href')).toBe('/courses/html')
  })

  it('says how far each chapter is, a finished quiz in words', async () => {
    const panel = await showCourse({ chapters: [chapter(1, 4, true), chapter(2, 1), chapter(3)] })
    const [first, second, third] = panel.getAllByRole('listitem')
    expect(within(first).getByText(copy.chapterDone(4, 4, true))).toBeTruthy()
    expect(within(second).getByText(copy.chapterDone(1, 4, false))).toBeTruthy()
    expect(within(third).getByText(copy.notStarted)).toBeTruthy()
    // Three chapters fit, so there is nothing to unfold.
    expect(panel.queryByRole('button')).toBeNull()
  })

  it('does not call a chapter without lessons "not started"', async () => {
    const panel = await showCourse({ chapters: [chapter(1, 3), chapter(2, 0, false, 0)] })
    expect(within(panel.getAllByRole('listitem')[1]).getByText(copy.noLessons)).toBeTruthy()
  })

  it('shows the chapter with the next lesson and its neighbours, and the rest on request', async () => {
    const chapters = [chapter(1, 4, true), chapter(2, 4, true), chapter(3, 1), chapter(4), chapter(5)]
    const panel = await showCourse({ chapters })
    expect(chapterTitles(panel)).toEqual(['Topic 2', 'Topic 3', 'Topic 4'])

    const toggle = panel.getByRole('button', { name: `${copy.showAllChapters(5)} HTML` })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(toggle.textContent).toBe(copy.showFewerChapters)
    expect(chapterTitles(panel)).toHaveLength(5)

    fireEvent.click(toggle)
    expect(chapterTitles(panel)).toHaveLength(3)
  })

  it("names each course's chapters button with its course", async () => {
    const chapters = [chapter(1), chapter(2), chapter(3), chapter(4)]
    vi.mocked(api.get).mockResolvedValue(
      answer([{ ...html, chapters }, { ...html, slug: 'css', title: 'CSS', chapters }])
    )
    show()
    const label = copy.showAllChapters(4)
    const toggle = await screen.findByRole('button', { name: `${label} HTML` })
    expect(screen.getByRole('button', { name: `${label} CSS` })).toBeTruthy()

    fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: `${copy.showFewerChapters} HTML` })).toBe(toggle)
  })

  it.each([
    ['the first chapter is next', [chapter(1), chapter(2), chapter(3), chapter(4)], ['Topic 1', 'Topic 2', 'Topic 3']],
    [
      'the last chapter is next',
      [chapter(1, 4), chapter(2, 4), chapter(3, 4), chapter(4)],
      ['Topic 2', 'Topic 3', 'Topic 4'],
    ],
    [
      'all is done and later chapters have no lessons',
      [chapter(1, 4), chapter(2, 4), chapter(3, 0, false, 0), chapter(4, 0, false, 0), chapter(5, 0, false, 0)],
      ['Topic 1', 'Topic 2', 'Topic 3'],
    ],
  ])('shows three chapters when %s', async (_when, chapters, titles) => {
    expect(chapterTitles(await showCourse({ chapters }))).toEqual(titles)
  })

  it('names the skills practised only when there are some', async () => {
    const panel = await showCourse({ skills: ['Paragraphs', 'Headings'] })
    expect(panel.getByRole('heading', { level: 3, name: copy.skills })).toBeTruthy()
    // Said outright: Safari drops a list's meaning when it has no markers.
    for (const list of panel.getAllByRole('list')) expect(list.getAttribute('role')).toBe('list')
    const skills = within(panel.getByRole('list', { name: copy.skills })).getAllByRole('listitem')
    expect(skills.map((skill) => skill.textContent)).toEqual(['Paragraphs', 'Headings'])
  })

  it('leaves the skills heading out when there are none', async () => {
    const panel = await showCourse()
    expect(panel.queryByRole('heading', { name: copy.skills })).toBeNull()
  })

  it('greets a learner with no courses and leads to the course list', async () => {
    vi.mocked(api.get).mockResolvedValue(answer([]))
    show()
    expect(await screen.findByText(copy.noCourses)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(copy.greeting('Sam'))
    expect(exploreHref()).toBe('/courses')
  })

  it('says it is loading, with the way to the courses already there', () => {
    vi.mocked(api.get).mockReturnValue(new Promise(() => {}))
    show()
    expect(screen.getByRole('status').textContent).toBe(copy.loading)
    expect(exploreHref()).toBe('/courses')
  })

  it('says when the courses could not be loaded, and asks again on request', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    onTestFinished(() => logged.mockRestore())
    vi.mocked(api.get).mockRejectedValueOnce(new Error('HTTP error! status: 500'))
    vi.mocked(api.get).mockResolvedValueOnce(answer([html]))
    show()
    expect((await screen.findByRole('alert')).textContent).toBe(copy.error)
    expect(exploreHref()).toBe('/courses')

    fireEvent.click(screen.getByRole('button', { name: copy.tryAgain }))

    // The button is gone, so the keyboard's place moves to the page heading.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 })))
    expect(await screen.findByRole('region', { name: 'HTML' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    const asked = vi.mocked(api.get).mock.calls.filter(([url]) => url === '/learning/my-courses/')
    expect(asked).toHaveLength(2)
  })

  describe('practice', () => {
    const set = {
      set_id: 's',
      course: { id: 7, slug: 'html', title: 'HTML', is_free: true },
      skills: [{ slug: 'links', name: 'Make a link' }],
      cards: ['1', '2', '3', '4', '5'].map((id) => ({ id, type: 'quiz', value: {}, skill: 'links' })),
    }
    const showWith = async (practice: () => Promise<{ data: unknown }>) => {
      vi.mocked(api.get).mockImplementation((url: string) =>
        url === PRACTICE_URL
          ? practice().then(({ data }) => ({ data, status: 200, statusText: 'OK' }))
          : Promise.resolve(answer([html])),
      )
      show()
      await screen.findByRole('region', { name: 'HTML' })
    }

    it('offers a set, with its length and skills', async () => {
      await showWith(() => Promise.resolve({ data: set }))
      const card = within(await screen.findByRole('region', { name: practiceCopy.title }))
      expect(card.getByText(/5 questions, about 3 minutes/)).toBeTruthy()
      expect(card.getByText('Make a link')).toBeTruthy()
      expect(card.getByRole('link', { name: practiceCopy.start }).getAttribute('href')).toBe('/practice?course=html')
    })

    it('shows nothing when nothing is due', async () => {
      await showWith(() => Promise.resolve({ data: { ...set, course: null, skills: [], cards: [] } }))
      expect(screen.queryByRole('region', { name: practiceCopy.title })).toBeNull()
    })

    it('leaves the courses alone when practice could not be loaded', async () => {
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
      onTestFinished(() => logged.mockRestore())
      await showWith(() => Promise.reject(new Error('HTTP error! status: 500')))
      expect(screen.queryByRole('alert')).toBeNull()
      expect(screen.queryByRole('region', { name: practiceCopy.title })).toBeNull()
    })
  })

  it('brings the lesson tour back on request, says so, and keeps the keyboard’s place', async () => {
    tour.seen = ['opening']
    tour.restart.mockImplementation(() => {
      tour.seen = []
    })
    await showCourse()
    const again = screen.getByRole('button', { name: tourCopy.again })
    again.focus()
    fireEvent.click(again)

    expect(tour.restart).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: tourCopy.again })).toBeNull()
    const said = screen.getByRole('status')
    expect(said.textContent).toBe(tourCopy.againDone)
    expect(document.activeElement).toBe(said)
  })

  it.each([['nobody can see a tour', null], ['none of it was seen', []]])(
    'offers no tour when %s',
    async (_, seen) => {
      tour.seen = seen
      await showCourse()
      expect(screen.queryByRole('button', { name: tourCopy.again })).toBeNull()
    },
  )
})
