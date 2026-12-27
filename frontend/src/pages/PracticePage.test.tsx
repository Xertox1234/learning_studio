import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import PracticePage from './PracticePage'
import { api, apiRequest } from '../utils/api'
import { practiceCopy as copy } from '../components/practice/practiceCopy'

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: { can_use_ai: true } }) }))
vi.mock('../contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'frost' }) }))
vi.mock('../components/tutor/useTutorCharacter', () => ({ useTutorCharacter: () => ['orb', vi.fn()] }))
vi.mock('../utils/api', () => ({ api: { get: vi.fn(), post: vi.fn() }, apiRequest: vi.fn() }))

const quiz = (id: string, skill: string) => ({
  id,
  skill,
  type: 'quiz',
  value: { question: `Question ${id}`, options: ['right', 'wrong'], correct_answer: 0, explanation: '' },
})

const set = {
  set_id: 'set-1',
  course: { id: 7, slug: 'html', title: 'HTML', is_free: false },
  skills: [{ slug: 'links', name: 'Make a link' }, { slug: 'lists', name: 'Make a list' }],
  cards: [quiz('11', 'links'), quiz('12', 'lists')],
}

const ok = (data: unknown) => ({ data, status: 200, statusText: 'OK' })
const answer = (name: string) => {
  fireEvent.click(screen.getByRole('radio', { name }))
  fireEvent.click(screen.getByRole('button', { name: /^Check/ }))
}
const goOn = () => fireEvent.click(screen.getByRole('button', { name: /^Continue/ }))

const show = (path = '/practice?course=html') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/practice" element={<PracticePage />} />
        <Route path="/dashboard" element={<p>the dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  )

describe('PracticePage', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset().mockResolvedValue(ok(set))
    vi.mocked(api.post).mockReset().mockResolvedValue(ok({ saved: true }))
  })

  it('plays the set, saves each first try and says what comes back', async () => {
    show()
    await screen.findByText('Question 11')
    expect(api.get).toHaveBeenCalledWith('/learning/practice/', { params: { course: 'html' } })
    expect(screen.getByRole('progressbar', { name: 'Practice progress' })).toBeTruthy()
    answer('right')
    goOn()
    answer('wrong')
    answer('right')
    goOn()

    expect(screen.getByRole('heading', { name: 'Practice done' })).toBeTruthy()
    expect(vi.mocked(api.post).mock.calls).toEqual([
      ['/learning/practice/answers/', { set_id: 'set-1', question: 11, correct: true, helped: false }],
      ['/learning/practice/answers/', { set_id: 'set-1', question: 12, correct: false, helped: false }],
    ])
    const under = (title: string) => screen.getByRole('heading', { name: title }).parentElement?.textContent
    expect(under(copy.well)).toContain('Make a link')
    expect(under(copy.again)).toContain('Make a list')
    expect(screen.queryByText(/lesson/i)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: copy.dashboard }))
    expect(screen.getByText('the dashboard')).toBeTruthy()
  })

  const oneCard = { ...set, skills: [set.skills[0]], cards: [set.cards[0]] }
  const askTutor = async () => {
    vi.mocked(apiRequest).mockResolvedValue(new Response(JSON.stringify({ say: 'Look again.' }), { status: 200 }))
    fireEvent.click(screen.getByRole('button', { name: /ask/i }))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Why?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await screen.findByText('Look again.')
  }

  it('asks the tutor about the card on its course, at no cost, and counts it as help', async () => {
    vi.mocked(api.get).mockResolvedValue(ok(oneCard))
    show()
    await screen.findByText('Question 11')
    await askTutor()
    expect(screen.getByText('Asking here takes no points off this card.')).toBeTruthy()
    const body = JSON.parse((vi.mocked(apiRequest).mock.calls[0]?.[1] as { body: string }).body)
    expect(body).toMatchObject({ page_id: 7, card_key: '11' })
    answer('right')
    goOn()
    expect(vi.mocked(api.post).mock.calls[0]?.[1]).toMatchObject({ correct: true, helped: true })
    expect(screen.getByRole('heading', { name: copy.again })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: copy.well })).toBeNull()
  })

  it('does not count a question asked after the answer', async () => {
    vi.mocked(api.get).mockResolvedValue(ok(oneCard))
    show()
    await screen.findByText('Question 11')
    answer('right')
    await askTutor()
    goOn()
    expect(vi.mocked(api.post).mock.calls[0]?.[1]).toMatchObject({ correct: true, helped: false })
    expect(screen.getByRole('heading', { name: copy.well })).toBeTruthy()
  })

  it('says so when nothing is due', async () => {
    vi.mocked(api.get).mockResolvedValue(ok({ ...set, course: null, skills: [], cards: [] }))
    show('/practice')
    expect(await screen.findByRole('heading', { name: copy.nothingDue })).toBeTruthy()
    expect(screen.getByRole('link', { name: copy.dashboard }).getAttribute('href')).toBe('/dashboard')
  })

  it('offers another try when the set could not be loaded', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    onTestFinished(() => logged.mockRestore())
    vi.mocked(api.get).mockRejectedValueOnce(new Error('HTTP error! status: 500'))
    show()
    expect((await screen.findByRole('alert')).textContent).toBe(copy.error)
    fireEvent.click(screen.getByRole('button', { name: copy.tryAgain }))
    expect(await screen.findByText('Question 11')).toBeTruthy()
  })
})
