import { describe, expect, it } from 'vitest'
import { generateCourseSchema } from './schema'

const base = { title: 'A course', short_description: 'Short', slug: 'a' }
const lessons = [
  { slug: 'one', title: 'One', lesson_number: 1, completed: false },
  { slug: 'two', title: 'Two', lesson_number: 2, completed: false },
]

describe('generateCourseSchema syllabus', () => {
  it('builds one section per chapter when the course has chapters', () => {
    const schema = generateCourseSchema({
      ...base,
      lessons,
      chapters: [
        { id: 1, title: 'Links', description: 'Join pages.', skills: [], lessons: ['one'], quiz_lesson: null, quiz_done: false },
        { id: 2, title: 'Forms', description: '', skills: [], lessons: ['two'], quiz_lesson: null, quiz_done: false },
      ],
    })
    expect(schema.syllabusSections).toEqual([
      { '@type': 'Syllabus', position: 1, name: 'Links', description: 'Join pages.' },
      { '@type': 'Syllabus', position: 2, name: 'Forms' },
    ])
  })

  it('falls back to the lessons when the course has no chapters', () => {
    const schema = generateCourseSchema({ ...base, lessons, chapters: [] })
    expect(schema.syllabusSections).toEqual([
      { '@type': 'Syllabus', position: 1, name: 'One' },
      { '@type': 'Syllabus', position: 2, name: 'Two' },
    ])
  })

  it('leaves the syllabus out with no lessons', () => {
    const schema = generateCourseSchema({ ...base, lessons: [], chapters: [] })
    expect(schema.syllabusSections).toBeUndefined()
  })
})
