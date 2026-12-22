/**
 * The course check's browser half (scripts/check-course.sh runs it).
 *
 * As a learner: open every lesson of the course in COURSE_DIR, step through every card, answer
 * the scored ones with the answers from the course files, and reach the end screen. As an
 * editor: open every lesson and the course in the Wagtail editor and save them unchanged. A
 * screenshot per card and report.md go to COURSE_CHECK_OUT.
 *
 * The server it talks to runs on the throwaway check database; the script makes sure of that.
 */
import { expect, test, type Page, type Response } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

type Fields = Record<string, unknown>
interface CardFile extends Fields {
  type: string
  value?: unknown
}
interface LessonFile {
  file: string
  number: string
  slug: string
  title: string
  chapter: string
  is_chapter_quiz?: boolean
  cards: CardFile[]
}
interface CourseFile {
  slug: string
  title: string
  chapters: { key: string; title: string }[]
}

/** One card of the step player, as lessonCards.ts groups a lesson's blocks. */
type Step =
  | { kind: 'reading'; types: string[] }
  | { kind: 'quiz' | 'concept'; fields: Fields }
  | { kind: 'puzzle'; type: string; fields: Fields }

interface Outcome {
  name: string
  passed: boolean
  error?: string
}

function required(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set; run this through scripts/check-course.sh`)
  return value
}

const courseDir = required('COURSE_DIR')
const out = required('COURSE_CHECK_OUT')
const password = required('COURSE_CHECK_PASSWORD')
const USERNAME = 'coursecheck'
const EMAIL = 'coursecheck@example.com'
const PUZZLES = new Set(['fill_blank_code', 'multiple_choice_code', 'tap_build_code'])

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as T
}

const course = readJson<CourseFile>(path.join(courseDir, 'course.json'))
const lessons: LessonFile[] = fs
  .readdirSync(path.join(courseDir, 'lessons'))
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((name) => ({
    ...readJson<Omit<LessonFile, 'file' | 'number'>>(path.join(courseDir, 'lessons', name)),
    file: name,
    number: (name.match(/^\d+/)?.[0] ?? '00').padStart(2, '0'),
  }))

/** A card's fields: under `value` when it is an object, else beside `type` (README "Cards"). */
function fieldsOf(card: CardFile): Fields {
  const { value } = card
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Fields) : card
}

function stepsOf(lesson: LessonFile): Step[] {
  const steps: Step[] = []
  let reading: string[] = []
  const flush = (): void => {
    if (reading.length > 0) steps.push({ kind: 'reading', types: reading })
    reading = []
  }
  for (const card of lesson.cards) {
    if (PUZZLES.has(card.type)) {
      flush()
      steps.push({ kind: 'puzzle', type: card.type, fields: fieldsOf(card) })
    } else if (card.type === 'quiz') {
      flush()
      steps.push({ kind: 'quiz', fields: fieldsOf(card) })
    } else if (card.type === 'concept_card') {
      flush()
      steps.push({ kind: 'concept', fields: fieldsOf(card) })
    } else {
      if (card.type === 'heading') flush()
      reading.push(card.type)
    }
  }
  flush()
  return steps
}

/** The placeholders of one kind in template order, each once, e.g. ['SLOT_1', 'SLOT_2']. */
function placeholders(template: string, kind: string): string[] {
  const ids = [...template.matchAll(new RegExp(`\\{\\{${kind}_(\\d+)\\}\\}`, 'g'))].map((m) => m[1])
  return [...new Set(ids)]
}

/** The password never reaches the report or the console. */
function scrub(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.split(password).join('[password]').replace(/\x1b\[[0-9;]*m/g, '')
}

function describe(error: unknown): string {
  const text = error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error)
  return scrub(text)
}

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: true })
}

/** Django serves the React app at /dashboard; other routes are reached inside it. */
async function openRoute(page: Page, route: string): Promise<void> {
  if (!new URL(page.url()).pathname.startsWith('/dashboard') && !page.url().includes('/courses/')) {
    await page.goto('/dashboard')
    await page.waitForLoadState('networkidle')
  }
  await page.evaluate((to) => {
    window.history.pushState({}, '', to)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, route)
}

async function learnerSignIn(page: Page): Promise<void> {
  await page.goto('/login/')
  await page.locator('input[name="email"]').fill(EMAIL)
  await page.locator('input[name="password"]').fill(password)
  const answer = page.waitForResponse((r) => r.url().includes('/api/v1/auth/login/'))
  await page.locator('button[type="submit"]').click()
  const response = await answer
  if (!response.ok()) throw new Error(`Learner sign-in answered ${response.status()}`)
  await page.waitForURL((url) => !url.pathname.startsWith('/login'))
}

async function editorSignIn(page: Page): Promise<void> {
  await page.goto('/admin/login/')
  await page.locator('input[name="username"]').fill(USERNAME)
  await page.locator('input[name="password"]').fill(password)
  await page.locator('button[type="submit"]').click()
  await page.waitForURL((url) => url.pathname.startsWith('/admin') && !url.pathname.startsWith('/admin/login'))
}

async function primary(page: Page, label: string): Promise<void> {
  const button = page.locator('.sp-footer .sp-primary')
  await expect(button).toHaveText(new RegExp(`^${label}`))
  await expect(button).toBeEnabled()
  await button.click()
}

/** Check, then insist on "Correct": the answers come from the files, so anything else is a fault. */
async function checkCorrect(page: Page, what: string): Promise<void> {
  await primary(page, 'Check')
  const verdict = page.locator('.sp-footer-correct, .sp-footer-incorrect')
  await expect(verdict).toBeVisible()
  if (await page.locator('.sp-footer-incorrect').count()) {
    const said = (await page.locator('.sp-verdict').innerText()).trim()
    throw new Error(`${what}: the answer from the files was marked wrong ("${said}")`)
  }
}

async function answerQuiz(page: Page, fields: Fields): Promise<void> {
  const options = (fields.options as unknown[]).map(String)
  const correct = Number(fields.correct_answer)
  const option = page.locator('.sp-option').nth(correct)
  await expect(page.locator('.sp-option')).toHaveCount(options.length)
  await expect(option.locator('.sp-option-text')).toHaveText(options[correct])
  await option.click()
  await checkCorrect(page, `Quiz "${String(fields.question)}"`)
}

async function placeToken(page: Page, text: string): Promise<void> {
  const label = `Place ${text.trim()}`
  const token = page.getByRole('button', { name: label, exact: true }).first()
  if ((await page.getByRole('button', { name: label, exact: true }).count()) === 0) {
    throw new Error(`No piece "${text}" left to place`)
  }
  await token.click()
}

async function answerPuzzle(page: Page, type: string, fields: Fields): Promise<void> {
  const template = String(fields.template ?? '')
  const solutions = (fields.solutions ?? {}) as Record<string, unknown>
  await expect(page.locator('.pz-puzzle')).toBeVisible()
  if (type === 'fill_blank_code') {
    for (const n of placeholders(template, 'BLANK')) {
      await page.locator(`input.pz-field[data-blank="BLANK_${n}"]`).first().fill(String(solutions[n]))
    }
  } else if (type === 'multiple_choice_code') {
    for (const n of placeholders(template, 'CHOICE')) await placeToken(page, String(solutions[n]))
  } else {
    for (const n of placeholders(template, 'SLOT')) {
      for (const piece of solutions[n] as unknown[]) await placeToken(page, String(piece))
    }
  }
  await checkCorrect(page, `Puzzle "${String(fields.title ?? type)}"`)
}

async function checkConcept(page: Page, frameStatus: Map<string, number>): Promise<void> {
  const frame = page.locator('.sp-concept-frame iframe')
  await expect(frame).toHaveCount(1)
  await frame.scrollIntoViewIfNeeded() // the frame loads lazily
  const src = (await frame.getAttribute('src')) ?? ''
  if (!src.startsWith('/concept-frame/')) throw new Error(`Concept frame has an unexpected address: ${src}`)
  const framePath = src.split('?')[0]
  await expect(page.frameLocator('.sp-concept-frame iframe').locator('body')).toContainText(/\S/)
  await expect.poll(() => frameStatus.get(framePath)).toBe(200)
}

async function playLesson(page: Page, lesson: LessonFile, frameStatus: Map<string, number>): Promise<number> {
  const steps = stepsOf(lesson)
  const total = steps.length + 1 // the opening card comes first
  const name = `${lesson.number}-${lesson.slug}`
  const loaded = page.waitForResponse(
    (r) => r.request().method() === 'GET' && new URL(r.url()).pathname === `/api/v1/learning/courses/${course.slug}/lessons/${lesson.slug}/`,
  )
  await openRoute(page, `/courses/${course.slug}/lessons/${lesson.slug}`)
  const response = await loaded
  if (!response.ok()) throw new Error(`The lesson API answered ${response.status()}`)
  const pageId = Number(((await response.json()) as { id: number }).id)

  const count = page.locator('.sp-count .sp-count-long')
  await expect(count).toHaveText(`Card 1 of ${total}`)
  await shot(page, `${name}-card-0`)
  await primary(page, 'Start')

  for (const [i, step] of steps.entries()) {
    const k = i + 1
    await expect(count).toHaveText(`Card ${k + 1} of ${total}`)
    const where = `card ${k} (${step.kind === 'reading' ? step.types.join(', ') : step.kind})`
    if (await page.locator('.sp-stage .sp-notice').count()) {
      const notice = (await page.locator('.sp-stage .sp-notice').first().innerText()).trim()
      throw new Error(`${where} could not be shown: ${notice}`)
    }
    try {
      if (step.kind === 'quiz') await answerQuiz(page, step.fields)
      else if (step.kind === 'puzzle') await answerPuzzle(page, step.type, step.fields)
      else if (step.kind === 'concept') await checkConcept(page, frameStatus)
    } catch (error) {
      await shot(page, `${name}-card-${k}-FAILED`)
      throw new Error(`${where}: ${error instanceof Error ? error.message : String(error)}`, { cause: error })
    }
    await shot(page, `${name}-card-${k}`)
    const last = i === steps.length - 1
    const completed = last
      ? page.waitForResponse(
          (r) => r.request().method() === 'POST' && r.url().includes(`/lessons/${lesson.slug}/complete/`),
        )
      : null
    await primary(page, 'Continue')
    if (completed) {
      const done = await completed
      if (!done.ok()) throw new Error(`Recording the lesson as complete answered ${done.status()}`)
    }
  }

  const finished = page.locator('.sp-finished')
  await expect(finished).toBeVisible()
  await expect(finished.locator('.sp-finished-title')).toHaveText('Lesson complete')
  await shot(page, `${name}-finished`)

  if (lesson.is_chapter_quiz) {
    // As the app has it (apps/api/views/wagtail.py, last_with_quiz): the last chapter that has a
    // quiz, so a part-written course ends at its last written quiz.
    const lastChapter = [...course.chapters]
      .reverse()
      .find((c) => lessons.some((l) => l.is_chapter_quiz && l.chapter === c.key))?.key
    if (lesson.chapter === lastChapter) {
      await expect(page.getByText('Course Complete!')).toBeVisible()
      await shot(page, `${name}-course-complete`)
    } else {
      const dialog = page.getByRole('dialog')
      await expect(dialog).toContainText(/Chapter \d+ complete/)
      await shot(page, `${name}-chapter-complete`)
    }
  }
  return pageId
}

/** Open a page in the Wagtail editor and save it unchanged; any error message fails it. */
async function saveInEditor(page: Page, pageId: number, action: 'Save draft' | 'Publish'): Promise<void> {
  const editPath = `/admin/pages/${pageId}/edit/`
  await page.goto(editPath)
  await expect(page.locator('form#page-edit-form')).toBeVisible()
  const posted = page.waitForResponse(
    (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === editPath,
  )
  posted.catch(() => undefined) // awaited below; a failed click must not leave it unhandled
  if (action === 'Save draft') {
    await page.locator('#page-edit-form').getByRole('button', { name: 'Save draft', exact: true }).click()
  } else {
    // Publish sits in the menu that opens beside Save draft.
    const publish = page.locator('#page-edit-form button[name="action-publish"]')
    if (!(await publish.isVisible())) {
      await page.locator('#page-edit-form').getByRole('button', { name: 'More actions' }).last().click()
    }
    await publish.click()
  }
  const response = await posted
  await page.waitForLoadState('load')
  const said = page.locator('.messages li')
  await expect(said.first()).toBeVisible()
  const errors = page.locator(
    '.messages li.error, .error-message:not([hidden]):visible, .help-critical:not([hidden]):visible',
  )
  if (response.status() >= 400 || (await errors.count())) {
    const texts = (await errors.allInnerTexts()).map((t) => t.trim()).filter(Boolean)
    await shot(page, `editor-${pageId}-FAILED`)
    throw new Error(`The editor refused to ${action.toLowerCase()} (${response.status()}): ${texts.join(' | ')}`)
  }
  await expect(page.locator('.messages li.success')).toBeVisible()
}

function report(learner: Outcome[], editor: Outcome[], notes: string[]): string {
  const all = [...learner, ...editor]
  const failed = all.filter((o) => !o.passed)
  const line = (o: Outcome): string => `| ${o.name} | ${o.passed ? 'pass' : '**FAIL**'} |`
  const lines = [
    `# Course check: ${course.title} (${course.slug})`,
    '',
    `Result: **${failed.length === 0 && all.length > 0 ? 'PASS' : 'FAIL'}**`,
    '',
    `Course folder: \`${courseDir}\``,
    `Checked: ${new Date().toISOString()}`,
    '',
    '## As a learner',
    '',
    '| Lesson | Result |',
    '|---|---|',
    ...learner.map(line),
    '',
    '## In the Wagtail editor',
    '',
    '| Page | Result |',
    '|---|---|',
    ...editor.map(line),
    '',
  ]
  if (failed.length > 0) {
    lines.push('## First failure', '', `**${failed[0].name}**`, '', '```', failed[0].error ?? '', '```', '')
  }
  if (notes.length > 0) {
    lines.push('## Notes (not failures)', '', ...notes.map((n) => `- ${n}`), '')
  }
  return lines.join('\n')
}

test('the course plays and saves', async ({ browser }) => {
  const learner: Outcome[] = []
  const editor: Outcome[] = []
  const notes: string[] = []
  const pageIds = new Map<string, number>()
  let courseId: number | null = null
  // Development settings put Django's debug toolbar on every page, over the cards. Hidden from
  // the screenshots only; the pages themselves are untouched.
  const newContext = async () => {
    const context = await browser.newContext()
    await context.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style')
        style.textContent = '#djDebugRoot, #djDebug { display: none !important; }'
        document.head.append(style)
      })
    })
    return context
  }

  try {
    const learnerContext = await newContext()
    const page = await learnerContext.newPage()
    const frameStatus = new Map<string, number>()
    page.on('response', (r: Response) => {
      const at = new URL(r.url()).pathname
      if (at.startsWith('/concept-frame/')) frameStatus.set(at, r.status())
      const match = at.match(/^\/api\/v1\/learning\/courses\/[^/]+\/lessons\/[^/]+\/$/)
      if (match && r.request().method() === 'GET' && r.ok()) {
        r.json()
          .then((data: { course?: { id?: number } }) => {
            if (data.course?.id) courseId = data.course.id
          })
          .catch(() => undefined)
      }
    })
    page.on('pageerror', (error) => notes.push(scrub(`Page error: ${error.message}`)))

    await learnerSignIn(page)
    for (const lesson of lessons) {
      const label = `${lesson.file}: ${lesson.title}`
      try {
        pageIds.set(lesson.file, await playLesson(page, lesson, frameStatus))
        learner.push({ name: label, passed: true })
      } catch (error) {
        learner.push({ name: label, passed: false, error: describe(error) })
      }
    }
    await learnerContext.close()

    const editorContext = await newContext()
    const admin = await editorContext.newPage()
    await editorSignIn(admin)
    for (const lesson of lessons) {
      const label = `Lesson ${lesson.file} (Save draft)`
      const id = pageIds.get(lesson.file)
      if (id === undefined) {
        editor.push({ name: label, passed: false, error: 'Not checked: the lesson did not load as a learner.' })
        continue
      }
      try {
        await saveInEditor(admin, id, 'Save draft')
        editor.push({ name: label, passed: true })
      } catch (error) {
        editor.push({ name: label, passed: false, error: describe(error) })
      }
    }
    const courseLabel = `Course ${course.slug} (Publish)`
    if (courseId === null) {
      editor.push({ name: courseLabel, passed: false, error: 'Not checked: no lesson told us the course page id.' })
    } else {
      try {
        await saveInEditor(admin, courseId, 'Publish')
        editor.push({ name: courseLabel, passed: true })
      } catch (error) {
        editor.push({ name: courseLabel, passed: false, error: describe(error) })
      }
    }
    await editorContext.close()
  } catch (error) {
    // Sign-in or the browser itself failed: everything not yet checked is a failure.
    learner.push({ name: 'Setup', passed: false, error: describe(error) })
  } finally {
    fs.writeFileSync(path.join(out, 'report.md'), report(learner, editor, notes))
  }

  const failed = [...learner, ...editor].filter((o) => !o.passed)
  expect(failed.map((o) => `${o.name}: ${o.error?.split('\n')[0]}`)).toEqual([])
})
