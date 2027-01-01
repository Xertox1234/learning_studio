# Practice Sessions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Three quick jobs" on the phone app's Practice tab: full-screen sessions of about two minutes in which the talking 3D tutors set three jobs and the learner's code really changes a page.

**Architecture:** A session is a script in git. A command checks it, joins it with its recordings and stores it as a `PracticeSession`. The server gives it out as a round. The app opens a page of our own site in a web view, hands it the session, and reports progress; the page never sees the sign-in.

**Tech Stack:** Django 6.1, Wagtail 8.1, PostgreSQL; TypeScript 6, Vite 8, three.js, Vitest, Playwright; Flutter 3.47.9, Riverpod 3, `webview_flutter ^4.14.1`.

**Spec:** `docs/superpowers/specs/2026-12-31-practice-sessions-design.md`
**Model to match:** `/Volumes/U34Bolt/learning_studio/keep/practice-sample-3/out/` ("the sample"; its script is at the end of `index.html`). It is a throwaway: port its look, timings and words, not its structure.

**Phone check (Task 0), simulator half done 2026-12-31.** iPhone 17 Pro simulator, iOS 26.5: the café opens over plain http with no extra setting, draws at about 60 frames a second once loaded, and plays to the end; a drag moves only the tag. **Passed on the owner's iPhone the same day:** "I played it on my phone and I like it"; heard on silent; then "Yes, start building". Warmth was not mentioned. Two things learned:

- **A tap was lost.** After a dragged element is taken out of the page, an iPhone web view drops the next tap. One line cures it: `document.addEventListener('touchstart', () => {}, { passive: true })`. Chromium doesn't show the fault, so the browser test can't catch it.
- **The web view keeps old pages.** The player's page must be sent with `Cache-Control: no-cache`; its scripts have hashed names and may be kept.

## Global Constraints

- **Nothing after Task 0 is built until Task 0 has passed on the owner's iPhone.**
- Ten free rounds in total; a session is one round; Alto's own practice stays free. Nothing is written to `PracticeAnswer`.
- The words shown are the words recorded. No voice over a still face, Reduce Motion included.
- The page shown is what the code does, drawn in a sandboxed frame that runs no script and cleaned by `cleanPage`.
- The sign-in never enters the page.
- Alto asks `put`, Orb `call`, Shard `find`, Joe `match`. Three parts, three different kinds.
- No lives, countdowns, lost points or buzzer. Nothing told by sound or colour alone.
- Targets at least 44 points high; tags in `find` at least 35 when the screen is 600 high or less.
- Effects are the "Little robot" sounds at 0.35 of full volume.
- App copy is exactly as the spec quotes it. No price and no promise about one.
- HTML sessions only. The player has room for CSS: six lines, two groups.
- Orb and Shard are never recorded with plain text to speech. Credits are quoted, and the owner agrees, before any recording.
- `manage.py` below means `DJANGO_SETTINGS_MODULE=learning_community.settings.development .venv/bin/python manage.py`, with Docker running.
- Never commit `.superpowers/`, `mobile/ios/Podfile.lock` or `mobile/ios/Runner.xcworkspace/`. Large files go under `/Volumes/U34Bolt/learning_studio/`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Parts 1, 2 and 3 are one pull request each, after one `/code-review` pass and `main`'s CI steps for what they touch. Merging is asked each time; the next part starts from `main`.

## Review Focus

1. A recording that doesn't load or stalls halfway: the words stay for their time and the session goes on (Task 4).
2. A phone call or a switch of app while a character talks, during a drag, or between two lines: everything stops, and a tap goes on from there (Tasks 4 and 9).
3. Closed on the last line, after the last job: the round is finished, not left open (Tasks 6 and 9).
4. A session taken out of use or loaded again while someone is halfway: they get a round that works (Task 7).
5. A second tap or drag while an answer is being shown: it is ignored, and "first time" is counted once (Task 5).

## The three contracts

Fixed here. A change to one is a change to this plan.

### 1. The script: `content/practice/<slug>/session.json`

```ts
interface Script {
  format: 1
  title: string            // "Opening night at Moon Café"
  intro: string            // one line on the cover
  look: {
    sky: [string, string, string]; sill: [string, string]   // colours, #rrggbb
    shape: { picture: string; glow: string } | { path: string; fill: string; glow: string }   // a file in pictures/, or an SVG path in a 100 x 100 box
    frame: 'wood' | 'none'   // what the page hangs in; its picture and the chains belong to the player
    page: string           // styling of the page that is not shown, plain CSS
  }
  parts: [Part, Part, Part]
  end: { all: Line; some: Line }   // three of three first time; otherwise
}
interface Line { say: string; mood?: Expression; gesture?: AnyGesture; who?: Who }  // *stars* mark the bright words; who: only when it isn't the part's own character
interface Step { line?: Line; does?: Effect[] }   // runs together; the next waits for both
type Effect =
  | { code: string[] }                    // the code becomes this at once
  | { type: number; text: string }        // typed into that line; a new line if it is the next number
  | { link: number; to: string; piece?: string }   // light from a line, or a piece of it, to these words on the page
  | { draw: string }                      // strokes of these elements are drawn
  | { sway: true } | { light: 'down' | 'up' }

interface PartBase {
  start: string[]          // the whole code when the part opens: a part never needs the one before it
  before: Step[]           // what happens before the question
  ask: Line
  after: Step[]            // once it is right; the last line hands over by name
}
type Part =
  | PartBase & { who: 'alto'; kind: 'put'; at: [number, number]   // line, character: where the gap is
      pieces: { code: string; reply: Line; to: string }[]; right: number; again: Line }
  | PartBase & { who: 'orb'; kind: 'call'; run: string[]; fresh: [number, string]  // line, the new piece
      pages: { code: string; label: string; made?: { by: string[]; fresh: [number, string]; reply: Line } }[]
      right: number; go: Line; knew: Line; found: Line; to: string }   // `made`: on each wrong page, the whole code that would have made it
  | PartBase & { who: 'shard'; kind: 'find'; right: [number, number]; found: Line; fixed: string[]   // line, and which tag on it
      wrong: { at: [number, number, string][]; reply: Line }[] }   // covers every other tag: line, which tag, the words on the page it lights up
  | PartBase & { who: 'joe'; kind: 'match'; wanted: string[]
      misplaced: Record<number, Line>; right: Line }   // by line of `wanted`: said when it is the first one out of place
```

- The code at the question is `start` with `before` played, worked out by `codeAfter(start, steps)`. `find` and `match` ask about that code; `put` puts the gap into it. Lines and characters count from 0.
- In `call`, `run` stands in the code panel while the question is asked, with the new piece lit, but the page doesn't show it until the pick. In `find`, `fixed` comes after `found` is said. The `end` lines are said by the third part's character.
- The code when a part is done is: `put`, the right piece in the gap; `call`, `run`; `find`, `fixed`; `match`, `wanted`. It need not be the next part's `start`: the player swaps it with a sway.
- Pictures are files in `content/practice/<slug>/pictures/`. Code names them plainly (`<img src="cat.webp">`), and the player puts in the real address. A name with no file is a broken picture, which is what "one that is missing" needs. A form is shown and never sent. Both were checked against sessions 5 and 12 of the spec.

### 2. The round: `POST /api/v1/learning/play/rounds/` with `{"activity": "session", "subject": "mix"}`

`round.session` is the script with each `Line` replaced by `{say, mood, gesture, audio, duration, mouth}` and `pictures: {name: address}` added. `audio` is a full address. `mouth` is pairs of 0 to 100 (open, round), 30 a second, as in lesson voices; for Orb and Shard "open" is how loud the voice is. `round.length` is 3. Puzzle rounds have `session: null`.

`GET /api/v1/learning/play/` gains `"sessions": true|false`; its subjects lose `films`.

### 3. Between app and page, version 1

The app calls `window.practiceSession.open(message)` once, then `pause()` when it goes to the back. The page calls `PracticeApp.postMessage(json)`.

| Way | Message |
|---|---|
| app to page | `{version: 1, session, solved, firstTime, sound, textScale, insets: {top, bottom}}` (`textScale`: the phone's text size, 1 is normal; `insets`: what the phone keeps for its clock and its edges, in points; a web view follows neither by itself) |
| page to app | `{version: 1, type: 'ready'}` |
| | `{version: 1, type: 'part', solved, firstTime}` after each right answer |
| | `{version: 1, type: 'finished', firstTime}` after the last line |
| | `{version: 1, type: 'close'}`, `{version: 1, type: 'sound', on}`, `{version: 1, type: 'failed'}` |

## Files

- `content/practice/moon-cafe/session.json`; `content/practice/README.md` (the format, and how to record)
- `frontend/practice.html`, `frontend/src/practice/`: `script.ts` types and `codeAfter`; `clock.ts` waiting that can be paused and hurried; `voice.ts`; `effects.ts` sounds; `pageFrame.ts` the page; `stage.ts` code panel, shape, light, line of light; `cast.ts` characters; `questions/{put,call,find,match}.ts`; `play.ts` the run of a session; `main.ts` the messages; `practice.css`
- `frontend/src/components/tutor/avatarScene.ts`: a body that holds still while the face lives
- `frontend/tests/practice/sessions.spec.ts`, `frontend/playwright.practice.config.js`
- `apps/frontend/views.py`: `practice_session_page`
- `apps/blog/practice_sessions.py` checking and serialising; `apps/blog/course_import/sessions.py` loading; commands `check_sessions`, `load_session`; `PracticeSession` in `apps/blog/models.py`
- `apps/api/services/play.py`, `apps/api/views/play.py`, `apps/learning/models.py`
- `mobile/lib/features/practice/screens/session_round_screen.dart`, `services/session_page.dart`, and the files that name films

---

## Part 0: does it work on a phone?

### Task 0: The sample inside a real app (throwaway, nothing committed)

**Files:** a bare Flutter app in `/Volumes/U34Bolt/learning_studio/tmp/webview-check/`, with `webview_flutter ^4.14.1` and one full-screen web view on `http://192.168.0.155:8090/cafe2/`.

- [ ] **Step 1:** Build it with inline media playback on and no tap needed for media (`WebKitWebViewControllerCreationParams`), scrolling and zooming off. Run it in the simulator. Expected: the café opens and can be played through. If plain http is refused, find the narrowest debug-only setting that allows it and note it for Task 9.
- [ ] **Step 2:** Add a second page to the check with one line played by an `<audio>` element and one by Web Audio, each with its own button, so that the silent switch can be judged for both.
- [ ] **Step 3:** Put it on the owner's iPhone (empty entitlements file, wildcard profile; see the memory note on trial copies) and ask them to try: does it run smoothly; are the voices heard after Start; are both test lines heard **with the phone on silent**; does dragging move only the tag; does the phone get hot.
- [ ] **Step 4:** Write the answers at the top of this plan.

| If | Then |
|---|---|
| all good | go on as planned |
| **the result, 2026-12-31, owner's iPhone: "silent mode has no effect", so both are heard** | voices as planned in Task 4; the app sets no audio session of its own for a session. Listen again in the real app (Task 9): there the puzzle sounds set a session that does follow the silent switch |
| only `<audio>` is heard on silent | as planned: voices use `<audio>` (Task 4) |
| neither is heard on silent | the app sets the playback audio session while a session is open; take `setFilmPlaying` from PR 346 (Task 9) |
| it stutters | lower the pixel ratio and drop the bloom in the player, and try again before anything else |
| still not good enough | stop: the approach goes back to the owner |

---

## Part 1: the player (branch `feat/practice-player`)

### Task 1: The script format and Moon Café as data

**Files:** Create `apps/blog/practice_sessions.py`, `apps/blog/management/commands/check_sessions.py`, `content/practice/moon-cafe/session.json`, `content/practice/README.md`; test `apps/blog/test_practice_sessions.py`.

**Interfaces — Produces:** `read_script(folder: Path) -> tuple[dict[str, Any], list[Problem]]` (`Problem` from `course_import.files`); `lines_of(script) -> Iterator[tuple[str, dict]]`, each line with who says it; `spoken(say: str) -> str`, the words without stars. Python is the only checker: the player trusts what it is given.

- [ ] **Step 1: Write the failing tests.** `test_moon_cafe_is_fine` (`read_script` gives no problems), and one test per refusal, each changing a copy of Moon Café: unknown field; `format` not 1; two parts of the same kind; a kind with the wrong character; `right` out of range; two pieces the same; a wrong page in `call` without `made`, or with it on the right one; a `made.by` that is the same as `run`; a tag in `find` without a reply, or named twice; `right` that is not a tag; two wrong answers of one part with the same words, unless `find` lists them together; a line of `wanted` without words in `misplaced`; `match` whose starting lines are not `wanted` in another order; a `link` to a line that isn't there; a `type` into a line that isn't there; more than six lines of code, or more than five in `find`; a colour that isn't `#rrggbb`; a shape path with characters other than path letters, digits, spaces, `,`, `.` and `-`; `</style`, `@import` or `url(` in `look.page`; a picture over 200 KB or not WebP, PNG or JPEG.
- [ ] **Step 2:** Run `manage.py test apps.blog.test_practice_sessions`. Expected: FAIL, no module `practice_sessions`.
- [ ] **Step 3:** Implement with `Fields` and `FileProblems`, as `course_import/voices.py` does. Write Moon Café from the sample's `run()`: same words and code, but with a reply of its own for each wrong answer in parts 2 and 3 (new words, shown to the owner before they are recorded). Part 1 starts from `[""]` and types the heading, Soup and Bread. Part 2 starts from part 1's result. The tea and the tag left open are part 3's `before`, still said by Orb through `who`.
- [ ] **Step 4:** `check_sessions` checks every folder of `content/practice/`, prints each problem and exits 1 on any. Add it to `backend-ci.yml` after the migration check.
- [ ] **Step 5:** Run the tests and `manage.py check_sessions`. Expected: PASS; "1 session is fine."
- [ ] **Step 6:** Commit `feat: practice sessions are scripts, and Moon Café is the first`.

### Task 2: A face that lives while the body holds still

**Files:** Modify `frontend/src/components/tutor/avatarScene.ts`; test beside the existing tutor tests.

**Interfaces — Produces:** `AvatarScene.setBodyStill(still: boolean): void`. With it on, the clip eases to rest and gestures are not played; mouth, glow, blinking and gaze go on, and frames keep coming. `setPaused` is unchanged and wins when both are on.

- [ ] **Step 1: Write the failing tests:** with the body still, the mouth shape is asked for on each frame; `playGesture` starts no clip; turning it off plays `idle` again; pause and resume while it is on shuts and reopens the mouth; without it, a paused scene behaves as before (existing tests stay as they are).
- [ ] **Step 2:** Run `npx vitest run src/components/tutor`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. Reuse the settling fade; don't stop the animation loop.
- [ ] **Step 4:** Run again: PASS. Commit `feat: a tutor can hold still and still talk`.

### Task 3: The page, in its frame

**Files:** Create `frontend/src/practice/script.ts`, `frontend/src/practice/pageFrame.ts`; tests beside them.

**Interfaces — Produces:** `codeAfter(start: string[], steps: Step[]): string[]`; `createPageFrame(host: HTMLElement, look: string, pictures: Record<string, string>): PageFrame` with `show(code: string[]): void`, `boxOf(words: string): DOMRect | null` in window coordinates, `strokes(selector: string): HTMLElement[]`, `ready: Promise<void>`.

- [ ] **Step 1: Write the failing tests:** `codeAfter` types into a line, adds a line and replaces the code; `<s>`, `<small>`, a form control and `style="…"` survive `show`; a script, an `onerror` and a frame don't; an unclosed `<s>` keeps the tree the parser gave it (two nested `s`, everything after inside); a known picture gets its address and an unknown name is left alone; the frame's `sandbox` is exactly `allow-same-origin`.
- [ ] **Step 2:** Run `npx vitest run src/practice`. Expected: FAIL.
- [ ] **Step 3:** Implement as `LinkedPage.tsx` does: one `srcdoc` loaded once, its policy first (`default-src 'none'; style-src 'unsafe-inline'; img-src <picture addresses>; form-action 'none'`), then `parseFromString`, `cleanPage`, and nodes moved in, never written out and parsed again.
- [ ] **Step 4:** Run again: PASS. Commit `feat: the page of a practice session`.

### Task 4: Time and voices

**Files:** Create `frontend/src/practice/clock.ts`, `voice.ts`, `effects.ts`; the six WAV files from `mobile/assets/sounds/` into `frontend/src/practice/sounds/`; tests.

**Interfaces — Produces:**
- `createClock(): Clock` with `wait(ms: number): Promise<void>`, `pause()`, `resume()`, `hurry()` (ends the waits running now; nothing while paused), `paused: boolean`
- `createVoice(clock: Clock): Voice` with `unlock(): Promise<void>` (in the Start tap), `prepare(lines: SpokenLine[])`, `say(line: SpokenLine): Promise<void>` (ends with the line, or at `hurry()`), `mouth(): readonly [number, number]`, `setSound(on: boolean)`
- `createEffects(): Effects` with `play(name: 'tick' | 'place' | 'lift' | 'right' | 'wrong' | 'done')`, `setSound(on: boolean)`

Voices use one `<audio>` element, as `sayLine.ts` does: no request to the media host from script, so no cross-origin rule is needed, and `mouth` comes from the stored track. The browser's own voice is never used: it isn't Orb's or Shard's.

- [ ] **Step 1: Write the failing tests** (fake timers and a stub audio element): a wait stops while paused and keeps what was left; `say` ends when the recording ends; **a recording that errors, never starts within 4 seconds or stalls for 4 seconds leaves the line up for its `duration` and then ends**; a paused line isn't a stalled one; `mouth()` is `[0, 0]` when nobody speaks and when the recording failed; sound off keeps the timing the same; a second `say` ends the first.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement; take `mouthAt` from `lessonVoice.ts`. **Step 4:** Run: PASS.
- [ ] **Step 5:** Commit `feat: voices and pauses of a practice session`.

### Task 5: The four questions

**Files:** Create `frontend/src/practice/questions/put.ts`, `call.ts`, `find.ts`, `match.ts`; tests.

**Interfaces — Produces:** each exports `ask(part, stage: Stage): Promise<{ firstTime: boolean }>`, which ends when the answer is right. `Stage` (Task 6 makes the real one; tests use a small stand-in) has `code`, `tray` and `page` elements, `show(code)`, `say(line)`, `link(effect)`, `effect(name)`, `wait(ms)`.

- [ ] **Step 1: Write the failing tests.**
  - `put`: a tap on a piece and a drag to the gap both place it; a drop elsewhere takes it home and counts as nothing; a wrong piece runs, gets its reply, comes out again, and `again` is said; `firstTime` is false after one wrong.
  - `call`: the three pages are buttons with their labels; the pick shows `run`; right says `knew` and the part is done; wrong says `found`, then shows that page's `made.by` with its `fresh` piece lit and a line of light, says its `reply`, and goes back to `run`; the wrong pages that were not picked are never explained.
  - `find`: every tag is a button and nothing else is; the buttons are at least 44 points high and wide (35 high on screens of 600 or less) and never overlap; a wrong tag is marked with a sign and not only a colour, and gets its own reply, which says what that tag does; the right one ends it, and `fixed` changes only that tag.
  - `match`: the wanted page stands beside the learner's; lines swap by drag, or by tapping one and then another; each move redraws the learner's page; **the answer is right when the two pages are the same, whatever the order of equal lines**; Check says the `misplaced` line for the first one out of place.
  - all: **a second tap while an answer is being shown does nothing**; every button has a name a screen reader can say.
- [ ] **Step 2:** Run. Expected: FAIL. **Step 3:** Implement, porting `drag` from the sample. In `match` the two pages are half-width and scaled down; there is no tray. **Step 4:** Run: PASS.
- [ ] **Step 5:** Commit `feat: the four questions of a practice session`.

### Task 6: The player and its page

**Files:** Create `frontend/practice.html`, `stage.ts`, `cast.ts`, `play.ts`, `main.ts`, `practice.css`, `frontend/playwright.practice.config.js`, `frontend/tests/practice/sessions.spec.ts`; modify `frontend/vite.config.js` (input `practice`), `frontend/scripts/check-colours.mjs` (allow `src/practice/practice.css`, whose colours are a session's own), `apps/frontend/views.py`, `learning_community/urls.py`, `.github/workflows/e2e.yml`; tests in `apps/frontend/tests.py` and `play.test.ts`.

**Interfaces — Produces:** address `/practice-session/`, name `practice-session`; `window.practiceSession` and the messages of contract 3; `play(session, from: {solved, firstTime}, app: AppLink): Promise<void>`.

- [ ] **Step 1: Failing Django tests:** the address serves `practice.html` from the build; 503 without a build; its policy is exactly `PRACTICE_SESSION_CSP`; neither site policy is added; it sets no cookie; it is sent with `Cache-Control: no-cache`; only GET and HEAD.

```python
# {media} is the origin of MEDIA_URL when it is another host, else nothing.
PRACTICE_SESSION_CSP = (
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data: blob: {media}; media-src 'self' {media}; font-src 'self'; "
    "connect-src 'self'; frame-src 'self'; form-action 'none'; base-uri 'none'; "
    "frame-ancestors 'none'"
)
```

- [ ] **Step 2: Failing player tests** (`play.test.ts`, characters and voice stubbed): messages come in the order ready, part, part, part, finished; **`part` with `solved: 3` is sent before the last line, so closing during it loses nothing**; opened with `solved: 1` it starts at part 2 from that part's own code, with `firstTime` carried on; an unknown `version` or an error inside answers `failed`; `pause()` stops clock, voice and character, and the pause button resumes; when a character can't be drawn its portrait stands there and the session goes on.
- [ ] **Step 3:** Run both. Expected: FAIL.
- [ ] **Step 4:** Implement. `main.ts` adds the passive `touchstart` listener described under "Phone check", with a comment that says why, and a test that it is there. Port the sample's layout and its media queries, the hand-over of characters (the next one is loaded early, the old one disposed), and the line of light, with `boxOf` for its far end. Only the characters of this session are downloaded. Add what the sample lacks: a close button, Joe, and large text up to where the words would cover the page. Shard is drawn with `setGlow(0.18)` here; lessons keep their own. With Reduce Motion use `setBodyStill`; Shard's rings glow without spreading. Without an app (`PracticeApp` missing) the page shows nothing but "This page is part of the Learning Studio app."
- [ ] **Step 5: The browser test.** `sessions.spec.ts` serves the build and stands in for the app. For each folder of `content/practice/`, plus the test scripts in `frontend/tests/practice/scripts/` (one `match` part, one with a CSS layout), at 375x600, 390x664, 402x760 and 440x860:
  - played all right and then with every wrong answer once: it finishes, no error in the console, nothing blocked by the policy;
  - the words shown are the words of the script;
  - nothing overlaps: code, page, words and answers;
  - **each answer's page is photographed: only the right one looks like the page of the finished part**;
  - an inline style shows in the frame, and a script put there in the test does not run.

  Without recordings the test gives lines a silent MP3 and short lengths. Sessions run side by side, in about a minute.
- [ ] **Step 6:** Run `npm run build`, `npm run lint`, `npx vitest run`, `npx playwright test -c playwright.practice.config.js` and `manage.py test apps.frontend`. Expected: all PASS. Add the browser test to `e2e.yml`.
- [ ] **Step 7:** Play it by hand with the café's recordings beside the sample, and compare the two. Put it at `http://192.168.0.155:8090/player/` for the owner, with a stand-in for the app. Commit `feat: the practice session player`.
- [ ] **Step 8:** `/code-review` (the page and its policy are security code), fixes, pull request.

---

## Part 2: the server (branch `feat/practice-sessions-server`)

### Task 7: Sessions as an activity

**Files:** Create `apps/blog/course_import/sessions.py`, command `load_session`; modify `apps/blog/models.py`, `apps/blog/wagtail_hooks.py` if snippets are registered there, `apps/learning/models.py`, `apps/api/services/play.py`, `apps/api/views/play.py`; migrations in `blog` and `learning`; tests `apps/blog/test_practice_sessions.py`, `apps/api/tests/test_play.py`.

**Interfaces**
- Consumes: `read_script`, `lines_of`, `spoken` (Task 1); `_recordings`, `_stored` from `course_import/voices.py`, made public as `recordings` and `store_recording(sound, folder)`.
- Produces: `PracticeSession(slug, title, script, position, in_use)`; `load_session(folder: Path, recordings: Path, *, dry_run=False) -> tuple[PracticeSession, int]`; `session_as_json(session, absolute) -> dict` (contract 2); `PracticeRound.SESSION = "session"`, `PracticeRound.session` (foreign key, `SET_NULL`), `length` 3.

- [ ] **Step 1: Failing loader tests:** the café with stand-in recordings is stored, files by the hash of what is in them; a missing recording, a recording whose `mouth` isn't as long as it, or a missing picture stops everything with nothing saved; loading twice adds no file; a new one goes last and is **not** in use; loading again keeps `position` and `in_use`; two characters may say the same words, so recordings are in a folder for each: `<recordings>/<who>/`.
- [ ] **Step 2: Failing play tests:** a new user gets the first by `position`, then the next; when all are played, the one played longest ago; not in use is never given; the `subject` sent is ignored and stored as `mix`; ten free rounds count sessions and puzzles together; an unfinished session comes back with its `solved` and `first_time`; **taken out of use, or deleted, while unfinished: a new round takes its place**; **loaded again while unfinished: the same round goes on with the new script**; the third part finishes it; Alto's next set is the same before and after; `sessions` in the overview is true only with one in use; the number of queries doesn't grow with the number of sessions.
- [ ] **Step 3:** Run both modules. Expected: FAIL.
- [ ] **Step 4:** Implement. Take the two `timing_problem` rules on length and mouth into a helper that needs no `starts`. The Wagtail form shows title, position and in use; the script is read-only.
- [ ] **Step 5:** Run again: PASS. Commit `feat: practice sessions on the server`.

### Task 8: Films out of practice

**Files:** Delete `add_recap_films.py`, `test_practice_films.py`; modify `play.py` (service and view), both `models.py`, `lesson_videos.py`, `test_lesson_videos.py`, `test_play.py`, `CLAUDE.md`.

- [ ] **Step 1:** Change the tests first: starting `film` is a 400; subjects have no `films`; a round has no `film`; a chapter with only films is no subject.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Remove `FILM`, `_next_film`, `Subject.films`, `Content.films`, `practice_film_as_json` and `PracticeFilm`. Keep `film_question` only if recaps still use it. Migrations in this order: `learning` deletes film rounds and drops `film` and the choice; then `blog`, depending on it, deletes `PracticeFilm`. The recap films themselves are not touched.
- [ ] **Step 4:** Run `manage.py makemigrations --check blog learning`, `manage.py migrate`, `manage.py test`, `.venv/bin/mypy apps/ --config-file=mypy.ini`, `pre-commit run --all-files` twice. Expected: all PASS. The local site's lessons still play their recaps.
- [ ] **Step 5:** Rewrite the CLAUDE.md entry "Practice at any time" for sessions: where scripts are, `check_sessions`, `load_session`, and that `/practice-session/` is security code. Commit `feat: practice no longer uses course films`. `/code-review`, pull request.
- [ ] **Step 6, after merging:** load Moon Café on the local site from the approved recordings and switch it on. `cut.py` gives `voice.json`; a small script beside it writes one `.json` for each line, with the loudness track for Orb and Shard. The new replies to wrong answers are recorded first: on the owner's yes to the words and the count.

---

## Part 3: the app (branch `feat/practice-sessions-app`)

### Task 9: The session screen

**Files:** Create `services/session_page.dart`, `screens/session_round_screen.dart`; modify `pubspec.yaml`, `models/play.dart`, `services/play_service.dart`, `services/play_sounds.dart`, `screens/round_screen.dart`, `widgets/any_time.dart`, `widgets/round_end.dart`; delete `assets/tutor/film.webp`; tests in `mobile/test/features/practice/`.

**Interfaces — Produces:** `enum PlayActivity { puzzles, session }`; `PlayOverview.sessions`; `PlayRound.session` (`Map<String, dynamic>?`, passed on unread); `abstract class SessionPage` with `Stream<PageMessage> messages`, `open(...)`, `pause()`, `Widget view` (the real one wraps `WebViewController`, tests use a fake).

- [ ] **Step 1: Failing tests for the tab:** "Three quick jobs", "With the tutors. About 2 minutes." comes first; the subjects stand under Quick puzzles; with no session the card is gone; with sessions and no subject it stands alone.
- [ ] **Step 2: Failing tests for the screen:** the session is sent after `ready`, with `solved`, `firstTime`, the sound choice and the phone's text size; each `part` is reported; **`solved: 3` and then close ends as a finished round**; `finished` opens the end page, "Two of three first time" and "All three first time"; the end page offers "Another round", "Quick puzzles" and "Done"; `close` earlier goes back to the tab and uses nothing up; `failed`, a page that can't load, and 15 seconds without `ready` show "This could not be opened", Try again and Close; going to the back calls `pause()`; the sound choice is kept, apart from the puzzle sounds; a message that isn't JSON or has another version is ignored; any address but the page's own is refused; no message to the page holds a token.
- [ ] **Step 3:** Run `flutter test test/features/practice`. Expected: FAIL.
- [ ] **Step 4:** Implement. The page's address is `/practice-session/` on the origin of `API_BASE_URL`. The session goes in through `runJavaScript` with `jsonEncode`, never pasted into code by hand. A black-blue screen with Close stands until `ready`. Turn on inline media, no tap needed for media, no zoom, no back swipe inside the page. Bring from PR 346: effects at 0.35, the screen kept on, and `setFilmPlaying` only if Task 0 showed it is needed.
- [ ] **Step 5:** Run `flutter analyze` and `flutter test`. Expected: clean; all PASS. Build for Android.
- [ ] **Step 6:** Play a whole session in the simulator and on an Android emulator against the local server: the first tap after a drag, right, wrong, closed and gone on with, the tenth round, large text, Reduce Motion, VoiceOver's order.
- [ ] **Step 7:** Update `mobile/README.md`. Commit `feat: practice sessions in the app`. `/code-review`, pull request.
- [ ] **Step 8: The owner plays it on their iPhone:** sound, silent, the drag, warmth, the puzzle sounds at their new level. **Nothing more is recorded before their yes.**
- [ ] **Step 9:** Ask to close PR 346. It is closed only on their yes; its branch stays.

---

## After that: the other eleven sessions

Not tasks yet: each batch of three or four waits for the owner. For each batch:

1. Write the scripts; `check_sessions` and the browser test pass.
2. The owner sees a still of each place and reads the words.
3. Quote the credits (about 900 a session); record on their yes: Orb and Shard from their picks, Alto and Joe as for lessons; check accents, and that every word is heard.
4. Load them switched off. The owner plays each one, and it is switched on at their word.
