import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import WagtailLessonPage from './WagtailLessonPage'
import axios from 'axios'
import { api } from '../utils/api'
import { CHAPTER_WORD, SKILLS_HEADING } from '../components/lesson/ChapterIntro'
import { UPGRADE_NOTE } from '../components/step-player/tutorMode'
import { pointsText } from '../utils/points'
import { tourCopy } from '../components/tour/tourCopy'
import { stubDialogs } from '../components/lesson/dialogStub'
import { TUTOR_STORAGE_KEY } from '../components/tutor/useTutorCharacter'

const auth = vi.hoisted(() => ({
  isAuthenticated: true,
  loading: false,
  user: null as null | { can_use_ai?: boolean; lesson_tour_seen?: string[] },
  updateUser: vi.fn(),
}))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost', setTheme: () => {} }) }))
vi.mock('../utils/api', () => ({ api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('axios', async (original) => {
  const actual = await original<typeof import('axios')>()
  return { ...actual, default: { ...actual.default, patch: vi.fn(() => Promise.resolve({ data: {} })) } }
})
vi.mock('../forum/services/authService', () => ({ refreshAccessToken: vi.fn(() => Promise.resolve(false)) }))

stubDialogs()

const LESSON_URL = '/learning/courses/python/lessons/loops/'

const lesson = {
  id: 42, title: 'Loops', slug: 'loops', lesson_number: 2, estimated_duration: '5 minutes',
  intro: '<p>Intro</p>', objectives: [], resources: [],
  content: [{ type: 'text', id: 'intro-text', value: '<p>Read this.</p>' }],
  course: { id: 7, slug: 'python', title: 'Python' },
  navigation: { previous: null, next: null },
}

const ok = (data: unknown) => ({ data, status: 200, statusText: 'OK' })

const POINTS = { earned: 6, possible: 10 }
const POSITION_URL = `${LESSON_URL}position/`
const NO_POSITION = { card_index: null, card_key: null }

const show = async ({
  completed = false,
  content = lesson.content as unknown[],
  position = NO_POSITION as unknown,
  cardPoints = {} as Record<string, number>,
  extra = {} as Record<string, unknown>,
  voice = null as unknown,
  practiceCards = [] as unknown[],
} = {}) => {
  vi.mocked(api.get).mockImplementation(async (url: string) => {
    if (url === LESSON_URL) return ok({ ...lesson, content, ...extra })
    if (url === POSITION_URL) return ok(position)
    if (url.startsWith(`${LESSON_URL}voice/`)) return ok(voice)
    if (url === '/learning/practice/') return ok({ cards: practiceCards })
    return ok({
      completed,
      completed_at: completed ? '2026-12-05T10:00:00Z' : null,
      points: completed ? POINTS : null,
      card_points: cardPoints,
    })
  })
  vi.mocked(api.post).mockResolvedValue(ok({ completed: true, points: POINTS }))
  vi.mocked(api.put).mockResolvedValue(ok(null))
  vi.mocked(api.delete).mockResolvedValue({ data: null, status: 204, statusText: 'No Content' })
  render(
    <MemoryRouter initialEntries={['/courses/python/lessons/loops']}>
      <Routes>
        <Route path="/courses/:courseSlug/lessons/:lessonSlug" element={<WagtailLessonPage />} />
      </Routes>
    </MemoryRouter>
  )
  await screen.findByRole('heading', { name: (extra.title as string | undefined) ?? 'Loops' })
  // The step player appears once the card to open at is known.
  await screen.findByRole('progressbar', { name: 'Lesson progress' })
}

// Past the opening card, then past the lesson's one reading card.
const finish = () => {
  fireEvent.click(screen.getByRole('button', { name: /start/i }))
  fireEvent.click(screen.getByRole('button', { name: /continue/i }))
}

describe('WagtailLessonPage', () => {
  afterEach(() => {
    vi.clearAllMocks()
    auth.isAuthenticated = true
    auth.user = null
    window.localStorage.clear()
  })

  it('links resources and videos only to safe URLs', async () => {
    const resource = (title: string, url: string) => ({ title, url, description: '', type: 'article' })
    const video = (title: string, video_url: string) => ({ type: 'video', id: title, value: { title, video_url, description: '' } })
    await show({
      content: [video('Good clip', 'https://example.com/clip'), video('Bad clip', 'data:text/html,x')],
      extra: { resources: [resource('Good page', 'https://example.com/page'), resource('Bad page', 'data:text/html,x')] },
    })
    fireEvent.click(screen.getByRole('button', { name: /start/i }))
    expect(screen.getByText('Bad clip')).toBeTruthy()
    const videos = screen.getAllByRole('link', { name: /watch video/i })
    expect(videos.map((link) => link.getAttribute('href'))).toEqual(['https://example.com/clip'])
    fireEvent.click(screen.getByRole('button', { name: /continue/i }))
    expect((await screen.findByRole('link', { name: 'Good page' })).getAttribute('href')).toBe('https://example.com/page')
    expect(screen.getByText('Bad page')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Bad page' })).toBeNull()
  })

  describe('saving first answers', () => {
    const quiz = { type: 'quiz', id: 'quiz-1', value: { question: 'Which?', options: ['a', 'b'], correct_answer: 1 } }
    const answer = async () => {
      await show({ content: [quiz] })
      fireEvent.click(screen.getByRole('button', { name: /start/i }))
      fireEvent.click(screen.getByRole('radio', { name: 'a' }))
      fireEvent.click(screen.getByRole('button', { name: /check/i }))
    }

    it('sends a signed-in learner\u2019s first try', async () => {
      await answer()
      expect(vi.mocked(api.post).mock.calls).toEqual([
        [`${LESSON_URL}answers/`, { card_key: 'quiz-1', correct: false, hinted: false }],
      ])
    })

    it('sends nothing for a visitor', async () => {
      auth.isAuthenticated = false
      await answer()
      expect(api.post).not.toHaveBeenCalled()
    })
  })

  describe('the tutor who talks', () => {
    const asked = () => vi.mocked(api.get).mock.calls.some(([url]) => url.startsWith(`${LESSON_URL}voice/`))
    const column = (name = 'Alto') => screen.queryByRole('complementary', { name: `${name}, your tutor` })
    const begin = () => fireEvent.click(screen.getByRole('button', { name: /start/i }))

    it('stands beside the card in a lesson with a voice', async () => {
      const line = { card: 'intro-text', when: 'opens', text: 'Hello there', marks: [], audio: '/a.mp3', starts: [], duration: 1, mouth: [] }
      vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
      vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue()
      await show({ extra: { talking_tutors: ['robot'] }, voice: { lines: [line], shared: [] } })
      begin()
      expect((await screen.findByText('Hello there')).closest('aside')).toBe(column())
    })

    it('is Joe with his own lines when the learner picked him, and nobody where he has none', async () => {
      const line = { card: 'intro-text', when: 'opens', text: 'No rush', marks: [], audio: '/j.mp3', starts: [], duration: 1, mouth: [] }
      vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
      vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue()
      window.localStorage.setItem(TUTOR_STORAGE_KEY, 'joe')
      await show({ extra: { talking_tutors: ['joe', 'robot'] }, voice: { lines: [line], shared: [] } })
      begin()
      expect((await screen.findByText('No rush')).closest('aside')).toBe(column('Joe'))
      expect(vi.mocked(api.get)).toHaveBeenCalledWith(`${LESSON_URL}voice/?tutor=joe`)
      cleanup()
      vi.mocked(api.get).mockClear()
      await show({ extra: { talking_tutors: ['robot'] } })
      begin()
      expect(asked()).toBe(false)
      expect(column('Joe')).toBeNull()
    })

    it('stays in the footer when his lines do not come', async () => {
      await show({ extra: { talking_tutors: ['robot'] }, voice: {} })
      begin()
      await waitFor(() => expect(column()).toBeNull())
      expect(asked()).toBe(true)
    })

    it('is not asked for lines without a voice, or when another tutor is chosen', async () => {
      await show()
      begin()
      expect(asked()).toBe(false)
      cleanup()
      window.localStorage.setItem(TUTOR_STORAGE_KEY, 'orb')
      await show({ extra: { talking_tutors: ['robot'] } })
      begin()
      expect(asked()).toBe(false)
      expect(column()).toBeNull()
    })
  })

  it('records the lesson when a learner reaches the end', async () => {
    await show()
    await waitFor(() =>
      expect(vi.mocked(api.get).mock.calls.map(([url]) => url).sort()).toEqual(
        [LESSON_URL, `${LESSON_URL}progress/`, POSITION_URL].sort()
      )
    )
    expect(screen.queryByText('Completed')).toBeNull()

    finish()

    await waitFor(() => expect(api.post).toHaveBeenCalledWith(`${LESSON_URL}complete/`))
    expect(await screen.findByText('You earned 6 of 10 points.')).toBeTruthy()
    expect(await screen.findByText('Completed')).toBeTruthy()
  })

  it('does not record or trap a learner in a lesson with a broken card', async () => {
    await show({
      content: [
        ...lesson.content,
        {
          type: 'quiz',
          id: 'broken-quiz',
          value: { question: 'Which keyword?', options: ['for'], correct_answer: 5, explanation: '' },
        },
      ],
    })

    fireEvent.click(screen.getByRole('button', { name: /start/i }))
    fireEvent.click(screen.getByRole('button', { name: /continue/i }))
    expect(screen.getByText(/this quiz can't be shown/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /continue/i }))

    expect(await screen.findByRole('heading', { name: 'Lesson not complete' })).toBeTruthy()
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith(POSITION_URL))
    expect(api.post).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Restart lesson' }))
    fireEvent.click(screen.getByRole('button', { name: /start/i }))
    expect(api.delete).toHaveBeenCalledTimes(1)
  })

  it('says when the progress could not be saved, and saves it on retry', async () => {
    await show()
    vi.mocked(api.post).mockRejectedValueOnce(new Error('Network Error'))
    finish()

    const retry = await screen.findByRole('button', { name: 'Try again' })
    expect(screen.getByText(/couldn't save your progress/i)).toBeTruthy()
    fireEvent.click(retry)

    expect(await screen.findByText('Completed')).toBeTruthy()
    expect(api.post).toHaveBeenCalledTimes(2)
    expect(screen.queryByText(/couldn't save your progress/i)).toBeNull()
  })

  it('shows a lesson the learner finished before as completed', async () => {
    await show({ completed: true })
    expect(await screen.findByText('Completed, 6 of 10 points')).toBeTruthy()
  })

  it('gives bare points in a free course, on the finished screen and on a return', async () => {
    await show({ completed: true, extra: { course_is_free: true } })
    const earned = pointsText(POINTS, true)
    expect(await screen.findByText(`Completed, ${earned}`)).toBeTruthy()

    finish()

    expect(await screen.findByText(`You earned ${earned}.`)).toBeTruthy()
    expect(screen.queryByText(/6 of 10/)).toBeNull()
  })

  it('tells the tutor chat what a card is worth after an earlier visit', async () => {
    const quiz = {
      type: 'quiz',
      id: 'quiz-1',
      value: { question: 'Which keyword?', options: ['for', 'def'], correct_answer: 0, explanation: '' },
    }
    await show({ content: [quiz], cardPoints: { 'quiz-1': 6 } })
    fireEvent.click(screen.getByRole('button', { name: /start/i }))
    fireEvent.click(await screen.findByRole('button', { name: 'Ask the tutor' }))
    expect(await screen.findByText('This card is now worth 6 of 10 points.')).toBeTruthy()
  })

  describe('tutor mode', () => {
    // In hint mode the trigger is named "Hints".
    const openTutor = () => {
      fireEvent.click(screen.getByRole('button', { name: /start/i }))
      fireEvent.click(screen.getByRole('button', { name: /^(Ask the tutor|Hints)$/ }))
    }
    // A card with hints of its own, so hint mode offers its button.
    const exercise = {
      type: 'interactive_exercise',
      id: 'x-1',
      value: { title: 'Try it', instructions: '<p>Go</p>', hints: ['Use range'] },
    }

    it('gives the hints, with no upgrade note, on a free course', async () => {
      auth.user = { can_use_ai: true }
      await show({ content: [exercise], extra: { course_is_free: true } })
      openTutor()
      const panel = await screen.findByRole('dialog', { name: 'Hints' })
      expect(screen.getByRole('button', { name: 'Show a hint' })).toBeTruthy()
      expect(panel.textContent).not.toContain(UPGRADE_NOTE)
    })

    it('gives the hints and the upgrade note when AI help has ended', async () => {
      auth.user = { can_use_ai: false }
      await show({ extra: { course_is_free: false } })
      openTutor()
      const panel = await screen.findByRole('dialog', { name: 'Hints' })
      expect(panel.textContent).toContain(UPGRADE_NOTE)
    })

    it('gives the AI tutor to a learner who has it on a paid course', async () => {
      auth.user = { can_use_ai: true }
      await show({ extra: { course_is_free: false } })
      openTutor()
      expect(await screen.findByRole('dialog', { name: 'Tutor chat' })).toBeTruthy()
      expect(screen.getByRole('textbox', { name: 'Your question' })).toBeTruthy()
    })
  })

  it('reads and records no progress for a visitor', async () => {
    auth.isAuthenticated = false
    await show()
    finish()
    await screen.findByText('Lesson complete')

    expect(vi.mocked(api.get).mock.calls.map(([url]) => url)).toEqual([LESSON_URL])
    expect(api.post).not.toHaveBeenCalled()
    expect(screen.queryByText('Completed')).toBeNull()
    const signIn = screen.getByRole('link', { name: /sign in/i })
    expect(signIn.getAttribute('href')).toBe('/login')
    expect(screen.getByText(/to save your progress/i)).toBeTruthy()
  })
  describe('resuming where the learner left off', () => {
    const content = [
      { type: 'text', id: 'one', value: '<p>Card one.</p>' },
      { type: 'heading', id: 'two', value: 'Card two' },
      { type: 'text', id: 'two-body', value: '<p>Second card.</p>' },
      { type: 'heading', id: 'three', value: 'Card three' },
    ]
    // The bar counts the opening card too, so lesson card N is step N + 1.
    const at = () => screen.getByRole('progressbar', { name: 'Lesson progress' }).getAttribute('aria-valuenow')

    it('opens a signed-in learner at the card saved on their account, and saves the next one', async () => {
      await show({ content, position: { card_index: 1, card_key: 'two' } })
      expect(at()).toBe('2')
      expect(screen.getByRole('button', { name: 'Leave the lesson. Your progress is saved' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: /continue/i }))
      await waitFor(() => expect(api.put).toHaveBeenCalledWith(POSITION_URL, { card_index: 2, card_key: 'three' }))
    })

    it('starts over when the saved card is no longer in the lesson', async () => {
      await show({ content, position: { card_index: 2, card_key: 'removed' } })
      expect(at()).toBe('0')
    })

    it('opens a visitor at the card saved in this browser, and saves the next one there', async () => {
      auth.isAuthenticated = false
      window.localStorage.setItem('lessonPositions', JSON.stringify({ 42: { card_index: 1, card_key: 'two' } }))
      await show({ content })
      expect(at()).toBe('2')
      expect(screen.getByRole('button', { name: 'Leave the lesson. Your progress is saved' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: /continue/i }))
      expect(JSON.parse(window.localStorage.getItem('lessonPositions') ?? '{}')).toEqual({
        42: { card_index: 2, card_key: 'three' },
      })
      expect(api.put).not.toHaveBeenCalled()
    })

    it('forgets a signed-in position only once the lesson is recorded as complete', async () => {
      await show()
      vi.mocked(api.post).mockRejectedValueOnce(new Error('Network Error'))
      finish()
      await screen.findByRole('button', { name: 'Try again' })
      expect(api.delete).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      await screen.findByText('Completed')
      await waitFor(() => expect(api.delete).toHaveBeenCalledWith(POSITION_URL))
    })

    it('says progress is not saved when the account position cannot be read', async () => {
      vi.mocked(api.get).mockImplementation(async (url: string) => {
        if (url === LESSON_URL) return ok(lesson)
        if (url === POSITION_URL) throw new Error('HTTP error! status: 500')
        return ok({ completed: false, completed_at: null })
      })
      render(
        <MemoryRouter initialEntries={['/courses/python/lessons/loops']}>
          <Routes>
            <Route path="/courses/:courseSlug/lessons/:lessonSlug" element={<WagtailLessonPage />} />
          </Routes>
        </MemoryRouter>
      )
      await screen.findByRole('progressbar', { name: 'Lesson progress' })
      expect(screen.getByRole('button', { name: 'Leave the lesson' })).toBeTruthy()
    })

    it('forgets a visitor position when the lesson is finished', async () => {
      auth.isAuthenticated = false
      window.localStorage.setItem('lessonPositions', JSON.stringify({ 42: { card_index: 0, card_key: 'one' } }))
      await show()
      finish()
      await screen.findByText('Lesson complete')
      expect(window.localStorage.getItem('lessonPositions')).toBeNull()
    })
  })

  describe('chapters', () => {
    const chapter = (over: Record<string, unknown> = {}) => ({
      title: 'Forms', number: 2, is_quiz: false, is_last: false, is_first: false,
      description: 'Collect what a visitor types.',
      skills: [{ slug: 'label-an-input', name: 'Label an input' }],
      ...over,
    })
    const nextLesson = { slug: 'tables', title: 'Tables' }

    it('shows the chapter label', async () => {
      await show({ extra: { chapter: chapter() } })
      const label = screen.getByText('Chapter 2 · Forms')
      const title = screen.getByText('Loops', { selector: 'p' })
      expect(label.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('opens a chapter’s first lesson with what the chapter covers', async () => {
      await show({ extra: { chapter: chapter({ is_first: true }) } })
      expect(screen.getByRole('heading', { level: 2, name: 'Forms' })).toBeTruthy()
      expect(screen.getByText(`${CHAPTER_WORD} 2`)).toBeTruthy()
      expect(screen.getByText('Collect what a visitor types.')).toBeTruthy()
      expect(screen.getByRole('heading', { level: 3, name: SKILLS_HEADING })).toBeTruthy()
      expect(screen.getByRole('list').textContent).toBe('Label an input')
      // The page's own heading stays the only first-level one.
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)

      fireEvent.click(screen.getByRole('button', { name: /continue/i }))
      expect(screen.queryByRole('heading', { name: 'Forms' })).toBeNull()
      expect(screen.getByRole('button', { name: /start/i })).toBeTruthy()
    })

    it('shows no chapter card on a later lesson of the chapter', async () => {
      await show({ extra: { chapter: chapter() } })
      expect(screen.queryByRole('heading', { name: 'Forms' })).toBeNull()
      expect(screen.getByRole('button', { name: /start/i })).toBeTruthy()
    })

    it('leaves out the skills and the description when the chapter has none', async () => {
      await show({ extra: { chapter: chapter({ is_first: true, skills: [], description: '' }) } })
      const card = screen.getByRole('heading', { level: 2, name: 'Forms' }).parentElement as HTMLElement
      expect(screen.queryByRole('heading', { name: SKILLS_HEADING })).toBeNull()
      expect(screen.queryByRole('list')).toBeNull()
      expect(card.querySelectorAll('p')).toHaveLength(1)
    })

    it('draws the description as text, not as HTML', async () => {
      const description = 'Use <label> with <input>.'
      await show({ extra: { chapter: chapter({ is_first: true, description }) } })
      expect(screen.getByText(description)).toBeTruthy()
    })

    it('finishing a chapter quiz opens the chapter screen', async () => {
      await show({
        extra: { chapter: chapter({ is_quiz: true }), navigation: { previous: null, next: nextLesson } },
      })
      finish()
      const dialog = await screen.findByRole('dialog', { name: 'Chapter 2 complete: Forms' }, { timeout: 3000 })
      expect(dialog.textContent).toContain('Label an input')
      expect(screen.getByRole('link', { name: 'Next chapter' }).getAttribute('href')).toBe(
        '/courses/python/lessons/tables'
      )
      expect(screen.queryByText(/Course Complete!/)).toBeNull()
    })

    it('the chapter screen offers practice only when something is due', async () => {
      const extra = { chapter: chapter({ is_quiz: true }), navigation: { previous: null, next: nextLesson } }
      await show({ extra, practiceCards: [{ id: '1' }] })
      finish()
      const offer = await screen.findByRole('link', { name: 'Practise first' }, { timeout: 3000 })
      expect(offer.getAttribute('href')).toBe('/practice?course=python')
      expect(api.get).toHaveBeenCalledWith('/learning/practice/', { params: { course: 'python' } })
      cleanup()

      await show({ extra })
      finish()
      await screen.findByRole('link', { name: 'Next chapter' }, { timeout: 3000 })
      expect(screen.queryByRole('link', { name: 'Practise first' })).toBeNull()
    })

    it('finishing the last chapter quiz shows course complete', async () => {
      await show({ extra: { chapter: chapter({ is_quiz: true, is_last: true }) } })
      finish()
      expect(await screen.findByRole('heading', { name: /Course Complete!/ }, { timeout: 3000 })).toBeTruthy()
      expect(screen.getByText(/completed the Python course/)).toBeTruthy()
      expect(screen.queryByText(/Interactive Python Fundamentals/)).toBeNull()
      expect(screen.queryByRole('dialog', { name: /Chapter 2 complete/ })).toBeNull()
    })

    describe('with a film', () => {
      const film = { title: 'One long table', src: '/m/a.mp4', poster: '/m/a.jpg', captions: '/m/a.vtt', transcript: [] }
      beforeEach(() => void vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue())
      afterEach(() => void vi.restoreAllMocks())

      it('plays it from the chapter screen, then brings that screen back', async () => {
        await show({
          extra: { chapter: chapter({ is_quiz: true, end_video: film }), navigation: { previous: null, next: nextLesson } },
        })
        finish()
        fireEvent.click(await screen.findByRole('button', { name: 'Watch the film' }, { timeout: 3000 }))
        expect(screen.getAllByRole('dialog')).toHaveLength(1)
        expect(screen.getByRole('dialog', { name: 'One long table' })).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: 'Close the film' }))
        expect(screen.getByRole('dialog', { name: 'Chapter 2 complete: Forms' })).toBeTruthy()
        expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Next chapter' }))
      })

      it('offers it on the course complete screen too', async () => {
        await show({ extra: { chapter: chapter({ is_quiz: true, is_last: true, end_video: film }) } })
        finish()
        fireEvent.click(await screen.findByRole('button', { name: 'Watch the film' }, { timeout: 3000 }))
        expect(screen.getByRole('dialog', { name: 'One long table' })).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: 'Close the film' }))
        expect(screen.getByRole('heading', { name: /Course Complete!/ })).toBeTruthy()
      })
    })

    it('a lesson titled Final Assessment in a course without chapters shows no end screen', async () => {
      const quiz = {
        type: 'quiz',
        id: 'quiz-1',
        value: { question: 'Which keyword?', options: ['for', 'def'], correct_answer: 0, explanation: '' },
      }
      await show({ content: [...lesson.content, quiz], extra: { title: 'Final Assessment', chapter: null } })
      fireEvent.click(screen.getByRole('button', { name: /start/i }))
      fireEvent.click(screen.getByRole('button', { name: /continue/i }))
      fireEvent.click(screen.getByRole('radio', { name: /for/ }))
      fireEvent.click(screen.getByRole('button', { name: /check/i }))
      fireEvent.click(await screen.findByRole('button', { name: /continue/i }))
      await waitFor(() => expect(api.post).toHaveBeenCalledWith(`${LESSON_URL}complete/`))
      await new Promise((resolve) => setTimeout(resolve, 1200))
      expect(screen.queryByText(/Course Complete!/)).toBeNull()
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })

  describe('the welcome', () => {
    const LOOPS = '/courses/python/lessons/loops'
    const next = { ...lesson, title: 'Lists', slug: 'lists' }

    function Welcome() {
      const navigate = useNavigate()
      return <button onClick={() => navigate(-1)}>the welcome</button>
    }

    const open = (state?: unknown) => {
      vi.mocked(api.get).mockImplementation(async (url: string) => {
        if (url === LESSON_URL) {
          return ok({ ...lesson, welcome_due: true, navigation: { previous: null, next } })
        }
        if (url === '/learning/courses/python/lessons/lists/') return ok({ ...next, welcome_due: false })
        if (url.endsWith('position/')) return ok(NO_POSITION)
        return ok({ completed: false, completed_at: null })
      })
      vi.mocked(api.post).mockResolvedValue(ok({ completed: true }))
      vi.mocked(api.delete).mockResolvedValue({ data: null, status: 204, statusText: 'No Content' })
      render(
        <MemoryRouter initialEntries={['/before', { pathname: LOOPS, state }]}>
          <Routes>
            <Route path="/before" element={<p>the page before</p>} />
            <Route path="/courses/:courseSlug/welcome" element={<Welcome />} />
            <Route path="/courses/:courseSlug/lessons/:lessonSlug" element={<WagtailLessonPage />} />
          </Routes>
        </MemoryRouter>
      )
    }

    it('takes the place of the lesson for a learner who is due it', async () => {
      open()
      fireEvent.click(await screen.findByRole('button', { name: 'the welcome' }))
      expect(await screen.findByText('the page before')).toBeTruthy()
    })

    it('does not come back for a learner who has just left it, here or on the next lesson', async () => {
      open({ fromWelcome: true })
      expect(await screen.findByRole('heading', { name: 'Loops' })).toBeTruthy()
      await screen.findByRole('progressbar', { name: 'Lesson progress' })
      finish()
      // The first lesson's reply still says the welcome is due while the next lesson loads.
      fireEvent.click(await screen.findByRole('link', { name: /Lists/ }))
      expect(await screen.findByRole('heading', { name: 'Lists' })).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'the welcome' })).toBeNull()
    })
  })

  describe('callouts', () => {
    const callout = (type: string) => ({
      type: 'callout',
      id: `callout-${type}`,
      value: { type, title: `The ${type} title`, text: `<p>The ${type} text.</p>` },
    })
    const showCallouts = async (types: string[]) => {
      await show({ content: types.map(callout) })
      fireEvent.click(screen.getByRole('button', { name: /start/i }))
    }
    const box = (type: string) =>
      screen.getByRole('heading', { name: `The ${type} title` }).closest('.border') as HTMLElement
    const icon = (type: string) => box(type).querySelector('svg') as SVGElement

    const LOOKS = {
      info: ['Info', 'border-accent', 'text-accent'],
      tip: ['Tip', 'border-accent', 'text-accent'],
      warning: ['Warning', 'border-danger', 'text-danger'],
      danger: ['Danger', 'border-danger', 'text-danger'],
    }
    const types = Object.keys(LOOKS)

    it('gives each type its ring and icon colour, and never a red fill', async () => {
      await showCallouts(types)
      for (const [type, [, ring, colour]] of Object.entries(LOOKS)) {
        expect(box(type).classList.contains(ring), type).toBe(true)
        expect(icon(type).classList.contains(colour), type).toBe(true)
        expect(box(type).className, type).not.toContain('bg-danger')
      }
    })

    it('says its type to screen readers, with or without a title', async () => {
      await show({
        content: [...types.map(callout), { type: 'callout', id: 'bare', value: { type: 'danger', text: '<p>Bare.</p>' } }],
      })
      fireEvent.click(screen.getByRole('button', { name: /start/i }))
      for (const [type, [label]] of Object.entries(LOOKS)) {
        expect(box(type).querySelector('.sr-only')?.textContent, type).toBe(label)
      }
      const bare = screen.getByText('Bare.').closest('.border') as HTMLElement
      expect(bare.querySelector('.sr-only')?.textContent).toBe('Danger')
    })

    it('gives each type its own icon, hidden from screen readers', async () => {
      await showCallouts(types)
      expect(new Set(types.map((type) => icon(type).innerHTML)).size).toBe(types.length)
      for (const type of types) expect(icon(type).getAttribute('aria-hidden'), type).toBe('true')
    })

    it('has no look for names the editor does not offer', async () => {
      await showCallouts(['info', 'error', 'success'])
      for (const type of ['error', 'success']) {
        expect(box(type).className).toBe(box('info').className)
        expect(icon(type).innerHTML).toBe(icon('info').innerHTML)
      }
    })
  })

  it('passes the course and lesson titles to the player header', async () => {
    await show()
    const crumbs = document.querySelector('.sp-crumbs') as HTMLElement
    expect(crumbs.textContent).toContain('Python')
    expect(crumbs.textContent).toContain('Loops')
  })

  it('explains the lesson screen to a learner who has not seen it, and remembers that', async () => {
    auth.user = { lesson_tour_seen: [] }
    await show()
    const dialog = await screen.findByRole('dialog', { name: tourCopy.dots.title })
    const next = within(dialog).getByRole('button', { name: tourCopy.next })
    await waitFor(() => expect(document.activeElement).toBe(next))
    fireEvent.keyDown(next, { key: 'Escape' })
    expect(axios.patch).toHaveBeenCalledWith('/auth/lesson-tour/', { seen: ['opening'] })
    expect(auth.updateUser).toHaveBeenCalledWith({ lesson_tour_seen: ['opening'] })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('explains the lesson screen in a lesson resumed partway too', async () => {
    auth.user = { lesson_tour_seen: [] }
    const quiz = {
      type: 'quiz', id: 'q', value: { question: 'Which?', options: ['a', 'b'], correct_answer: 0 },
    }
    await show({ content: [quiz, ...lesson.content], position: { card_index: 1, card_key: 'intro-text' } })
    expect(screen.getByText('Read this.')).toBeTruthy()
    expect(await screen.findByRole('dialog', { name: tourCopy.dots.title })).toBeTruthy()
  })

  it('shows no tour to a learner who has seen it, nor when the account does not say', async () => {
    auth.user = { lesson_tour_seen: ['opening', 'question', 'puzzle'] }
    await show()
    // The pop-up comes just after the card.
    await act(async () => {})
    expect(screen.queryByRole('dialog')).toBeNull()
    cleanup()
    auth.user = {}
    await show()
    // The pop-up comes just after the card.
    await act(async () => {})
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  describe('moving on before a lesson has loaded', () => {
    const LISTS_URL = '/learning/courses/python/lessons/lists/'
    type Reply = { answer: (value: ReturnType<typeof ok>) => void; refuse: (reason: Error) => void }

    /** Asks for Loops, then for Lists, with neither answered yet. */
    const moveOn = async () => {
      const replies: Record<string, Reply> = {}
      vi.mocked(api.get).mockImplementation((url: string) => {
        if (url === LESSON_URL || url === LISTS_URL) {
          return new Promise((answer, refuse) => (replies[url] = { answer, refuse }))
        }
        return Promise.resolve(ok(url.endsWith('position/') ? NO_POSITION : { completed: false, completed_at: null }))
      })
      function ToLists() {
        const navigate = useNavigate()
        return <button onClick={() => navigate('/courses/python/lessons/lists')}>to lists</button>
      }
      render(
        <MemoryRouter initialEntries={['/courses/python/lessons/loops']}>
          <ToLists />
          <Routes>
            <Route path="/courses/:courseSlug/lessons/:lessonSlug" element={<WagtailLessonPage />} />
          </Routes>
        </MemoryRouter>
      )
      fireEvent.click(screen.getByRole('button', { name: 'to lists' }))
      await waitFor(() => expect(Object.keys(replies)).toEqual([LESSON_URL, LISTS_URL]))
      return { loops: replies[LESSON_URL], lists: replies[LISTS_URL] }
    }
    const lists = { ...lesson, id: 43, slug: 'lists', title: 'Lists' }

    it.each([
      ['answer', ({ answer }: Reply) => answer(ok(lesson))],
      ['failure', ({ refuse }: Reply) => refuse(new Error('Network Error'))],
    ])('drops the late %s of the lesson left behind', async (_name, settle) => {
      const { loops, lists: asked } = await moveOn()
      await act(async () => asked.answer(ok(lists)))
      await act(async () => settle(loops))

      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Lists')
      expect(screen.queryByRole('status', { name: 'Loading lesson' })).toBeNull()
      finish()
      await waitFor(() => expect(api.post).toHaveBeenCalled())
      expect(vi.mocked(api.post).mock.calls).toEqual([[`${LISTS_URL}complete/`]])
      // Nothing was read or saved for the lesson left behind, beyond asking for it.
      const urls = [api.get, api.put, api.delete].flatMap((call) => vi.mocked(call).mock.calls.map(([url]) => url))
      expect(urls.filter((url) => url.startsWith(LESSON_URL))).toEqual([LESSON_URL])
    })

    it.each([
      ['answer', ({ answer }: Reply) => answer(ok(lesson))],
      ['failure', ({ refuse }: Reply) => refuse(new Error('Network Error'))],
    ])('keeps loading through the first %s while the lesson asked for last is on its way', async (_name, settle) => {
      const { loops, lists: asked } = await moveOn()
      await act(async () => settle(loops))
      expect(screen.getByRole('status', { name: 'Loading lesson' })).toBeTruthy()
      expect(screen.queryByRole('heading')).toBeNull()
      await act(async () => asked.answer(ok(lists)))
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Lists')
    })
  })
})
