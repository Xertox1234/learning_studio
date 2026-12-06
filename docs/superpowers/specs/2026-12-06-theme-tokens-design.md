# Three-theme colour tokens: design

Date: 2026-12-06. Project 2 of the lesson-card redesign (1 hints, 2 theme tokens, 3 card restyle).

## Intent

The app moves from two themes (light, dark) to three: **frost** (light), **graphite** (neutral dark) and **midnight** (navy, the lead theme). The owner's rule: "done properly, there should be no hard coded values". Every colour in the React app comes from one set of tokens, so a theme is one switch of variables. The redesigned pages (project 3 onwards) build on these tokens instead of adding new colours.

## What the learner sees (decided by the owner)

The three themes keep their internal names in code, tokens and DESIGN.md, but the learner sees different labels. Get this mapping right everywhere:

| Label in the UI | Design | Internal name (`data-theme`, profile value, tokens) |
|---|---|---|
| **Light** | the white design | `frost` |
| **Dark** | the Blue design (navy) | `midnight` |
| **Ultra Dark** | the near-black design | `graphite` |

The UI shows only Light, Dark and Ultra Dark, in that order. "Blue", "frost", "midnight" and "graphite" never appear as labels. Note that the canvas boards named `…Dark` show graphite, which is Ultra Dark in the UI; the Blue boards are what "Dark" looks like.

First visit, nothing saved: follow the device (owner's decision). A device in light mode gets Light (`frost`); one in dark mode gets Dark (`midnight`).

## Goals

- One token file defines every colour role for all three themes.
- Every component and page in `frontend/src` (outside `src/forum`) uses role tokens only: no Tailwind palette classes (`bg-gray-*`, `text-blue-*`, `bg-white` and so on), no `dark:` variants, no hex, `rgb()` or `hsl()` literals in JSX, TSX or CSS.
- A check in CI fails if a raw colour comes back.
- The learner picks Light, Dark or Ultra Dark. Signed-in learners have the choice saved to their profile, so it follows them to other devices.
- Each theme has its own footer colour (no fixed mix with black, which turned the old light footer grey).

## Non-goals

- No layout or typography redesign. Old pages keep their layout and only change colour. Restyling is project 3 and later.
- The forum (`src/forum`) is phase 2. It keeps its own tokens, which follow the `.dark` class (see Constraints).
- The legacy Django templates (`templates/`) and the old webpack bundles are left alone.
- Spacing, radius and type tokens: not in this project. "No hard-coded values" here means colour.

## Anti-goals

- A theme where any text or control fails WCAG AA (4.5:1 for text, 3:1 for UI edges and focus rings).
- Anything that reads purple, orange, amber, burgundy or mauve. Rose (`warn`) only on text, icons and rings, never as a surface tint in dark themes.
- A flash of the wrong theme on load.
- Tokens that exist but get bypassed with `style={{ color: '#…' }}` or arbitrary values such as `bg-[#123456]`.

## Approaches considered

1. **Role utilities, no `dark:` (chosen by the owner).** Theme values are CSS variables under `html[data-theme=…]`; Tailwind 4 `@theme` maps them to utilities such as `bg-surface` and `text-muted`. Switching theme swaps the variables, so every `dark:` class goes. A CI check guards it.
2. Keep `dark:` and add `midnight:` and `graphite:` variants. Each colour is written up to three times per element. Rejected: noisy and easy to get wrong.
3. A CSS file per component, the way `puzzle.css` works. Rejected: a rewrite that overlaps the project 3 restyle.

## Decisions made with the owner

- Approach 1.
- All hard-coded colours go, not only the token layer.
- Delete the unrouted files instead of converting them: `pages/CoursesPage.jsx`, `pages/CourseDetailPage.jsx`, `pages/LessonPage.jsx`, `App-simple.jsx`, `App-test.jsx`, `components/debug/SimpleLogin.jsx`, `components/debug/AuthDebug.jsx`. Before deleting, confirm that nothing imports them; remove anything that only they use.
- Earlier decisions that still stand: midnight is the lead theme; the theme choice lives in the user profile, not in the lesson header; the colour bans above.

## The tokens

**Source of values.** The `colors:` frontmatter of `DESIGN.md` on branch `design/lit-instruments-record` (PR #58) has `<theme>-<role>` values for all three themes. The cook run's final boards (`/Volumes/U34Bolt/learning_studio/cook/boards/r15`, the same as the live canvas) win where they differ. A script diffed every `--var` in the boards' `.t-blue`/`.t-light`/`.t-dark` blocks (later override blocks included) against DESIGN.md; the complete list of differences is below, plus the new `footer` and `go` roles:

| Role | frost | graphite | midnight |
|---|---|---|---|
| `muted` | as DESIGN.md | as DESIGN.md | `#9cb5d8` (was `#86a1c6`) |
| `code` | as DESIGN.md | as DESIGN.md | `#0c1d3d` (was `#040d20`) |
| `band-tint` (new; verdict band wash) | `#dff1ff` | `transparent` | `rgba(170,205,255,.11)` |
| `spot` (new; hero/spotlight glow) | `rgba(31,95,209,.10)` | `rgba(180,200,230,.07)` | `rgba(120,180,255,.18)` |
| `shelf-spot` (new; verdict band spot) | `rgba(31,95,209,.10)` | `rgba(190,210,240,.09)` | `rgba(120,180,255,.16)` |
| `node` (new; trace nodes) | `rgba(31,95,209,.35)` | `rgba(220,228,240,.35)` | `rgba(170,205,255,.4)` |
| `lattice` (new; background lattice) | `rgba(16,42,84,.05)` | `rgba(220,228,240,.035)` | `rgba(170,205,255,.05)` |
| `footer` (new) | `#e7edf6` | `#08090b` (78% canvas, 22% black) | `#051025` (78% canvas, 22% black) |
| `go` (new, the Check button and the main call to action) | `#1f5fbf` | `#1f5fbf` | `#1f5fbf` |
| `go-press` | `#184d9e` | `#184d9e` | `#184d9e` |
| `go-hover` | `#2468cc` | `#2468cc` | `#2468cc` |
| `on-go` | `#ffffff` | `#ffffff` | `#ffffff` |
| `go-rim` | `rgba(255,255,255,.6)` | `rgba(190,224,255,.6)` | `rgba(190,224,255,.78)` |

The footer hexes are the cook's `color-mix(in srgb, var(--canvas) 78%, #000)` worked out. `go` was only cooked for midnight; frost and graphite reuse it (white on `#1f5fbf` is about 6:1) subject to the swatch-sheet gate below.

**Names (my call, after the builder check).** The forum's `@theme inline` (`src/forum/forum.css`) already registers global utilities named `surface`, `surface-2`, `surface-3`, `ok`, `warn`, `error`, `primary`, `secondary`, `tertiary`, `line`, `line-2`, `ink`, `ink-2`, `ink-3`, `on-primary`, `on-error`, `on-clay` and its palette names (abyss, berry, bloom, clay, ground, leaf, orchid, pollen, sky). The app's utilities must not reuse any of them, so the forum keeps working untouched until phase 2. Therefore:
- CSS variables are namespaced `--t-<role>` (for example `--t-canvas`), so they cannot collide with the forum's or shadcn's variables.
- Utility names follow the roles below, except where they would clash: DESIGN.md's `ok` becomes the utility `success`, `warn` becomes `danger` (still the rose "not quite" colour), and the raised surfaces are `panel` and `panel-raised`.
- There is **no** global `--color-*: initial` reset: it would strip the 9 Tailwind palette classes the forum still uses and could wipe the forum's own `@theme`. The guard below is the enforcement.

**Roles.** Use the DESIGN.md role names without the theme prefix (renamed as above where they clash): `canvas`, `text-strong`, `text`, `muted`, `head`, `glow`, `accent`, `on-accent`, `focus`, `wash`, `wash-strong`, `ring`, `edge`, `edge-strong`, `chip`, `chip-edge`, `rim`, `shadow`, `code`, `code-plain`, `line-number`, `syntax-keyword`, `syntax-string`, `syntax-function`, `syntax-number`, `ok`, `warn`, `wrong-line`, `band-edge`, `verdict-band`, plus `footer` and the `go` set.

The old pages need a few roles DESIGN.md doesn't name:
- a raised surface for cards and panels on the canvas (`panel`, `panel-raised`);
- tinted backgrounds for success, error and info messages.

Add them as roles derived from the same values: for example `success-wash` is `ok` at low alpha, and `warn` is used as text or a ring with a neutral surface in dark themes. Each must pass the contrast check. Keep the list as short as the pages allow; similar old greys collapse into one role, they are not mapped one-to-one.

**Mechanics.**
- `frontend/src/styles/tokens.css` holds three blocks: `html[data-theme="frost"]`, `[data-theme="graphite"]` and `[data-theme="midnight"]`, each setting `--canvas`, `--text` and so on.
- An `@theme inline` block in `index.css` maps every role to a utility name, for example `--color-panel: var(--t-panel)`.
- `tailwind.config.js` keeps fonts and animations for now. Its `primary` and `dark` colour scales go (they are its only colours).
- `@custom-variant dark` stays in `index.css`: the forum's `dark:` classes need it until phase 2. The guard forbids `dark:` outside `src/forum`.
- The shadcn variables (`--background`, `--primary`, and so on) and the puzzle's `--pz-*` variables are re-pointed at the new roles, or replaced at their call sites. `--pz-*` may stay as local aliases inside `puzzle.css` as long as they only reference role tokens.
- **Code editors.** The CodeMirror themes picked in JS with `theme === 'dark'` become one CodeMirror theme whose colours are `var(--code)`, `var(--syntax-keyword)` and so on, so the colours follow the theme with no JS branch. CodeMirror's own base styles still need its `dark` flag, so the editors keep one small `theme !== 'frost'` check for that flag only.
- **Confetti and other canvas or JS colours** read token values with `getComputedStyle(document.documentElement)` at the moment they draw.

## Gate before the page sweep

Build the token file first and render a swatch sheet: every role in all three themes, the text roles on `canvas`, `panel` and `code` with their contrast ratios, and the new colours (`go` in frost and graphite, `panel`, `panel-raised`, the status washes). The owner approves it before any page is converted. These colours are new and the owner approves colours by looking at them.

## Theme switching and saving

- `<html data-theme="…">` is the single source of the current theme. While the forum still reads `.dark`, graphite and midnight also set `class="dark"`. That shim goes in forum phase 2.
- **No flash.** A small blocking script, `frontend/public/theme-init.js`, loaded with a plain `<script src>` in the `<head>` of `frontend/index.html` before the app. It must be an external file, not inline: production's CSP (`learning_community/settings/production.py`) has `script-src 'self'` with no `unsafe-inline`. It reads `localStorage.theme` and sets the attribute. Old saved values map over: `light` → frost, `dark` → midnight. With nothing saved, use `prefers-color-scheme`: dark → midnight, light → frost.
- **ThemeContext** exposes `theme` (`'frost' | 'graphite' | 'midnight'`) and `setTheme`. `toggleTheme` goes; the Navbar toggle becomes a three-way choice. It shows a small swatch per theme and a "Saved to your profile" note when signed in, following the avatar-menu design in the Claude Design canvas artifact `75ffd74d-9d62-47e7-b3b1-7bc1916071a1`, board `project/Frame.dc.html` (and `FramePhone.dc.html` for the phone sheet): a "Theme" radio group with a mini swatch per theme and the note "Saved to your profile". The board's labels read Light/Dark/Blue; the built control uses Light / Dark / Ultra Dark as in the mapping table, each with its own design's swatch. This project changes only the control, not the Navbar's look. Convert the context to TypeScript (`ThemeContext.tsx`).
- **Backend.**
  - Add `UserProfile.theme`: a `CharField` with choices frost, graphite and midnight plus a blank "not chosen" value, default blank, plus its migration. Profiles are created by a `post_save` signal on `User` (`apps/users/models.py`), but users created before the signal existed may lack one, so the read and write paths use `get_or_create` (my call after the builder check: a midnight default would override a learner who chose frost while signed out).
  - Return it in the current-user response (`/api/v1/auth/user/`), and let the learner change it with an authenticated `PATCH`. Use the existing `UserProfileViewSet` if its permissions already limit learners to their own profile (`IsOwnerOrAdmin`); otherwise add a small endpoint that reads and writes only `theme` for the signed-in user.
  - Add tests: owner can set it, another user can't, a bad value gets 400, signed out gets 401 or 403.
- **Precedence.** On sign-in, a chosen profile value wins and is written to `localStorage`; a blank profile value is filled from the current local theme. Changing the theme while signed in writes both. Signed-out learners keep `localStorage` only.

## The guard

Add a script, `frontend/scripts/check-colours.mjs` (or an ESLint rule if that is simpler). `npm run lint` runs it, so CI's frontend job enforces it. It fails on any of these in `frontend/src` outside `src/forum` and `styles/tokens.css`:

- Tailwind palette classes;
- `dark:`;
- arbitrary colour values (`[#…]`, `[rgb…]`);
- hex, `rgb()` or `hsl()` literals in `.js`, `.jsx`, `.ts`, `.tsx` and `.css`.

Each failure prints the file and line. Test files may hold colours only where a test asserts a token value; keep any allowlist explicit and short.

## Verification

- Type-check, lint (with the guard), Vitest and the production build, as CI runs them. Backend tests for the new field and endpoint, plus `makemigrations --check`.
- A contrast script that, for each theme, checks every text role against `canvas`, `surface` and `code`, and every edge, ring and focus role at 3:1. Report the lowest value per theme.
- Screenshots of the main routed pages (home, courses, course detail, lesson, exercise list, exercise, playground, login, register, dashboard, blog list, blog post) in all three themes at desktop and phone width. Look at them: the old pages will look plain, but nothing may be unreadable, invisible or the wrong hue.
- One `/code-review` pass on the diff, per CLAUDE.md.

## Constraints and interactions

- **PR #80 (puzzle hints)** is open and changes `puzzle.css`, `HintButton.tsx` and other puzzle files. Its new styles must use tokens too: whichever of the two PRs merges second converts what the other added, and the guard will point at it.
- **PR #58** holds DESIGN.md. After this lands, DESIGN.md's token section should name the role tokens as implemented (a follow-up commit on #58, or a later PR).
- Tailwind 4 through `@tailwindcss/vite`, no PostCSS config. TypeScript 6.

## Left to the builder

- The exact names of the few extra roles (surface and status washes), within the rules above.
- How each old grey maps to a role, page by page.
- Whether the guard is a script or an ESLint rule.
- The order of the work. Suggested: tokens and the theme switch first, then the backend field, then the page sweep in batches, then the guard last so it lands green.
