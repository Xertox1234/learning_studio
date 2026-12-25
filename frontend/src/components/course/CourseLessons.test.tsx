import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import CourseLessons, { type CourseChapter, type CourseLesson } from './CourseLessons'
import { stubDialogs } from '../lesson/dialogStub'

stubDialogs()

const lessons: CourseLesson[] = [
  { slug: 'tags', title: 'Tags', lesson_number: 1, completed: true },
  { slug: 'links', title: 'Links and anchors', lesson_number: 2, completed: false },
  { slug: 'links-quiz', title: 'Links quiz', lesson_number: 3, completed: false },
  { slug: 'inputs', title: 'Inputs', lesson_number: 4, completed: false },
  { slug: 'extra', title: 'Extra reading', lesson_number: 5, completed: false },
]

const chapters: CourseChapter[] = [
  {
    id: 3, title: 'Links', description: 'Join pages together.',
    skills: [{ slug: 'write-a-link', name: 'Write a link' }],
    lessons: ['tags', 'links', 'links-quiz'], quiz_lesson: 'links-quiz', quiz_done: false,
  },
  {
    id: 4, title: 'Forms', description: '',
    skills: [{ slug: 'read-input', name: 'Read an input' }],
    lessons: ['inputs'], quiz_lesson: null, quiz_done: false,
  },
]

function show(props: Partial<Parameters<typeof CourseLessons>[0]> = {}) {
  return render(
    <MemoryRouter>
      <CourseLessons courseSlug="web" lessons={lessons} chapters={chapters} nextLesson="links" {...props} />
    </MemoryRouter>,
  )
}

describe('CourseLessons', () => {
  it('groups lessons under numbered chapters', () => {
    show()
    const first = screen.getByRole('heading', { name: 'Chapter 1: Links' })
    expect(screen.getByRole('heading', { name: 'Chapter 2: Forms' })).toBeTruthy()
    expect(screen.getByText('Write a link')).toBeTruthy()
    expect(screen.getByText('Read an input')).toBeTruthy()
    expect(screen.getByText('Join pages together.')).toBeTruthy()
    const section = first.closest('section') as HTMLElement
    const link = within(section).getByRole('link', { name: /Links and anchors/ })
    expect(link.getAttribute('href')).toBe('/courses/web/lessons/links')
    expect(within(section).queryByText('Inputs')).toBeNull()
  })

  it('lists chapterless lessons under Other lessons', () => {
    show()
    const heading = screen.getByRole('heading', { name: 'Other lessons' })
    const section = heading.closest('section') as HTMLElement
    expect(within(section).getByRole('link', { name: /Extra reading/ })).toBeTruthy()
    expect(within(section).getAllByRole('link')).toHaveLength(1)
  })

  it('lists lessons in order with no chapters', () => {
    show({ chapters: [] })
    expect(screen.queryByRole('heading', { name: /Chapter/ })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Other lessons' })).toBeNull()
    const titles = screen.getAllByRole('link').map((link) => link.textContent)
    expect(titles).toHaveLength(5)
    expect(titles[0]).toContain('Tags')
    expect(titles[4]).toContain('Extra reading')
  })

  it('marks completed lessons and Next up', () => {
    show()
    const done = screen.getByRole('link', { name: /Tags/ })
    expect(within(done).getByText('Done')).toBeTruthy()
    const next = screen.getByRole('link', { name: /Links and anchors/ })
    expect(within(next).getByText('Next up')).toBeTruthy()
    expect(next.getAttribute('aria-current')).toBe('step')
    expect(screen.getAllByText('Next up')).toHaveLength(1)
    expect(screen.getAllByText('Done')).toHaveLength(1)
  })

  it('plays the film of a chapter whose quiz is done', () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    const end_video = { title: 'The long film', src: '/m/a.mp4', poster: '/m/a.jpg', captions: '/m/a.vtt', transcript: [] }
    show({ chapters: [{ ...chapters[0], quiz_done: true, end_video }, chapters[1]] })
    const watch = screen.getByRole('button', { name: 'Watch the film: The long film' })
    fireEvent.click(watch)
    expect(screen.getByRole('dialog', { name: 'The long film' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close the film' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows a done chapter quiz', () => {
    show({ chapters: [{ ...chapters[0], quiz_done: true }, chapters[1]] })
    expect(screen.getByText('Chapter quiz done')).toBeTruthy()
  })

  it('never shows lock or failure wording', () => {
    show()
    expect(screen.queryByText(/locked|failed/i)).toBeNull()
  })
})
