import { expect, type Page, test } from '@playwright/test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { codeAfter, type Line, type Part, type Session } from '../../src/practice/script'

// Every practice session, played in a browser as the phone app plays it: by the built page, under the
// policy Django sends with it, and with this test in the app's place. Recordings are not in git, so
// each line is a moment of silence; and the test hurries everything along, as a tap does.

const ROOT = resolve(import.meta.dirname, '../../..')
const BUILD = join(ROOT, 'static/react')
const HOME = 'http://localhost:4599'
const SIZES = [[375, 600], [390, 664], [402, 760], [440, 860]] as const
const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.glb': 'model/gltf-binary',
}

/** The policy as apps/frontend/views.py has it. */
const POLICY = (() => {
  const view = readFileSync(join(ROOT, 'apps/frontend/views.py'), 'utf8')
  const strings = /PRACTICE_SESSION_CSP = \(([\s\S]*?)\n\)/.exec(view)![1]
  return [...strings.matchAll(/"([^"]*)"/g)].map(([, text]) => text).join('').replaceAll('{media}', '')
})()

/** A twentieth of a second of nothing. */
const SILENCE = (() => {
  const samples = 400
  const wav = Buffer.alloc(44 + samples, 128)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(36 + samples, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(8000, 24)
  wav.writeUInt32LE(8000, 28)
  wav.writeUInt16LE(1, 32)
  wav.writeUInt16LE(8, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(samples, 40)
  return wav
})()

/** PRACTICE_STILLS=<folder> keeps a picture of every question, to look at. */
const STILLS = process.env.PRACTICE_STILLS
async function still(page: Page, name: string): Promise<void> {
  if (!STILLS) return
  await page.waitForTimeout(600)
  await page.screenshot({ path: join(STILLS, `${test.info().title.replace(/\W+/g, '-')}-${test.info().titlePath[1]}-${name}.png`), scale: 'css' })
}

const plain = (say: string): string => say.replaceAll('*', '')

function linesIn(value: unknown): Line[] {
  if (!value || typeof value !== 'object') return []
  return 'say' in value ? [value as Line] : Object.values(value).flatMap(linesIn)
}

function read(folder: string): Session {
  const session = JSON.parse(readFileSync(join(folder, 'session.json'), 'utf8')) as Session
  for (const line of linesIn([session.parts, session.end])) Object.assign(line, { audio: '/media/line.wav', duration: 0.05, mouth: [50, 50] })
  const pictures = join(folder, 'pictures')
  session.pictures = Object.fromEntries((existsSync(pictures) ? readdirSync(pictures) : []).map((name) => [name, `/media/${name}`]))
  return session
}

const folders = [join(ROOT, 'content/practice'), join(import.meta.dirname, 'scripts')].flatMap((parent) =>
  readdirSync(parent, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => join(parent, entry.name)),
)

interface Told {
  type: string
  solved?: number
  firstTime?: number
}

/** Opens the page as the app does. `real3D` loads the characters themselves; portraits stand in otherwise. Pictures come `late` by so many ms. */
async function open(page: Page, folder: string, message: object, { real3D = false, late = 0 } = {}): Promise<{ told: Told[]; problems: string[] }> {
  const told: Told[] = []
  const problems: string[] = []
  page.on('console', (entry) => entry.type() === 'error' && problems.push(entry.text()))
  page.on('pageerror', (error) => problems.push(error.message))
  await page.exposeFunction('tellTest', (json: string) => void told.push(JSON.parse(json) as Told))
  await page.addInitScript(() => {
    const view = window as unknown as Record<string, unknown>
    view.PracticeApp = { postMessage: (json: string) => (view.tellTest as (json: string) => void)(json) }
  })
  await page.route('**/*', async (route) => {
    const { origin, pathname } = new URL(route.request().url())
    if (origin !== HOME) {
      problems.push(`asked for ${route.request().url()}`)
      return route.abort()
    }
    if (pathname === '/practice-session/') {
      return route.fulfill({ path: join(BUILD, 'practice.html'), contentType: 'text/html', headers: { 'Content-Security-Policy': POLICY } })
    }
    if (pathname === '/media/line.wav') return route.fulfill({ body: SILENCE, contentType: 'audio/wav' })
    if (!real3D && pathname.includes('/avatarScene-')) return route.fulfill({ body: 'export {}', contentType: 'text/javascript' })
    if (late && pathname.startsWith('/media/')) await new Promise((done) => setTimeout(done, late))
    const path = pathname.startsWith('/media/') ? join(folder, 'pictures', pathname.slice(7)) : join(BUILD, pathname.replace('/static/react/', ''))
    if (existsSync(path)) return route.fulfill({ path, contentType: TYPES[extname(path)] ?? 'application/octet-stream' })
    problems.push(`not found: ${pathname}`)
    return route.fulfill({ status: 404 })
  })
  await page.goto(`${HOME}/practice-session/`)
  await expect.poll(() => told.map(({ type }) => type)).toEqual(['ready'])
  await page.evaluate((given) => {
    ;(window as unknown as { practiceSession: { open(message: unknown): void } }).practiceSession.open(given)
  }, message)
  return { told, problems }
}

/** Notes every line that is shown, and whatever overlaps while it is. Then hurries all of it. */
async function watch(page: Page): Promise<void> {
  await page.evaluate(() => {
    const view = window as unknown as { shown: string[]; overlaps: string[] }
    view.shown = []
    view.overlaps = []
    const box = (selector: string): DOMRect => document.querySelector(selector)!.getBoundingClientRect()
    const look = (): void => {
      const words = document.querySelector('#say')!.textContent!
      if (!words) return
      view.shown.push(words)
      const say = (what: string): void => void view.overlaps.push(`${what}: ${words}`)
      const [code, dock] = [box('#code'), box('#dock')]
      for (const board of document.querySelectorAll('.hung:not([hidden]) .board')) {
        const at = board.getBoundingClientRect()
        if (at.top < code.bottom + 4) say('the page is on the code')
        if (at.bottom > dock.top + 2) say(`the page is on the words by ${Math.round(at.bottom - dock.top)}`)
      }
      if (dock.bottom > innerHeight) say('the words leave the screen')
      if (box('#say').right > innerWidth) say('the words are too wide')
      const tray = document.querySelector('#tray')!
      if (tray.scrollWidth > tray.clientWidth + 1) say('the answers are too wide')
      for (const line of document.querySelectorAll('.ln')) if (line.scrollWidth > line.clientWidth + 1) say(`too wide: ${line.textContent}`)
    }
    new MutationObserver(look).observe(document.querySelector('#say')!, { childList: true })
    setInterval(() => document.querySelector<HTMLElement>('#app')!.click(), 60)
  })
}

const press = (page: Page, name: string): Promise<void> => page.getByRole('button', { name, exact: true }).click()
const hear = async (page: Page, line: Line): Promise<void> => {
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { shown: string[] }).shown), { intervals: [50], timeout: test.info().timeout / 4 })
    .toContain(plain(line.say))
}
const forget = (page: Page): Promise<unknown> =>
  page.evaluate(() => {
    const view = window as unknown as { shown: string[]; all?: string[] }
    view.all = [...(view.all ?? []), ...view.shown.splice(0)]
  })

async function swap(page: Page, one: number, other: number): Promise<void> {
  const lines = page.locator('#code button')
  await lines.nth(one).click()
  await lines.nth(other).click()
}

/** Answers a part, with each of its wrong answers first when `wrong`; of `call`, this wrong page. */
async function answer(page: Page, part: Part, wrong: number | null): Promise<void> {
  await hear(page, part.ask)
  await still(page, part.kind)
  switch (part.kind) {
    case 'put': {
      if (wrong !== null) {
        for (const [index, piece] of part.pieces.entries()) {
          if (index === part.right) continue
          await forget(page)
          await press(page, `Put ${piece.code} in the gap`)
          await hear(page, piece.reply)
          await hear(page, part.again)
        }
      }
      return press(page, `Put ${part.pieces[part.right].code} in the gap`)
    }
    case 'call': {
      const others = part.pages.filter((_, index) => index !== part.right)
      return press(page, wrong === null ? part.pages[part.right].label : others[wrong % others.length].label)
    }
    case 'find': {
      const tags = await page.locator('#code .t').evaluateAll((all) => all.map((tag) => tag.getAttribute('aria-label')!))
      const places = tags.map((label, index) => {
        const line = Number(/line (\d+)/.exec(label)![1]) - 1
        return [line, tags.slice(0, index).filter((other) => other.endsWith(`line ${line + 1}`)).length]
      })
      const at = ([line, index]: readonly (number | string)[]): number => places.findIndex(([l, i]) => l === line && i === index)
      if (wrong !== null) {
        for (const reply of part.wrong) {
          for (const place of reply.at) {
            await forget(page)
            await page.locator('#code .t').nth(at(place)).click()
            await hear(page, reply.reply)
            await expect(page.locator('#light g')).toHaveCount(0)
          }
        }
      }
      return page.locator('#code .t').nth(at(part.right)).click()
    }
    case 'match': {
      const now = [...part.start]
      for (const [index, line] of part.wanted.entries()) {
        if (now[index] === line) continue
        if (wrong !== null) {
          await forget(page)
          await press(page, 'Check')
          await hear(page, part.misplaced[index])
          await expect(page.locator('.astray')).toHaveCount(0)
        }
        const other = now.indexOf(line, index)
        ;[now[index], now[other]] = [now[other], now[index]]
        await swap(page, index, other)
      }
      return press(page, 'Check')
    }
  }
}

async function playThrough(page: Page, session: Session, wrong: number | null): Promise<string[]> {
  await watch(page)
  await press(page, 'Start')
  for (const part of session.parts) await answer(page, part, wrong)
  await hear(page, wrong === null ? session.end.all : session.end.some)
  await still(page, 'end')
  await forget(page)
  return page.evaluate(() => (window as unknown as { all: string[] }).all)
}

for (const folder of folders) {
  const name = folder.split('/').at(-1)!
  const opening = { version: 1, session: read(folder), solved: 0, firstTime: 0, sound: true, textScale: 1 }
  const { session } = opening

  test.describe(name, () => {
    for (const [width, height] of SIZES) {
      for (const wrong of [null, 0, 1]) {
        const how = wrong === null ? 'right' : `wrong, page ${wrong + 1}`
        test(`${width}x${height}, all ${how}`, async ({ page }) => {
          await page.setViewportSize({ width, height })
          const { told, problems } = await open(page, folder, opening)
          const shown = await playThrough(page, session, wrong)
          await expect.poll(() => told.at(-1)!.type).toBe('finished')

          const first = wrong === null ? 3 : 0
          expect(told.slice(1)).toEqual([
            ...[1, 2, 3].map((solved) => ({ version: 1, type: 'part', solved, firstTime: wrong === null ? solved : 0 })),
            { version: 1, type: 'finished', firstTime: first },
          ])
          const words = linesIn([session.parts, session.end]).map((line) => plain(line.say))
          expect(shown.filter((line) => !words.includes(line))).toEqual([])
          expect(await page.evaluate(() => (window as unknown as { overlaps: string[] }).overlaps)).toEqual([])
          expect(problems).toEqual([])
        })
      }
    }

    if (session.parts.some(({ kind }) => kind === 'match')) {
      test('on a slow phone the page that is wanted has its own height at once', async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 600 })
        await open(page, folder, opening)
        const slow = await page.context().newCDPSession(page)
        await slow.send('Emulation.setCPUThrottlingRate', { rate: 8 })
        await page.evaluate(() => {
          const view = window as unknown as { heights: number[] }
          view.heights = []
          const note = (): void => {
            const height = document.querySelector<HTMLElement>('#wanted iframe')?.offsetHeight
            if (height) view.heights.push(height)
            requestAnimationFrame(note)
          }
          note()
        })
        await playThrough(page, session, null)
        const heights = await page.evaluate(() => (window as unknown as { heights: number[] }).heights)
        expect(heights.length).toBeGreaterThan(0)
        expect([...new Set(heights)]).toEqual([heights.at(-1)])
        expect(await page.evaluate(() => (window as unknown as { overlaps: string[] }).overlaps)).toEqual([])
      })
    }

    const shows = session.parts.flatMap((part) => (part.kind === 'put' && part.pieces[part.right].code.startsWith('<img') ? [part] : []))
    for (const part of shows) {
      test('a photo that comes late does not push the page onto the words', async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 600 })
        await open(page, folder, { ...opening, solved: session.parts.indexOf(part) }, { late: 1000 })
        await page.click('#start')
        const piece = page.getByRole('button', { name: `Put ${part.pieces[part.right].code} in the gap`, exact: true })
        await piece.waitFor({ timeout: 15_000 })
        await page.waitForTimeout(1200) // by now every photo is there
        await piece.click()
        await expect(page.locator('#say')).toHaveText(plain(part.pieces[part.right].reply.say))
        await expect.poll(() => page.frameLocator('#own iframe').locator('img').first().evaluate((photo) => (photo as HTMLImageElement).offsetHeight)).toBeGreaterThan(40)
        const over = await page.evaluate(() => document.querySelector('#own .board')!.getBoundingClientRect().bottom - document.querySelector('#dock')!.getBoundingClientRect().top)
        expect(over).toBeLessThanOrEqual(2)
      })
    }

    test('with large text nothing is covered', async ({ page }) => {
      await page.setViewportSize({ width: 402, height: 760 })
      await open(page, folder, { ...opening, textScale: 1.3 })
      await playThrough(page, session, 0)
      expect(await page.evaluate(() => (window as unknown as { overlaps: string[] }).overlaps)).toEqual([])
    })

    if (name !== 'shelf') {
      test('the character is large and the large shape is seen beside the sign', async ({ page }) => {
        await page.setViewportSize({ width: 402, height: 680 }) // an iPhone, in Safari with its bars
        await open(page, folder, opening)
        await page.click('#start')
        await expect.poll(() => page.evaluate(() => document.querySelector<HTMLElement>('#stage')!.offsetHeight)).toBeGreaterThan(160)
        await page.waitForTimeout(1700) // it rises
        const seen = await page.evaluate(() => {
          const [moon, sign, sill] = ['#shape', '.board', '#sill'].map((each) => document.querySelector(each)!.getBoundingClientRect())
          const right = Math.min(moon.right, innerWidth)
          return (Math.min(moon.bottom, sill.top) - Math.max(moon.top, sign.bottom)) * (right - moon.left) + Math.max(0, sign.bottom - moon.top) * Math.max(0, right - Math.max(sign.right, moon.left))
        })
        expect(seen).toBeGreaterThan(8000) // of 31,000 square pixels
      })
    }

    test('with the characters themselves', async ({ page }) => {
      test.setTimeout(300_000) // CI draws the 3D without a graphics card, and several at once: over two minutes on a bad day
      await page.setViewportSize({ width: 402, height: 760 })
      const { told, problems } = await open(page, folder, opening, { real3D: true })
      await playThrough(page, session, null)
      await expect.poll(() => told.at(-1)!.type).toBe('finished')
      await expect(page.locator('#stage canvas.on')).toBeVisible()
      await expect(page.locator('#stage img')).toHaveCount(0)
      expect(problems).toEqual([])
    })

    test('only the right answer makes the page that is wanted', async ({ page }) => {
      await page.setViewportSize({ width: 402, height: 760 })
      const looks = await photograph(page, folder, session)
      const [same] = answersOf(session.parts[0])
      expect(await differ(page, await looks(same), await looks(same)), 'the same code twice').toBe(false)
      for (const part of session.parts) {
        const [right, others] = answersOf(part)
        const wanted = await looks(right)
        for (const code of others) expect(await differ(page, await looks(code), wanted), `looks right too: ${code.join(' ')}`).toBe(true)
      }
    })
  })
}

/** The code the right answer makes, and what every other answer makes. */
function answersOf(part: Part): [string[], string[][]] {
  switch (part.kind) {
    case 'put': {
      const code = codeAfter(part.start, part.before)
      const [line, at] = part.at
      const all = part.pieces.map(({ code: piece }) => code.map((text, index) => (index === line ? text.slice(0, at) + piece + text.slice(at) : text)))
      return [all[part.right], [code, ...all.filter((_, index) => index !== part.right)]]
    }
    case 'call':
      return [part.run, part.pages.flatMap((page) => (page.made ? [page.made.by] : []))]
    case 'find':
      return [part.fixed, [codeAfter(part.start, part.before)]]
    case 'match': {
      const swapped = part.wanted.flatMap((line, one) =>
        part.wanted.flatMap((other, two) => {
          if (two <= one || line === other) return []
          const code = [...part.wanted]
          ;[code[one], code[two]] = [code[two], code[one]]
          return [code]
        }),
      )
      return [part.wanted, swapped]
    }
  }
}

/** Whether the eye can tell two photographs apart: a browser draws a soft gradient a shade off now and then. */
async function differ(page: Page, one: Buffer, other: Buffer): Promise<boolean> {
  return page.evaluate(async (photos) => {
    const [a, b] = await Promise.all(
      photos.map(async (photo) => {
        const picture = new Image()
        picture.src = `data:image/png;base64,${photo}`
        await picture.decode()
        const { width, height } = picture
        const canvas = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!
        canvas.drawImage(picture, 0, 0)
        return { width, height, dots: canvas.getImageData(0, 0, width, height).data }
      }),
    )
    if (a.width !== b.width || a.height !== b.height) return true
    return a.dots.reduce((count, value, index) => count + Number(Math.abs(value - b.dots[index]) > 40), 0) > 60
  }, [one.toString('base64'), other.toString('base64')])
}

/** Photographs the page a code makes: the cover stands over the page a session ends with. */
async function photograph(page: Page, folder: string, session: Session): Promise<(code: string[]) => Promise<Buffer>> {
  return async (code) => {
    const fresh = await page.context().newPage()
    await fresh.emulateMedia({ reducedMotion: 'reduce' })
    await fresh.setViewportSize({ width: 402, height: 760 })
    const find = { ...session.parts[0], who: 'shard', kind: 'find', fixed: code, right: [0, 0], found: session.end.all, wrong: [], after: [] }
    await open(fresh, folder, { version: 1, session: { ...session, parts: [find, find, find] }, solved: 0, firstTime: 0 })
    // Only the page: nothing in front of it, and nothing that moves behind its corners.
    await fresh.evaluate(() => {
      for (const part of document.querySelectorAll<HTMLElement>('#cover, #shape, #dock, #light')) part.style.setProperty('display', 'none', 'important')
    })
    await fresh.frameLocator('#own iframe').locator('body').evaluate((body) => Promise.all([
      body.ownerDocument.fonts.ready,
      ...[...body.querySelectorAll('img')].map((picture) => picture.decode().catch(() => null)), // one is missing on purpose
    ]).then(() => null))
    const photo = await fresh.locator('#own .page').screenshot()
    await fresh.close()
    return photo
  }
}

test('a page shows its own styles and runs nothing', async ({ page }) => {
  const folder = folders[0]
  const session = read(folder)
  const code = [
    '<p style="color: rgb(1, 2, 3)">Hello</p>',
    '<script>top.ran = true</script><img src="x" onerror="top.ran = true">',
    '<a href="javascript:top.ran = true">Away</a>',
  ]
  const last = { ...session.parts[2], after: [{ does: [{ code }] }] }
  const { problems } = await open(page, folder, { version: 1, session: { ...session, parts: [session.parts[0], session.parts[1], last] } })
  const frame = page.frameLocator('#own iframe')
  await expect(frame.getByText('Hello')).toHaveCSS('color', 'rgb(1, 2, 3)')
  await frame.getByText('Away').evaluate((link: HTMLElement) => link.click())
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => 'ran' in window)).toBe(false)
  expect(problems.filter((problem) => /not found|asked for/.test(problem) && !problem.includes('/practice-session/x') && !problem.endsWith('/x'))).toEqual([])
})
