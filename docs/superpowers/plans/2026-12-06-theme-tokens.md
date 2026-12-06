# Three-Theme Colour Tokens Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every colour in the React app comes from one set of role tokens with three themes (Light = frost, Dark = midnight, Ultra Dark = graphite). The theme is saved to the learner's profile, and CI refuses hard-coded colours.

**Architecture:**
- `styles/tokens.css` holds `--t-<role>` variables per `html[data-theme]`.
- An `@theme inline` block in `index.css` turns them into Tailwind utilities.
- A blocking `public/theme-init.js` sets the theme before first paint.
- `ThemeContext.tsx` owns the current theme. A `ThemeProfileSync` component inside `AuthProvider` reconciles it with `UserProfile.theme`, served by a new `/api/v1/auth/theme/` endpoint.
- A Node guard script fails on raw colours. It runs per batch while pages are converted, then joins `npm run lint` last.

**Tech Stack:** React 19, Tailwind 4 (`@tailwindcss/vite`), TypeScript 6, Vitest + jsdom, Django 6.1 + DRF, PostgreSQL.

**Spec:** `docs/superpowers/specs/2026-12-06-theme-tokens-design.md`

## Global Constraints

- **Label mapping, exactly:**
  - Light → `frost`
  - Dark → `midnight` (the Blue design)
  - Ultra Dark → `graphite`
  - UI order: Light, Dark, Ultra Dark.
  - "Blue", "frost", "midnight" and "graphite" never appear as visible labels.
- **First visit:** follow `prefers-color-scheme` (dark → `midnight`, light → `frost`). Old saved values: `light` → `frost`, `dark` → `midnight`.
- **Theme attribute:** `<html data-theme="frost|graphite|midnight">`. While the forum still needs it, graphite and midnight also set `class="dark"`, and frost removes it.
- **Variables:** named `--t-<role>`. Utility names must not reuse any name the forum registers: `surface`, `surface-2`, `surface-3`, `ok`, `warn`, `error`, `primary`, `secondary`, `tertiary`, `line`, `line-2`, `ink`, `ink-2`, `ink-3`, `on-primary`, `on-error`, `on-clay`, `abyss`, `berry`, `bloom`, `clay`, `ground`, `leaf`, `orchid`, `pollen`, `sky`. DESIGN.md's `ok` becomes the utility `success`, its `warn` becomes `danger`, and raised surfaces are `panel` and `panel-raised`.
- **No `--color-*: initial` reset.** `@custom-variant dark` stays in `index.css`.
- **Token values:** DESIGN.md frontmatter (`git show origin/design/lit-instruments-record:DESIGN.md`) with the spec's override table on top (midnight `muted #9cb5d8`, midnight `code #0c1d3d`, and the new `footer`, `go`, `band-tint`, `spot`, `shelf-spot`, `node`, `lattice` rows).
- **Contrast:** text roles ≥ 4.5:1 against `canvas`, `panel` and `code`; edge, ring and focus roles ≥ 3:1.
- **Colour bans:**
  - No purple, orange, amber, burgundy or mauve.
  - Rose (`danger`) only on text, icons and rings, never as a surface tint in graphite or midnight.
- **Forum untouched:** `src/forum/**` is not edited.
- **Leave alone:** the legacy Django `templates/` and `static/js/dist`.
- **Profile theme:** `UserProfile.theme` choices `frost`, `graphite`, `midnight`, plus blank `""` meaning "not chosen". Default `""`.
- **No inline scripts:** production CSP is `script-src 'self'`.
- **Code editors:** CodeMirror keeps one `theme !== 'frost'` check for its `dark` flag only. Colours come from `var(--t-…)`.
- **Python:** new Python is type-hinted.

## Review Focus

1. **Signed-in learner whose profile says Ultra Dark opens the app on a device in light mode.** The first paint may be Light, but after `/auth/user/` returns, the page must switch to Ultra Dark and `localStorage` must update. Pinned in Task 4: `ThemeProfileSync` "profile value wins".
2. **A failed PATCH (offline, 403 after the session expires).** The local theme still changes, nothing throws, and no error toast appears for a background save. Pinned in Task 4: "save failure keeps the local theme".
3. **Garbage in `localStorage.theme`** (`"blue"`, `"null"`, empty). This must resolve like nothing saved and must not set `data-theme="blue"`. Pinned in Task 3: the `resolveInitialTheme` cases.
4. **A user without a `UserProfile` row** (created before the signal existed). `GET /auth/user/` must still return 200 with `theme: ""`, and `PATCH /auth/theme/` must create the row. Pinned in Task 2.
5. **A forum page in each theme.** The forum's own `.dark`-keyed tokens must still flip with graphite and midnight and stay light with frost. Pinned in Task 3: `applyTheme` class assertions, plus Task 11's forum screenshots.

---

### Task 1: The guard script

**Files:**
- Create: `frontend/scripts/check-colours.mjs`
- Test: `frontend/scripts/check-colours.test.mjs` (Vitest picks up `*.test.mjs`; if `vitest.config.js` `include` doesn't, add `scripts/**/*.test.mjs`)

**Interfaces:**
- Produces:
  - CLI `node scripts/check-colours.mjs [paths…]`. With no paths it scans `src/` and skips `src/forum/**` and `src/styles/tokens.css`. It prints `file:line: <match> (<reason>)` per finding and exits 1 if there are any.
  - The pure function `findColourViolations(source: string, filename: string): {line: number, match: string, reason: string}[]`.

- [ ] **Step 1: Write the failing tests.** Use `findColourViolations`:
  - Flags `bg-gray-500`, `dark:bg-gray-800`, `text-white`, `bg-black/50`, `hover:text-blue-600`, `bg-[#123456]`, `text-[rgb(1,2,3)]`, `text-primary`, `bg-muted`, `text-muted-foreground`, `bg-card`, `text-foreground`, `ring-secondary`, `bg-surface-2`, `text-ok`, `'#10b981'` in a `.jsx` string, `color: rgba(0,0,0,.5)` in a `.css` file, `hsl(198 93% 60%)` in a `.css` file.
  - Does not flag `text-sm`, `text-center`, `border-2`, `ring-2`, `shadow-lg`, `bg-panel`, `text-muted`, `text-success`, `border-edge`, `bg-go`, `text-on-go`, `var(--t-accent)`, a `#` in a URL fragment (`href="#main"`), or `#ifdef` in a comment.
  - Reasons are `palette`, `dark-variant`, `arbitrary`, `legacy-name`, `forum-name` and `literal`.
- [ ] **Step 2:** Run `cd frontend && npx vitest run scripts/check-colours.test.mjs`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement it.** Use a denylist of colour-utility prefixes (`bg|text|border(-[trblxy])?|ring|ring-offset|outline|divide|from|via|to|fill|stroke|decoration|placeholder|caret|accent|shadow`) followed by one of:
  - a Tailwind palette name (`slate gray zinc neutral stone red orange amber yellow lime green emerald teal cyan sky blue indigo violet purple fuchsia pink rose white black`);
  - a shadcn name (`background foreground card card-foreground popover popover-foreground primary primary-foreground secondary secondary-foreground muted-foreground accent-foreground destructive destructive-foreground input border`);
  - a forum name (Global Constraints list);
  - an arbitrary `[…]` holding `#`, `rgb` or `hsl`.

  Also flag any `dark:` variant, and hex / `rgb(` / `rgba(` / `hsl(` literals outside comments.

  `muted` and `accent` alone are app roles, so allow them: only `muted-foreground` and `accent-foreground` are legacy.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Run `node scripts/check-colours.mjs | tail -1`. Record the total count in the ledger as the baseline; it is expected to be large.
- [ ] **Step 6:** Commit with the message `feat(frontend): colour guard script (not yet in lint)`.

### Task 2: Profile theme field and endpoint

**Files:**
- Modify: `apps/users/models.py` (`UserProfile`)
- Create: `apps/users/migrations/00NN_userprofile_theme.py`, through `makemigrations users`
- Modify: `apps/api/auth_views.py` (`current_user`, plus the new `theme_preference`)
- Modify: `apps/api/urls.py`
- Test: `apps/api/tests/test_theme_preference.py`

**Interfaces:**
- Produces:
  - `GET /api/v1/auth/user/` gains `user.theme: "" | "frost" | "graphite" | "midnight"`.
  - `PATCH /api/v1/auth/theme/` takes the body `{"theme": "<one of the three>"}` and returns `200 {"theme": "<value>"}`. It needs authentication and CSRF under session/cookie auth (DRF default).
  - Model constant: `UserProfile.THEME_CHOICES`.

- [ ] **Step 1: Write the failing tests.** Model them on `apps/api/tests/test_puzzle_hints.py` (APIClient, `force_authenticate`, a CSRF-enforced client for the cookie case).
  - `test_current_user_reports_blank_theme_by_default`: the response's `user.theme == ""`.
  - `test_current_user_without_profile_row`: delete the user's profile, then expect 200 and `theme == ""`.
  - `test_patch_sets_theme`: `{"theme": "graphite"}` → 200, `{"theme": "graphite"}`, and the profile is updated.
  - `test_patch_creates_missing_profile`: profile deleted, PATCH `midnight` → 200, and the row exists.
  - `test_bad_theme_is_400`: for `"blue"`, `""`, `None`, a missing key and `"FROST"`, expect 400 with nothing saved.
  - `test_signed_out_is_refused`: 401 or 403.
  - `test_cookie_login_without_csrf_is_refused`: 403 without the token, 200 with it.
  - `test_only_own_profile_changes`: another user's profile is unchanged.
- [ ] **Step 2:** Run `DJANGO_SETTINGS_MODULE=learning_community.settings.development .venv/bin/python manage.py test apps.api.tests.test_theme_preference`. Expected: FAIL (no field, no route). This needs Docker running (`security.E002`).
- [ ] **Step 3: Add the field.** `theme = models.CharField(max_length=10, choices=THEME_CHOICES, blank=True, default="")`. Run `makemigrations users`.
- [ ] **Step 4: Update the views.**
  - In `current_user`, add `"theme"` from `UserProfile.objects.get_or_create(user=user)[0].theme`. Leave the existing `hasattr(user, "userprofile")` block as it is: it is a separate pre-existing bug, so ledger it as a ruling.
  - Add `theme_preference`: `@api_view(["PATCH"])`, `@permission_classes([IsAuthenticated])`. It validates against the three non-blank choices, uses `get_or_create`, saves `update_fields=["theme", "updated_at"]`, and is type-hinted.
  - Route it as `v1/auth/theme/`, named `auth-theme`.
- [ ] **Step 5:** Run the same test command plus `manage.py makemigrations --check --dry-run`. Expected: PASS, and "No changes detected".
- [ ] **Step 6:** Commit with the message `feat(api): save the learner's theme on their profile`.

### Task 3: Tokens, theme helpers, init script, context

**Files:**
- Create: `frontend/src/styles/tokens.css`
- Modify: `frontend/src/styles/index.css` (import tokens; `@theme inline` mapping; re-point or remove the shadcn `:root`/`.dark` blocks; base rules for body, scrollbar and selection use roles)
- Modify: `frontend/tailwind.config.js` (remove `darkMode`, `colors.primary`, `colors.dark`)
- Create: `frontend/src/theme/themes.ts`
- Create: `frontend/public/theme-init.js`
- Modify: `frontend/index.html` (add `<script src="/theme-init.js"></script>` in `<head>`, before the stylesheet links)
- Replace: `frontend/src/contexts/ThemeContext.jsx` with `ThemeContext.tsx`
- Test: `frontend/src/theme/themes.test.ts`, `frontend/src/theme/themeInit.test.ts`, `frontend/src/styles/tokens.test.ts`

**Interfaces:**
- Produces:
  - `type ThemeName = 'frost' | 'graphite' | 'midnight'`
  - `THEMES: readonly {id: ThemeName, label: 'Light' | 'Dark' | 'Ultra Dark'}[]`, in the order frost, midnight, graphite
  - `isThemeName(v: unknown): v is ThemeName`
  - `resolveInitialTheme(saved: string | null, prefersDark: boolean): ThemeName`
  - `applyTheme(t: ThemeName, root?: HTMLElement): void` sets `data-theme`, toggles the `dark` class, and writes `localStorage.theme`
  - `useTheme(): {theme: ThemeName, setTheme(t: ThemeName): void}`
  - `ThemeProvider`
  - Utilities: `bg-canvas`, `bg-panel`, `bg-panel-raised`, `bg-code`, `bg-footer`, `bg-go`, `bg-wash`, `bg-wash-strong`, `bg-chip`, `bg-success-wash`, `bg-danger-wash`, `bg-info-wash`; `text-strong`, `text-default`, `text-muted`, `text-head`, `text-accent`, `text-on-accent`, `text-success`, `text-danger`, `text-on-go`, `text-code-plain`, `text-line-number`; `border-edge`, `border-edge-strong`, `border-chip-edge`; `ring-ring`, `ring-focus`. Add the syntax roles as `text-syntax-keyword` and similar.
  - Every role in the spec gets a `--t-<role>`. The utility list above is the minimum. Later tasks may add a role only with a token in all three themes and a contrast test.
  - Note `text-default` rather than `text-text` or `text-body` (the forum registers `--text-body` as a font size, so `text-body` would set size, not colour). Before adding any utility name, check it against the forum's `--color-*` and `--text-*` names. Ledger any further names you add.

- [ ] **Step 1: Write the failing tests.**
  - `themes.test.ts`, `resolveInitialTheme` cases:
    - `('frost', true)` → frost
    - `('graphite', false)` → graphite
    - `('light', true)` → frost
    - `('dark', false)` → midnight
    - `('blue', false)` → frost
    - `('blue', true)` → midnight
    - `(null, true)` → midnight
    - `('', false)` → frost
    - `('null', true)` → midnight
  - `themes.test.ts`, `applyTheme`:
    - `applyTheme('graphite')` gives `data-theme="graphite"`, `classList.contains('dark')` true, and `localStorage.theme === 'graphite'`.
    - `applyTheme('frost')` removes `dark`.
  - `themes.test.ts`, labels: `THEMES.map(t => t.label)` equals `['Light', 'Dark', 'Ultra Dark']`, and `THEMES[1].id === 'midnight'`.
  - `themeInit.test.ts`: evaluate `public/theme-init.js` in jsdom with stubbed `localStorage` and `matchMedia`. The resulting attribute and class must match `resolveInitialTheme` and `applyTheme` for the same cases. The public file can't import TS, so this test is what keeps the two in step.
  - `tokens.test.ts`: parse `tokens.css`.
    - Each of the three theme blocks defines the same set of `--t-*` names.
    - Every text role (`strong`, `default`, `muted`, `head`, `accent`, `success`, `danger`, `code-plain`, `line-number`, syntax roles, and `on-go` against `go`) is ≥ 4.5:1 against `canvas`, `panel` and `code`. Composite rgba over the background it sits on first.
    - `edge-strong`, `chip-edge`, `focus` and `ring` are ≥ 3:1 against `canvas`.
    - `footer` is exactly `#e7edf6` for frost, `#08090b` for graphite and `#051025` for midnight.
- [ ] **Step 2:** Run `cd frontend && npx vitest run src/theme src/styles`. Expected: FAIL.
- [ ] **Step 3: Write `tokens.css`** from DESIGN.md plus the spec's overrides. Derive `panel`, `panel-raised` and the three `*-wash` roles: washes are the status colour at low alpha over a neutral; never a rose wash in graphite or midnight, where `danger-wash` is the neutral `wash-strong`. Then write `themes.ts`, `theme-init.js` (an IIFE, no imports, wrapped in try/catch so a blocked `localStorage` falls back to the device preference), the `index.css` mapping and `ThemeContext.tsx`. `toggleTheme` is removed. Update the four test files that mock `useTheme` to return `{theme: 'frost', setTheme}`.
- [ ] **Step 4:** Run the same command, then `npm run type-check`. Expected: PASS. If a contrast test fails, adjust the *derived* roles only. If a DESIGN.md value fails, stop and report it: those values are owner-approved.
- [ ] **Step 5:** Commit with the message `feat(frontend): three-theme role tokens and theme context`.

### Task 4: Theme control and profile sync

**Files:**
- Create: `frontend/src/theme/ThemeProfileSync.tsx`
- Create: `frontend/src/theme/ThemePicker.tsx`
- Modify: `frontend/src/App.jsx` (render `<ThemeProfileSync />` inside `AuthProvider`)
- Modify: `frontend/src/components/common/Navbar.jsx` (the toggle button becomes `ThemePicker`)
- Test: `frontend/src/theme/ThemeProfileSync.test.tsx`, `frontend/src/theme/ThemePicker.test.tsx`

**Interfaces:**
- Consumes: Task 2's endpoints; Task 3's `useTheme`, `THEMES`, `ThemeName`; `useAuth()` (`user`, `loading`) from `AuthContext`; axios as configured there, with its CSRF header.
- Produces:
  - `ThemeProfileSync` renders nothing.
  - `ThemePicker({signedIn: boolean})` is a radio group labelled "Theme" with one option per `THEMES` entry. Each option shows a swatch that uses that theme's `canvas` and `accent`: wrap the swatch in `data-theme={id}` so the tokens resolve per swatch, with no hex. When `signedIn`, the note "Saved to your profile" shows.

- [ ] **Step 1: Write the failing tests.** Mock axios.
  - "profile value wins": the user has `theme: 'graphite'` and the local theme is frost. After sync, `theme === 'graphite'` and no PATCH is sent.
  - "blank profile is filled": the user has `theme: ''` and the local theme is midnight. A PATCH is sent with `{theme: 'midnight'}`.
  - "signed-in change saves": `setTheme('frost')` sends a PATCH with `{theme: 'frost'}`.
  - "signed-out change does not save": no PATCH.
  - "save failure keeps the local theme": the PATCH rejects, the theme stays frost, nothing is thrown, and no toast is called.
  - Picker: the three radios are labelled Light, Dark and Ultra Dark in that order; choosing "Dark" sets `midnight`; arrow keys move the choice; the note is present only when `signedIn`; the text "Blue" does not appear.
- [ ] **Step 2:** Run `npx vitest run src/theme`. Expected: FAIL.
- [ ] **Step 3: Implement.** Sync fires once per signed-in user id. A user-initiated change while signed in PATCHes; a change applied *from* the profile does not echo back. Lay out the picker following canvas board `project/Frame.dc.html` (artifact `75ffd74d-9d62-47e7-b3b1-7bc1916071a1`; read it with the claude-artifacts `read_file`), but colour it only with role utilities.
- [ ] **Step 4:** Run `npx vitest run` (the whole suite) and `npm run type-check`. Expected: PASS.
- [ ] **Step 5:** Commit with the message `feat(frontend): Light / Dark / Ultra Dark picker saved to the profile`.

### Task 5: Swatch sheet, then owner approval (STOP)

**Files:**
- Create (scratch, not committed): `$TMPDIR/swatches/index.html`, built from `tokens.css`
- Renders: `/Volumes/U34Bolt/learning_studio/theme-tokens/swatches-{frost,midnight,graphite}.png`

- [ ] **Step 1: Build the sheet.** For each theme it shows every role as a chip with its name and value; the text roles set on `canvas`, `panel` and `code` with their measured ratios (from Task 3's contrast code); and the `go` button with its press and hover states. Headings use the UI labels (Light, Dark, Ultra Dark), and each heading also shows the internal name in a small caption. Render with headless Chrome at 1440 wide.
- [ ] **Step 2:** Send the three PNGs to the owner with SendUserFile. Point out the colours they haven't seen before: `go` in Light and Ultra Dark, `panel`/`panel-raised`, and the three washes.
- [ ] **Step 3: STOP.** Wait for the owner's approval in chat. Apply any changes to `tokens.css`, re-run Task 3's tests, and commit with the message `fix(frontend): token adjustments from review` (only if anything changed). Do not start Task 6 without a yes.

### Task 6: Delete the unrouted files

**Files:**
- Delete: `src/pages/CoursesPage.jsx`, `src/pages/CourseDetailPage.jsx`, `src/pages/LessonPage.jsx`, `src/App-simple.jsx`, `src/App-test.jsx`, `src/components/debug/SimpleLogin.jsx`, `src/components/debug/AuthDebug.jsx`
- Also delete anything that *only* those files import (check `src/contexts/AuthContext-simple.jsx`). List each in the ledger with the `grep` that proved nothing else imports it.
- `src/components/common/AuthDebug.jsx` is not in the approved list: convert it, don't delete it.

- [ ] **Step 1:** For each file, run `grep -rn "<basename without extension>" src` and confirm the only hits are self-references or other files on the list.
- [ ] **Step 2:** Delete the files. Then run `npm run type-check && npx vitest run && npm run build`. Expected: PASS.
- [ ] **Step 3:** Commit with the message `chore(frontend): delete unrouted pages and debug components`.

### Tasks 7–10: The sweep, one batch per task

Every batch follows the same steps:

1. Run `node scripts/check-colours.mjs <batch files>`. Expected: FAIL, listing the batch's findings. That is the red test.
2. Convert every finding to a role utility or `var(--t-…)`:
   - Delete each `dark:` class rather than converting it. The role already changes per theme.
   - Collapse near-identical greys into one role, choosing by meaning: page background → `canvas`; card → `panel`; secondary text → `muted`; hairline → `edge`.
   - Status colours: green → `success` (with `success-wash` behind it); red → `danger`, on text, icons and rings only; blue or info → `accent` or `info-wash`.
   - Never add an arbitrary value, an inline style hex, or a new role without a token in all three themes and a contrast test (Task 3's file).
3. Run `node scripts/check-colours.mjs <batch files>`, `npx vitest run`, `npm run type-check` and `npm run lint`. Expected: guard clean for these files, everything else PASS.
4. Look at the result. Start the dev server and screenshot each route the batch touches, in all three themes, at 1440 and 390 wide, into `/Volumes/U34Bolt/learning_studio/theme-tokens/<task>/`. Flag anything unreadable, invisible, or off-hue (purple, orange, mauve). Fix it before committing.
5. Commit as `refactor(frontend): role tokens for <batch name>`.

**Task 7, shell and front door:**
- `index.css` leftovers, `App.jsx` (the Toaster `toastOptions`: use `var(--t-panel-raised)`, `var(--t-strong)`, `var(--t-success)`, `var(--t-danger)`)
- `components/common/{Layout,Navbar,Footer,ErrorBoundary,AuthDebug,ConfettiCelebration}.jsx`, `components/auth/ProtectedRoute.jsx`
- `pages/{HomePage,LoginPage,RegisterPage,DashboardPage,TestPage}.jsx`
- Footer uses `bg-footer`.
- Confetti reads its colours at draw time with `getComputedStyle(document.documentElement).getPropertyValue('--t-…')`, using the `accent`, `success`, `go` and `syntax-number` roles.

**Task 8, courses and lessons:** `pages/{WagtailCoursesPage,WagtailCourseDetailPage,WagtailLessonPage}.jsx`.

**Task 9, exercises and puzzles:**
- `pages/{WagtailExerciseListPage,WagtailExercisePage,StepBasedExercisePage,ExercisePage}.jsx`
- `components/code-editor/{FillBlankPuzzle.tsx,MultipleChoiceQuiz.jsx,ProgressiveHintPanel.jsx,ExerciseTimer.jsx,SlideOutDrawer.jsx}`
- `components/puzzle/puzzle.css`: the `--pz-*` aliases may stay, pointing only at `var(--t-…)`; the `.dark .pz-vars` block goes.
- `components/step-player/step-player.css`

**Task 10, playground, editors, AI, blog:**
- `pages/{WagtailPlaygroundPage,CodePlaygroundPage,CodeMirrorDemoPage,MinimalInteractiveDemo,BlogPage,BlogPostPage}.jsx`
- `components/code-editor/{AdvancedCodePlayground,EditableCodePlayground,RunButtonCodeEditor,ReadOnlyCodeBlock,InteractiveCodeEditor,CodeEditorErrorBoundary,CodeBlockTest}.jsx`
- `components/ai/{AIFloatingAssistant,AIErrorBoundary}.jsx`
- Editors: create `src/components/code-editor/tokenTheme.ts`, exporting `tokenEditorTheme(isDark: boolean): Extension[]`. It builds an `EditorView.theme` plus a `HighlightStyle` from `var(--t-code)`, `--t-code-plain`, `--t-line-number`, the syntax roles, `--t-wash-strong` (selection) and `--t-focus` (cursor). Every editor uses it, passing `theme !== 'frost'`, in place of its current light and dark themes. Test `tokenTheme.test.ts`: the returned extension's theme spec contains `var(--t-code)` and no `#` literal.

The file lists come from `node scripts/check-colours.mjs` at plan time. Before each batch, re-run the guard on all of `src`, and add any remaining file to the closest batch.

### Task 11: Guard in lint, final checks

**Files:**
- Modify: `frontend/package.json` (`"lint": "eslint . && node scripts/check-colours.mjs"`)
- Modify: `frontend/src/components/code-editor/README.md` (the theme section: tokens, not `theme === 'dark'`)

- [ ] **Step 1:** Run `node scripts/check-colours.mjs`. Expected: exit 0 across all of `src`.
- [ ] **Step 2:** Make the `package.json` change. Then run `npm run lint && npm run type-check && npx vitest run && npm run build`. Expected: PASS.
- [ ] **Step 3:** Run the backend: `manage.py test` (whole suite) and `manage.py makemigrations --check --dry-run`. Expected: PASS.
- [ ] **Step 4: Screenshot every routed page in all three themes**, at 1440 and 390 wide. Include `/forum` in all three themes (Review Focus 5) and a signed-in page whose profile says Ultra Dark opened on a light-mode device (Review Focus 1). Save to `/Volumes/U34Bolt/learning_studio/theme-tokens/final/` and send a contact sheet to the owner.
- [ ] **Step 5:** Run one `/code-review` pass on the branch diff (CLAUDE.md: this touches an authenticated endpoint). Fix the real findings and re-run the tests they touch.
- [ ] **Step 6:** On PR #58's branch (`design/lit-instruments-record`), update DESIGN.md's colour section so it names the role tokens as implemented: the `--t-*` names, the utility names, and the Light/Dark/Ultra Dark labels. Use the temporary `GIT_INDEX_FILE` + `commit-tree` + push method, since a hook blocks writing into another worktree.
- [ ] **Step 7:** Commit with the message `chore(frontend): enforce role tokens in lint`. Push, and open a PR to `main`. In the PR body, say that PR #80's new puzzle styles will need tokens, and that whichever PR merges second converts them (the guard will name them).
