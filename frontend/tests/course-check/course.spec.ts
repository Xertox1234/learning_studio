/**
 * The course check's browser half (scripts/check-course.sh runs it).
 *
 * As a new learner: walk the course's welcome, open every lesson of the course in COURSE_DIR,
 * step through every card, answer the scored ones with the answers from the course files, meet
 * each pop-up of the lesson tour once, reach the end screen, and find every lesson done on the
 * Dashboard. As an editor: open every lesson and the course in the Wagtail editor and save them
 * unchanged. A screenshot per screen and report.md go to COURSE_CHECK_OUT.
 *
 * The learner starts with nothing done or seen, and only using the app changes that. The app's
 * own words are read from its copy files, so rewording them does not break the check.
 *
 * The server it talks to runs on the throwaway check database; the script makes sure of that.
 */
import { expect, test, type Page, type Response } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { dashboardCopy } from '../../src/components/dashboard/dashboardCopy'
import { CHAPTER_WORD } from '../../src/components/lesson/ChapterIntro'
import { tourCopy } from '../../src/components/tour/tourCopy'
import { welcomeCopy } from '../../src/components/welcome/welcomeCopy'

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
  chapter?: string
  is_chapter_quiz?: boolean
  intro_video?: string
  recap_video?: string
  cards: CardFile[]
}
interface CourseFile {
  slug: string
  title: string
  chapters: { key: string; title: string; skills?: { name: string }[] }[]
  welcome?: { title: string; chapters?: boolean }[]
}

/** One card of the step player, as lessonCards.ts groups a lesson's blocks. */
type Step =
  | { kind: 'reading'; types: string[] }
  | { kind: 'quiz' | 'concept'; fields: Fields }
  | { kind: 'puzzle'; type: string; fields: Fields }

/** The lesson tour's parts, as useLessonTour.ts names them. */
type TourPart = 'opening' | 'question' | 'puzzle'
/** The tour's parts this learner has been shown, and on which card. */
type TourSeen = Map<TourPart, string>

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

/**
 * How long a button that takes another's place ignores a press, read from the component's source:
 * importing the component would bring its style sheets, which Node cannot load.
 */
function pressDelay(source: string, name: string): number {
  const file = new URL(`../../src/${source}`, import.meta.url)
  const value = fs.readFileSync(file, 'utf8').match(new RegExp(`const ${name} = (\\d+)`))?.[1]
  if (!value) throw new Error(`${name} is no longer in ${source}; update the course check`)
  return Number(value) + 50
}

const WELCOME_START_DELAY = pressDelay('pages/CourseWelcomePage.tsx', 'START_DELAY_MS')
const LESSON_START_DELAY = pressDelay('components/step-player/startDelay.ts', 'START_DELAY_MS')
const TOUR_STOP_DELAY = pressDelay('components/tour/LessonTour.tsx', 'STOP_DELAY_MS')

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

async function shot(page: Page, name: string, fullPage = true): Promise<void> {
  await page.screenshot({ path: path.join(out, `${name}.png`), fullPage })
}

/**
 * Django serves the React app at /dashboard; other routes are reached inside it. Loaded afresh
 * each time, so what the learner has done and seen comes from the server, not the last page.
 */
async function openRoute(page: Page, route: string): Promise<void> {
  await page.goto('/dashboard', { waitUntil: 'domcontentloaded' })
  // The heading says the app has started and knows who is signed in. Not "networkidle":
  // one stalled request, a font say, would fail a sound course.
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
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

/** The open pop-up of the lesson tour, by its title; null when there is none. */
async function openPopup(page: Page): Promise<string | null> {
  // A pop-up comes a render after its card, so give the page two frames to draw it.
  await page.evaluate(() => new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn))))
  const popup = page.locator('.tour-popup')
  return (await popup.count()) ? (await popup.locator('.tour-title').innerText()).trim() : null
}

async function expectNoPopup(page: Page, seen: TourSeen): Promise<void> {
  const title = await openPopup(page)
  if (title === null) return
  const before = [...seen].map(([part, where]) => `${part}: ${where}`).join('; ') || 'none'
  throw new Error(`The tour pop-up "${title}" shows where none is due. Parts already seen: ${before}`)
}

/** The pop-ups a part of the tour has, in order: what each may be titled. */
const TOUR_STOPS: Record<TourPart, string[][]> = {
  opening: [[tourCopy.dots.title], [tourCopy.tutorHints.title, tourCopy.tutorAi.title], [tourCopy.leave.title]],
  question: [[tourCopy.question.title]],
  puzzle: [[tourCopy.puzzle.title]],
}

/** Walk the part of the tour a card calls for if it is new to this learner; else expect none. */
async function walkTour(page: Page, part: TourPart, seen: TourSeen, name: string, where: string): Promise<void> {
  if (seen.has(part)) return expectNoPopup(page, seen)
  const stops = TOUR_STOPS[part]
  const popup = page.locator('.tour-popup')
  const title = popup.locator('.tour-title')
  for (const [i, titles] of stops.entries()) {
    const which = `The tour's "${part}" pop-up ${i + 1} of ${stops.length} ("${titles.join('" or "')}")`
    const saved =
      i === stops.length - 1
        ? page.waitForResponse(
            (r) => r.request().method() === 'PATCH' && new URL(r.url()).pathname === '/api/v1/auth/lesson-tour/',
          )
        : null
    saved?.catch(() => undefined) // awaited below; a failure before then must not leave it unhandled
    await expect(popup, `${which} never showed`).toBeVisible()
    await expect
      .poll(async () => titles.includes((await title.innerText()).trim()), { message: `${which} is not the one shown` })
      .toBe(true)
    await expect(popup).toHaveRole('dialog')
    if (stops.length > 1) await expect(popup.locator('.tour-count')).toHaveText(tourCopy.count(i + 1, stops.length))
    await shot(page, `${name}-tour-${part}-${i + 1}`, false)
    await page.waitForTimeout(TOUR_STOP_DELAY) // until then a press is ignored
    await popup.getByRole('button', { name: saved ? tourCopy.done : tourCopy.next, exact: true }).click()
    if (saved) {
      const answer = await saved
      if (!answer.ok()) throw new Error(`Remembering the tour's "${part}" part answered ${answer.status()}`)
    }
  }
  await expect(popup, `The tour's "${part}" part did not close`).toHaveCount(0)
  seen.set(part, where)
}

async function primary(page: Page, label: string, seen: TourSeen): Promise<void> {
  const button = page.locator('.sp-footer .sp-primary')
  await expect(button).toHaveText(new RegExp(`^${label}`))
  await expect(button).toBeEnabled()
  await expectNoPopup(page, seen) // it would lie over the button
  await button.click()
}

/** Check, then insist on "Correct": the answers come from the files, so anything else is a fault. */
async function checkCorrect(page: Page, what: string, seen: TourSeen): Promise<void> {
  await primary(page, 'Check', seen)
  const verdict = page.locator('.sp-footer-correct, .sp-footer-incorrect')
  await expect(verdict).toBeVisible()
  if (await page.locator('.sp-footer-incorrect').count()) {
    const said = (await page.locator('.sp-verdict').innerText()).trim()
    throw new Error(`${what}: the answer from the files was marked wrong ("${said}")`)
  }
}

async function answerQuiz(page: Page, fields: Fields, seen: TourSeen): Promise<void> {
  const options = (fields.options as unknown[]).map(String)
  const correct = Number(fields.correct_answer)
  const option = page.locator('.sp-option').nth(correct)
  await expect(page.locator('.sp-option')).toHaveCount(options.length)
  await expect(option.locator('.sp-option-text')).toHaveText(options[correct])
  await option.click()
  await checkCorrect(page, `Quiz "${String(fields.question)}"`, seen)
}

/**
 * A recap film stands in the place of the lesson's last card and asks its question when it stops,
 * or at Skip. Without the film's file on this machine the question is up at once.
 */
async function passRecapFilm(page: Page, seen: TourSeen, name: string): Promise<void> {
  const skip = page.locator('.sp-footer .sp-primary', { hasText: /^Skip to the question/ })
  await expect(page.locator('.sp-film')).toBeVisible()
  await expect(skip.or(page.locator('.sp-option').first())).toBeVisible()
  await page.waitForTimeout(LESSON_START_DELAY) // until then a press on Skip is ignored
  if ((await skip.count()) === 0) return
  await shot(page, `${name}-recap`)
  await primary(page, 'Skip to the question', seen)
}

async function placeToken(page: Page, text: string): Promise<void> {
  const label = `Place ${text.trim()}`
  const token = page.getByRole('button', { name: label, exact: true }).first()
  if ((await page.getByRole('button', { name: label, exact: true }).count()) === 0) {
    throw new Error(`No piece "${text}" left to place`)
  }
  await token.click()
}

async function answerPuzzle(page: Page, type: string, fields: Fields, seen: TourSeen): Promise<void> {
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
  await checkCorrect(page, `Puzzle "${String(fields.title ?? type)}"`, seen)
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

/** The course's own welcome: every screen, then Start, which opens the first lesson. */
async function walkWelcome(page: Page, lesson: LessonFile): Promise<void> {
  const screens = course.welcome ?? []
  const start = welcomeCopy.start(Number(lesson.number))
  for (const [i, screen] of screens.entries()) {
    const last = i === screens.length - 1
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(screen.title)
    await expect(page.getByRole('img', { name: welcomeCopy.step(i + 1, screens.length), exact: true })).toBeVisible()
    if (screen.chapters) {
      await expect(page.getByRole('main').getByRole('listitem')).toContainText(course.chapters.map((c) => c.title))
    }
    await expect(page.getByRole('button', { name: welcomeCopy.back, exact: true })).toHaveCount(i === 0 ? 0 : 1)
    await expect(page.getByRole('button', { name: welcomeCopy.skip(Number(lesson.number)), exact: true })).toHaveCount(
      last ? 0 : 1,
    )
    await shot(page, `00-welcome-${i + 1}`)
    if (!last) await page.getByRole('button', { name: welcomeCopy.next, exact: true }).click()
  }
  await page.waitForTimeout(WELCOME_START_DELAY) // until then a press on Start is ignored
  const enrolled = page.waitForResponse(
    (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === `/api/v1/learning/courses/${course.slug}/enroll/`,
  )
  enrolled.catch(() => undefined) // awaited below; a failed click must not leave it unhandled
  await page.getByRole('button', { name: start, exact: true }).click()
  const answer = await enrolled
  if (!answer.ok()) throw new Error(`Leaving the welcome answered ${answer.status()}`)
}

/** The first lesson leads a new learner to the welcome, if the course has one; no other does. */
async function passWelcome(page: Page, lesson: LessonFile): Promise<void> {
  const due = lesson === lessons[0] && (course.welcome?.length ?? 0) > 0
  const lessonPath = `/courses/${course.slug}/lessons/${lesson.slug}`
  const arrivedAt = async (): Promise<string> => {
    const at = new URL(page.url()).pathname
    if (at === `/courses/${course.slug}/welcome`) return 'the welcome'
    if (at !== lessonPath) return at
    return (await page.locator('.sp-count').count()) ? 'the lesson' : 'a page still loading'
  }
  await expect
    .poll(arrivedAt, { message: `Opening ${lesson.file} leads to neither the lesson nor the welcome` })
    .toMatch(/^the (welcome|lesson)$/)
  const at = await arrivedAt()
  if (due && at !== 'the welcome') {
    throw new Error('The welcome is missing: course.json has one, but the first lesson opened without it')
  }
  if (!due && at === 'the welcome') {
    const why = course.welcome?.length ? 'only the first lesson leads to it, once' : 'course.json has none'
    throw new Error(`The welcome appeared on opening ${lesson.file}, but ${why}`)
  }
  if (due) await walkWelcome(page, lesson)
}

/** The number of the chapter this lesson opens, from 1; null when it is not a chapter's first. */
function chapterOpenedBy(lesson: LessonFile): number | null {
  if (!lesson.chapter || lessons.find((l) => l.chapter === lesson.chapter) !== lesson) return null
  return course.chapters.findIndex((c) => c.key === lesson.chapter) + 1
}

async function passChapterCard(page: Page, number: number, seen: TourSeen, name: string): Promise<void> {
  const chapter = course.chapters[number - 1]
  const card = page.locator('.sp-opening')
  await expect(card.getByRole('heading', { level: 2 })).toHaveText(chapter.title)
  await expect(card).toContainText(`${CHAPTER_WORD} ${number}`)
  await expect(card.getByRole('listitem')).toHaveText((chapter.skills ?? []).map((skill) => skill.name))
  await shot(page, `${name}-chapter`)
  await primary(page, 'Continue', seen)
}

/**
 * As the app has it (all_quizzes_live in apps/blog/chapters.py): the last chapter's quiz completes
 * the course only once every chapter has one, so a part-written course never completes.
 */
function everyChapterHasQuiz(): boolean {
  return course.chapters.every((c) => lessons.some((l) => l.is_chapter_quiz && l.chapter === c.key))
}

async function playLesson(
  page: Page,
  lesson: LessonFile,
  frameStatus: Map<string, number>,
  seen: TourSeen,
): Promise<number> {
  const steps = stepsOf(lesson)
  const opens = chapterOpenedBy(lesson)
  // The opening card, before it a new chapter's own, and after it the lesson's film.
  const lead = (opens === null ? 1 : 2) + (lesson.intro_video ? 1 : 0)
  const total = steps.length + lead
  const name = `${lesson.number}-${lesson.slug}`
  const loaded = page.waitForResponse(
    (r) => r.request().method() === 'GET' && new URL(r.url()).pathname === `/api/v1/learning/courses/${course.slug}/lessons/${lesson.slug}/`,
  )
  await openRoute(page, `/courses/${course.slug}/lessons/${lesson.slug}`)
  const response = await loaded
  if (!response.ok()) throw new Error(`The lesson API answered ${response.status()}`)
  const pageId = Number(((await response.json()) as { id: number }).id)

  const count = page.locator('.sp-count .sp-count-long')
  await passWelcome(page, lesson)
  await expect(count).toHaveText(`Card 1 of ${total}`)
  if (opens !== null) {
    await passChapterCard(page, opens, seen, name)
    await expect(count).toHaveText(`Card 2 of ${total}`)
    await page.waitForTimeout(LESSON_START_DELAY) // until then a press on Start is ignored
  }
  await walkTour(page, 'opening', seen, name, `${lesson.file}, the opening card`)
  await shot(page, `${name}-card-0`)
  await primary(page, 'Start', seen)
  if (lesson.intro_video) {
    // Only that the card is there and can be left. The button says Skip, or Continue when the
    // film's file is not on this machine.
    await expect(page.locator('.sp-film')).toBeVisible()
    await expect(count).toHaveText(`Card ${lead} of ${total}`)
    await page.waitForTimeout(LESSON_START_DELAY)
    await shot(page, `${name}-film`)
    await primary(page, '(Skip|Continue)', seen)
  }

  for (const [i, step] of steps.entries()) {
    const k = i + 1
    await expect(count).toHaveText(`Card ${k + lead} of ${total}`)
    const where = `card ${k} (${step.kind === 'reading' ? step.types.join(', ') : step.kind})`
    if (await page.locator('.sp-stage .sp-notice').count()) {
      const notice = (await page.locator('.sp-stage .sp-notice').first().innerText()).trim()
      throw new Error(`${where} could not be shown: ${notice}`)
    }
    try {
      if (lesson.recap_video && i === steps.length - 1 && step.kind === 'quiz') await passRecapFilm(page, seen, name)
      if (step.kind === 'quiz') await walkTour(page, 'question', seen, name, `${lesson.file}, ${where}`)
      else if (step.kind === 'puzzle') await walkTour(page, 'puzzle', seen, name, `${lesson.file}, ${where}`)
      if (step.kind === 'quiz') await answerQuiz(page, step.fields, seen)
      else if (step.kind === 'puzzle') await answerPuzzle(page, step.type, step.fields, seen)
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
    await primary(page, 'Continue', seen)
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
    if (everyChapterHasQuiz() && lesson.chapter === course.chapters.at(-1)?.key) {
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

/** The Dashboard, loaded afresh, shows this course with every one of its lessons done. */
async function checkDashboard(page: Page): Promise<void> {
  await page.goto('/dashboard')
  const panel = page.getByRole('region', { name: course.title, exact: true })
  await expect(panel, 'The Dashboard does not show the course').toBeVisible()
  await shot(page, '99-dashboard')
  const bar = panel.getByRole('progressbar')
  const done = `${await bar.getAttribute('aria-valuenow')} of ${await bar.getAttribute('aria-valuemax')}`
  if (done !== `${lessons.length} of ${lessons.length}`) {
    throw new Error(`The Dashboard shows ${done} lessons done; every one of the ${lessons.length} was to be done`)
  }
  await expect(panel).toContainText(dashboardCopy.lessonsDone(lessons.length, lessons.length))
  await expect(panel).toContainText(everyChapterHasQuiz() ? dashboardCopy.allDone : dashboardCopy.allDoneSoFar)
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
    '| Lesson or page | Result |',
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
    const seen: TourSeen = new Map()
    for (const lesson of lessons) {
      const label = `${lesson.file}: ${lesson.title}`
      try {
        pageIds.set(lesson.file, await playLesson(page, lesson, frameStatus, seen))
        learner.push({ name: label, passed: true })
      } catch (error) {
        learner.push({ name: label, passed: false, error: describe(error) })
      }
    }
    try {
      await checkDashboard(page)
      learner.push({ name: 'The Dashboard', passed: true })
    } catch (error) {
      learner.push({ name: 'The Dashboard', passed: false, error: describe(error) })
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
