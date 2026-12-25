// The address is the one source for the list's search, filters and page: the
// request and the controls must both follow it.
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WagtailExerciseListPage from './WagtailExerciseListPage'

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: null, isAuthenticated: false }) }))

const exercise = {
  id: 1, title: 'Loops', slug: 'loops', type: 'exercise', exercise_type: 'coding', difficulty: 'easy',
  points: 10, programming_language: 'python', description: '',
}

let fetchMock: ReturnType<typeof vi.fn>
let exercises: unknown[]
let refuse: boolean

beforeEach(() => {
  exercises = [exercise]
  refuse = false
  fetchMock = vi.fn((url: string) => {
    if (refuse) return Promise.resolve(new Response('{}', { status: 500 }))
    const page = Number(new URL(url, 'http://localhost').searchParams.get('page'))
    const pagination = { current_page: page, total_pages: 3, total_count: 25, has_previous: page > 1, has_next: page < 3 }
    return Promise.resolve(new Response(JSON.stringify({ exercises, pagination })))
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function Browser() {
  const navigate = useNavigate()
  return (
    <>
      <output data-testid="address">{useLocation().search}</output>
      <button onClick={() => navigate(-1)}>Back</button>
      <button onClick={() => navigate(1)}>Forward</button>
    </>
  )
}

/** Open the page with the filters showing. */
async function open(search: string) {
  render(
    <MemoryRouter initialEntries={[`/exercises${search}`]}>
      <Browser />
      <Routes>
        <Route path="/exercises" element={<WagtailExerciseListPage />} />
      </Routes>
    </MemoryRouter>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Filters' }))
  await settled()
}

const settled = () => waitFor(() => expect(screen.queryByText('Loading exercises...')).toBeNull())
const click = async (name: string) => {
  await userEvent.click(screen.getByRole('button', { name }))
  await settled()
}
const box = () => screen.getByPlaceholderText<HTMLInputElement>('Search exercises...')
const selects = () => screen.getAllByRole<HTMLSelectElement>('combobox')
const choose = async (select: number, value: string) => {
  await userEvent.selectOptions(selects()[select], value)
  await settled()
}
const controls = () => [box().value, ...selects().map((select) => select.value)]
const address = () => Object.fromEntries(new URLSearchParams(screen.getByTestId('address').textContent ?? ''))

/** What the newest request asked for, without the fixed page size. */
function request() {
  const url = new URL(String(fetchMock.mock.calls.at(-1)?.[0]), 'http://localhost')
  const { page_size: _size, ...asked } = Object.fromEntries(url.searchParams)
  return asked
}

/** The address, the newest request and the number of requests so far all agree. */
function expectAsked(asked: Record<string, string>, requests: number) {
  expect(address()).toEqual(asked)
  expect(request()).toEqual({ page: '1', ...asked })
  expect(fetchMock).toHaveBeenCalledTimes(requests)
}

describe('the exercise list', () => {
  it('asks for the search and filters in the address it is opened with', async () => {
    await open('?search=loop&difficulty=beginner&type=coding&language=python')
    expectAsked({ search: 'loop', difficulty: 'beginner', type: 'coding', language: 'python' }, 1)
  })

  it.each([
    ['difficulty', 0, 'easy'],
    ['type', 1, 'fill_blank'],
    ['language', 2, 'sql'],
  ])('asks again from page 1 when the %s is chosen', async (name, select, value) => {
    await open('?page=2')
    await choose(select, value)
    expectAsked({ [name]: value, page: '1' }, 2)
    expect(selects()[select].value).toBe(value)
  })

  it('asks for a search with the chosen filters', async () => {
    await open('?difficulty=easy&page=2')
    await userEvent.type(box(), 'loop')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await userEvent.type(box(), '{Enter}')
    await settled()
    expectAsked({ difficulty: 'easy', search: 'loop', page: '1' }, 2)
  })

  it('does not search for spaces', async () => {
    await open('?search=loop')
    await userEvent.clear(box())
    await userEvent.type(box(), '  {Enter}')
    await settled()
    expectAsked({ page: '1' }, 2)
    expect(box().value).toBe('')
  })

  it('takes typed text along when a filter is chosen', async () => {
    await open('')
    await userEvent.type(box(), 'loop')
    await choose(0, 'hard')
    expectAsked({ search: 'loop', difficulty: 'hard', page: '1' }, 2)
    expect(box().value).toBe('loop')
  })

  it('asks for everything once the filters are cleared', async () => {
    await open('?search=loop&difficulty=easy&type=coding&language=python&page=2')
    await click('Clear Filters')
    expectAsked({}, 2)
    expect(controls()).toEqual(['', '', '', ''])
  })

  it('clears the filters from the empty list too', async () => {
    exercises = []
    await open('?search=nothing')
    await click('Clear all filters')
    expectAsked({}, 2)
    expect(screen.getByRole('heading', { name: 'No exercises yet' })).toBeTruthy()
  })

  it('shows and asks for what the address says after Back and Forward', async () => {
    await open('?search=loop&difficulty=easy&type=coding&language=python')
    await choose(0, 'hard')
    await click('Clear Filters')

    await click('Back')
    expect(controls()).toEqual(['loop', 'hard', 'coding', 'python'])
    expectAsked({ search: 'loop', difficulty: 'hard', type: 'coding', language: 'python', page: '1' }, 4)

    await userEvent.type(box(), 'unsent')
    await click('Back')
    expect(controls()).toEqual(['loop', 'easy', 'coding', 'python'])
    expectAsked({ search: 'loop', difficulty: 'easy', type: 'coding', language: 'python' }, 5)

    await click('Forward')
    await click('Forward')
    expect(controls()).toEqual(['', '', '', ''])
    expectAsked({}, 7)
  })

  it('keeps the search and filters while paging', async () => {
    const chosen = { search: 'loop', difficulty: 'easy', type: 'coding', language: 'python' }
    await open(`?${new URLSearchParams(chosen)}`)
    await click('Next')
    expectAsked({ ...chosen, page: '2' }, 2)
    await click('3')
    expectAsked({ ...chosen, page: '3' }, 3)
    await click('Previous')
    expectAsked({ ...chosen, page: '2' }, 4)
    expect(controls()).toEqual(['loop', 'easy', 'coding', 'python'])
  })
})

describe('the exercise list for keyboard and screen reader', () => {
  const press = async (name: string) => {
    screen.getByRole('button', { name }).focus()
    await userEvent.keyboard('{Enter}')
    await settled()
  }
  const focused = () => document.activeElement

  it('names its search box and filters', async () => {
    await open('')
    expect(screen.getByRole('textbox', { name: 'Search exercises' })).toBe(box())
    expect(['Difficulty', 'Exercise Type', 'Language'].map((name) => screen.getByRole('combobox', { name }))).toEqual(selects())
  })

  it('says whether the filters are open', async () => {
    await open('')
    const filters = screen.getByRole('button', { name: 'Filters' })
    expect(filters.getAttribute('aria-expanded')).toBe('true')
    await userEvent.click(filters)
    expect(filters.getAttribute('aria-expanded')).toBe('false')
  })

  it('announces how many were found, after every request', async () => {
    await open('')
    // Not the test's own <output>, which is a status too.
    const region = () => document.querySelector('p[role="status"]')!
    const status = region()
    expect(status.textContent).toBe('25 exercises found. Page 1 of 3.')
    const heard: string[] = []
    const observer = new MutationObserver(() => heard.push(status.textContent ?? ''))
    observer.observe(status, { childList: true, characterData: true, subtree: true })
    await click('Next')
    expect(region()).toBe(status)
    expect(heard).toEqual(['Loading exercises...', '25 exercises found. Page 2 of 3.'])
    observer.disconnect()
  })

  it('goes from h1 to h2', async () => {
    await open('')
    expect(screen.getByRole('heading', { level: 2, name: 'Loops' })).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull()
  })

  it('marks the current page, and keeps focus on the pager, also at either end', async () => {
    await open('?page=2')
    const current = () => screen.getAllByRole('button').filter((b) => b.getAttribute('aria-current') === 'page').map((b) => b.textContent)
    expect(current()).toEqual(['2'])
    await press('Next')
    expect(current()).toEqual(['3'])
    expect(focused()).toBe(screen.getByRole('button', { name: 'Next' }))
    expect(focused()?.getAttribute('aria-disabled')).toBe('true')
    const asked = fetchMock.mock.calls.length
    await press('Next')
    expect(fetchMock).toHaveBeenCalledTimes(asked)
    await press('1')
    expect(focused()).toBe(screen.getByRole('button', { name: '1' }))
  })

  it('keeps focus in the results after Try Again and Clear all filters', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    refuse = true
    exercises = []
    await open('?search=nothing')
    expect(screen.getByRole('alert').textContent).toContain('Failed to load exercises')
    refuse = false
    await press('Try Again')
    const results = screen.getByRole('region', { name: 'Exercise results' })
    expect(focused()).toBe(results)
    await press('Clear all filters')
    expect(focused()).toBe(results)
  })
})
