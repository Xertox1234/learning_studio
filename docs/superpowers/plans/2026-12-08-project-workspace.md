# Project Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A signed-in learner can create web projects (HTML, CSS, JS files), edit them in a full-screen workspace with a live preview and console, and find them saved in their account.

**Architecture:** A new Django app `apps/projects` holds `Project` and `ProjectFile`; `apps/api/views/projects.py` serves them at `/api/v1/projects/`, filtered to the caller. A Django view at `/preview-frame/` returns a fixed shell document with its own `sandbox` CSP; the React workspace in `frontend/src/projects/` builds one HTML string from the project's files (`buildPreview`) and hands it to the shell by `postMessage`. Nothing of the old playgrounds is changed.

**Tech Stack:** Django 6.1 / DRF / django-csp 4 (Python 3.13, PostgreSQL), React 19 + TypeScript 6, CodeMirror 6 via `@uiw/react-codemirror`, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-08-project-workspace-design.md` — read it first; this plan cites its sections by name and does not repeat them.

## Global Constraints

- Do not edit: `WagtailPlaygroundPage.jsx`, `CodePlaygroundPage.jsx`, `AdvancedCodePlayground.jsx`, `EditableCodePlayground.jsx`, the `CodePlaygroundPage` model, `templates/learning/`, `apps/api/permissions.py`.
- Shared files get single added lines only: `apps/api/urls.py`, `learning_community/urls.py`, `learning_community/settings/base.py`, `apps/frontend/middleware.py`, `frontend/src/App.jsx`, `frontend/src/components/common/Navbar.jsx`, `frontend/vite.config.*`. Before each push run `git fetch origin` and `gh pr list --state open`; if PR #119 or another open PR changed the same line, rebase, do not hand-merge.
- Limits, as settings in `base.py` with these names and defaults: `PROJECTS_MAX_PER_USER = 20`, `PROJECTS_MAX_FILES = 20`, `PROJECTS_MAX_FILE_CHARS = 100_000`. Project name: 1–80 characters after trimming.
- File name rule: `^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`, extension one of `.html .css .js .json .txt .md .svg`, unique in the project ignoring case.
- Iframe sandbox tokens are exactly `allow-scripts allow-forms`, on the element and in the response header.
- Every queryset is filtered to `user=request.user`. Staff get no extra access through the API. A foreign id is a 404.
- New frontend code is `.ts`/`.tsx`; colours only through role tokens (`npm run lint` runs `check-colours.mjs`); one `bg-go` button per view; editor colours from `tokenEditorTheme(isDark)` in `components/code-editor/tokenTheme.ts`.
- Python is type-hinted. `makemigrations projects` names the app. `manage.py` commands carry `DJANGO_SETTINGS_MODULE=learning_community.settings.development`; Docker must be running for `check` and `test`.
- UI copy is plain, without exclamation marks. Fixed strings are given where a test reads them.
- Commit messages end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. **A save fails while the learner keeps typing** (offline, signed out, 400): the text stays in the editor, the bar shows "Not saved" with the server's sentence, and "Try again" sends the current text, not the text from the failed attempt. Test in Task 5.
2. **A learner file contains `</script>` or `</style>` inside its content:** the built page must not end the inlined element early. Test in Task 4.
3. **A message arrives from a window that is not the current preview frame** (an old frame after refresh, or any other page): ignored. Test in Task 8.
4. **Two requests take the last project or file place at once:** only one succeeds. Test in Task 2.
5. **A file renamed to another file's name in different case** (`Style.css` beside `style.css`): 400 with a sentence, not a 500 from the database constraint. Test in Task 2.

---

### Task 1: The `apps/projects` app and its models

**Files:**
- Create: `apps/projects/__init__.py`, `apps.py`, `models.py`, `admin.py`, `starter.py`, `migrations/0001_initial.py` (generated), `tests/__init__.py`, `tests/test_models.py`
- Modify: `learning_community/settings/base.py` (add `"apps.projects"` after `"apps.frontend"`; the three limit settings)

**Interfaces:**
- Produces: `Project(user, name, kind="web", created_at, updated_at)`, `related_name="projects"`, ordering `-updated_at`, index `(user, updated_at)`. `ProjectFile(project, name, content, updated_at)`, `related_name="files"`, `UniqueConstraint(Lower("name"), "project", name="unique_file_name_per_project")`.
- Produces: `apps.projects.starter.STARTER_FILES: dict[str, str]` with keys `index.html`, `style.css`, `script.js`.
- Produces: `apps.projects.models.validate_file_name(name: str) -> None` raising `django.core.exceptions.ValidationError`.

- [ ] **Step 1: Write failing tests** in `tests/test_models.py`:
  - `test_file_names`: accepts `index.html`, `a-b_c.2.js`; rejects `""`, `.hidden.js`, `dir/a.js`, `a.php`, `a` (no extension), a 65-character name.
  - `test_duplicate_name_ignoring_case_is_refused`: creating `Style.css` beside `style.css` raises `IntegrityError`.
  - `test_saving_a_file_bumps_the_project`: `project.updated_at` is later after `file.save()`.
  - `test_deleting_a_project_deletes_its_files`.
  - `test_starter_files`: the three keys exist; `index.html` links `style.css` and `script.js`; `script.js` contains `console.log`.
- [ ] **Step 2: Run** `.venv/bin/python manage.py test apps.projects` — expected: import errors.
- [ ] **Step 3: Implement** models, validator, `starter.py` (a heading, a button, a click counter that logs each click), admin (both models registered; `content` read-only; `ProjectFile` inline on `Project`). `ProjectFile.save` updates `Project.updated_at` with one `update()` query.
- [ ] **Step 4:** `.venv/bin/python manage.py makemigrations projects`, then `migrate`, then the tests — expected: PASS. Also `manage.py makemigrations --check --dry-run` — expected: "No changes detected".
- [ ] **Step 5: Commit** `feat(projects): add the projects app with Project and ProjectFile`.

### Task 2: The projects API

**Files:**
- Create: `apps/api/views/projects.py`, `apps/api/tests/test_projects_api.py`
- Modify: `apps/api/urls.py` (routes), `apps/api/views/__init__.py` if views are re-exported there, `learning_community/settings/base.py` (`"projects": "300/minute"` in `DEFAULT_THROTTLE_RATES`), `apps/api/tests/test_query_performance.py` (one test)

**Interfaces:**
- Consumes: Task 1's models, `STARTER_FILES`, `validate_file_name`, the three settings.
- Produces these routes (spec, "Routes"). JSON shapes:
  - Project in a list: `{"id", "name", "kind", "updated_at"}`.
  - Full project: the same plus `"files": [{"id", "name", "content", "updated_at"}]`, files ordered by `name`.
  - `POST /api/v1/projects/` body `{}` or `{"name"}`; default name `"Untitled project"`; answers 201 with the full project.
  - `POST …/files/` body `{"name", "content"?}` → 201 with the file. `PATCH …/files/<file_id>/` body any of `{"name", "content"}` → 200 with the file.
  - A refused request is 400 with `{"error": "<one sentence>"}`. Fixed sentences: `"You can have up to 20 projects."`, `"A project can have up to 20 files."`, `"A file can hold up to 100,000 characters."`, `"That file name is already used in this project."`, `"Use letters, numbers, dots, dashes and underscores, ending in .html, .css, .js, .json, .txt, .md or .svg."` (numbers come from the settings).
- Throttle: a `ProjectsThrottle(SimpleRateThrottle)` with `scope = "projects"`, keyed per user, defined in `projects.py`; used instead of `RateLimitMixin` because autosave alone can approach the general 100/minute.

- [ ] **Step 1: Write failing tests** in `test_projects_api.py` (use `APIClient.force_authenticate`, as `test_tutor.py` does):
  - visitor: every route answers 401.
  - owner: create (three starter files present), list (no `files` or `content` key), retrieve, rename, delete (files gone), file add / rename / content change / delete.
  - `test_another_learner_gets_404_on_every_route` and `test_staff_get_404_on_a_learners_project`, each covering all eight routes, including a foreign `file_id` under the caller's own project id.
  - `test_staff_list_holds_only_their_own_projects`.
  - limits: the 21st project, the 21st file, 100,001 characters → 400 with the fixed sentence; exactly 100,000 characters is accepted; blank and 81-character project names → 400.
  - `test_rename_to_a_name_used_in_another_case` → 400 with the fixed sentence (Review Focus 5); bad names → 400.
  - `test_two_creates_cannot_both_take_the_last_place` (Review Focus 4): with 19 projects, two threads posting at once leave exactly 20. Follow `apps/api/tests/test_integration_concurrency.py` and `apps/learning/tests/concurrency_utils.py` for the threading pattern (`TransactionTestCase`).
  - `test_saving_a_file_moves_its_project_to_the_top_of_the_list`.
  - In `test_query_performance.py`: `test_project_list_query_count` — the list of 5 projects with 3 files each costs the same number of queries as the list of 1.
- [ ] **Step 2: Run** `.venv/bin/python manage.py test apps.api.tests.test_projects_api` — expected: FAIL (404s).
- [ ] **Step 3: Implement.** Counting for a limit happens inside `transaction.atomic()` after `select_for_update()` on the user row (projects) or the project row (files), as `_reserve` in `apps/api/views/tutor.py` does. Check the duplicate name with a `name__iexact` query before saving and also catch `IntegrityError`. Serializers list their fields. Add a comment where the queryset is filtered: staff are deliberately not exempt (spec, "Data and API").
- [ ] **Step 4: Run** the two test modules — expected: PASS. Run `.venv/bin/mypy apps/ --config-file=mypy.ini` — expected: no new errors.
- [ ] **Step 5: Commit** `feat(projects): add the projects and files API`.

### Task 3: The preview shell

**Files:**
- Create: `apps/projects/views.py`, `apps/projects/templates/projects/preview_frame.html`, `apps/projects/tests/test_preview_frame.py`
- Modify: `learning_community/urls.py` (`path("preview-frame/", preview_frame, name="preview-frame")`), `apps/frontend/middleware.py` (add `"projects"` to `REACT_ROUTES`), `frontend/vite.config.*` (proxy `/preview-frame` to port 8000)

**Interfaces:**
- Produces: `GET /preview-frame/` → the shell. Protocol (spec, "Message protocol"): shell posts `{type: "ready"}` to `window.parent` with target `"*"`; on a message whose `event.source === window.parent` and `data.type === "render"` and `typeof data.html === "string"`, it runs `document.open(); document.write(data.html); document.close()`.
- Produces: `apps.projects.views.PREVIEW_CSP: str`, the exact policy string from the spec's "Isolation" section.

- [ ] **Step 1: Write failing tests** in `test_preview_frame.py`:
  - `test_headers`: status 200; the `Content-Security-Policy` header equals `PREVIEW_CSP`; its `sandbox` directive's tokens are exactly `{"allow-scripts", "allow-forms"}`; it contains `frame-ancestors 'self'`; `X-Frame-Options` is `SAMEORIGIN`. Run it under the default test settings (no site CSP) and again with `@override_settings(CONTENT_SECURITY_POLICY=production_policy([]))`: the header must be `PREVIEW_CSP` both times, with no second CSP header.
  - `test_body_ignores_the_query_string`: `/preview-frame/` and `/preview-frame/?html=<script>x</script>` return identical bytes.
  - `test_no_cookie_is_set` on the response.
  - `test_auth_cookies_are_not_sent_cross_site`: `settings.SIMPLE_JWT["AUTH_COOKIE_SAMESITE"]`, `SESSION_COOKIE_SAMESITE` and `CSRF_COOKIE_SAMESITE` are each `"Lax"` or `"Strict"`; the test's docstring says the preview frame depends on it and names the spec. (Check the real setting name for the JWT cookie at `base.py:348` and use it.)
- [ ] **Step 2: Run** `.venv/bin/python manage.py test apps.projects.tests.test_preview_frame` — expected: FAIL.
- [ ] **Step 3: Implement** `preview_frame(request: HttpRequest) -> HttpResponse`. Set the policy with django-csp 4's `@csp({...})` decorator, or write the header on the response and mark the response exempt from the middleware; do not use `csp_replace` / `csp_update` (spec, "Isolation"). `@xframe_options_sameorigin`. The template is static: a short message for anyone who opens it directly ("This page shows a project preview inside the workspace.") and the inline script above.
- [ ] **Step 4: Run** the tests, `apps.frontend` tests and `learning_community.test_content_security_policy` — expected: PASS.
- [ ] **Step 5: Commit** `feat(projects): add the sandboxed preview shell`.

### Task 4: `buildPreview`

**Files:**
- Create: `frontend/src/projects/buildPreview.ts`, `frontend/src/projects/previewRuntime.ts`, `frontend/src/projects/buildPreview.test.ts`, `frontend/src/projects/types.ts`

**Interfaces:**
- Produces (`types.ts`): `ProjectFile = { id: number; name: string; content: string; updated_at: string }`, `ProjectSummary = { id: number; name: string; kind: 'web'; updated_at: string }`, `Project = ProjectSummary & { files: ProjectFile[] }`, `ConsoleLevel = 'log' | 'info' | 'warn' | 'error'`, `ConsoleEntry = { id: number; level: ConsoleLevel; text: string; file?: string; line?: number }`, `PreviewMessage = { type: 'ready' } | { type: 'console'; level: ConsoleLevel; text: string; file?: string; line?: number } | { type: 'navigate'; file: string }`.
- Produces: `buildPreview(files: Pick<ProjectFile, 'name' | 'content'>[], entry?: string): { html: string } | { missing: string }` — `missing` is the entry name when no such file exists.
- Produces: `PREVIEW_RUNTIME: string` in `previewRuntime.ts`, the script text injected first in `<head>` (spec, "Building the page": console capture, `error` and `unhandledrejection`, `alert`/`confirm`/`prompt` stand-ins, link clicks, form submits not prevented, in-memory `localStorage`/`sessionStorage`, `fetch` of project files). It reads its data from `window.__PROJECT_FILES__`, which `buildPreview` writes as JSON in a preceding script.

- [ ] **Step 1: Write failing tests** in `buildPreview.test.ts`:
  - a `<link rel="stylesheet" href="style.css">` becomes a `<style>` holding the file's content; `<script src="script.js">` becomes an inline script ending in `//# sourceURL=script.js`; names match ignoring case and a leading `./`.
  - `https://…` and unknown relative references are left as written.
  - Review Focus 2: a JS file containing `"</script>"` and a CSS file containing `</style>` yield a document that, parsed with `DOMParser`, still has exactly the expected `script` and `style` elements with the full content; the JSON data block survives a file containing `</script>` and `<!--`.
  - `<img src="logo.svg">` becomes a `data:image/svg+xml` URL.
  - the runtime script is the first element in `<head>`, also when the entry file has no `<head>` or no `<html>`.
  - no `index.html` → `{ missing: 'index.html' }`; `entry: 'about.html'` builds that file.
  - an empty entry file still builds.
- [ ] **Step 2: Run** `cd frontend && npx vitest run src/projects/buildPreview.test.ts` — expected: FAIL.
- [ ] **Step 3: Implement.** Parse with `DOMParser`, serialise with `'<!doctype html>' + documentElement.outerHTML`. Escape `</script` as `<\/script` in inlined JS, `</style` as `<\/style` in inlined CSS, and `<` as `\u003c` in the JSON block. The runtime caps a console text at 2,000 characters and posts to `window.parent` with target `"*"`.
- [ ] **Step 4: Run** the test file and `npm run type-check` — expected: PASS.
- [ ] **Step 5: Commit** `feat(projects): build the preview page from a project's files`.

### Task 5: API client and the project state hook

**Files:**
- Create: `frontend/src/projects/api.ts`, `frontend/src/projects/useProject.ts`, `frontend/src/projects/api.test.ts`, `frontend/src/projects/useProject.test.tsx`

**Interfaces:**
- Consumes: `apiRequest` from `frontend/src/utils/api.js` (sends cookies and the CSRF header); Task 2's routes and JSON shapes; Task 4's types.
- Produces (`api.ts`), each returning `Promise<Result<T>>` where `Result<T> = { ok: true; data: T } | { ok: false; status: number; error: string }` (`error` is the server's `error` sentence, or `"Could not reach the server."`): `listProjects()`, `createProject(name?)`, `getProject(id)`, `renameProject(id, name)`, `deleteProject(id)`, `createFile(projectId, name, content?)`, `updateFile(projectId, fileId, patch: { name?: string; content?: string }, opts?: { keepalive?: boolean })`, `deleteFile(projectId, fileId)`.
- Produces (`useProject.ts`): `useProject(id: number)` returning `{ status: 'loading' | 'ready' | 'missing' | 'error'; project: Project | null; openIds: number[]; activeId: number | null; save: { state: 'saved' | 'saving' | 'failed'; error?: string }; open(fileId); close(fileId); edit(fileId, content); addFile(name): Promise<string | null>; renameFile(fileId, name): Promise<string | null>; removeFile(fileId): Promise<string | null>; rename(name): Promise<string | null>; retry(); flush(): Promise<void> }`. The `Promise<string | null>` results carry the error sentence to show, or `null`.
- Constants exported from `useProject.ts`: `SAVE_DELAY_MS = 1000`, `KEEPALIVE_MAX_BYTES = 60_000`.

- [ ] **Step 1: Write failing tests** (fake timers; `api.ts` mocked in the hook's tests):
  - `edit` changes the file at once and calls `updateFile` once, `SAVE_DELAY_MS` after the last of several edits, with the latest content; state goes `saving` → `saved`.
  - Review Focus 1: `updateFile` fails → state `failed` with the error; a further `edit` keeps the text; `retry()` sends the **current** content; success returns to `saved`.
  - edits to two files inside the delay save both.
  - `flush()` sends pending saves immediately and resolves when they are sent (not when answered).
  - `visibilitychange` to hidden flushes, with `keepalive: true` only when the body's UTF-8 size is under `KEEPALIVE_MAX_BYTES`.
  - `beforeunload` is prevented while state is not `saved`, and not otherwise.
  - a 404 from `getProject` gives `status: 'missing'`.
  - on load the first tab is `index.html` when it exists, else the first file; closing the active tab activates a neighbour; removing a file closes its tab.
  - `api.test.ts`: a 400 body `{"error": "x"}` becomes `{ ok: false, status: 400, error: 'x' }`; a thrown fetch becomes `"Could not reach the server."`.
- [ ] **Step 2: Run** `npx vitest run src/projects` — expected: FAIL.
- [ ] **Step 3: Implement.** One pending timer per file. A response to an older save must not overwrite a newer edit or mark the file saved while a newer save is pending.
- [ ] **Step 4: Run** the tests and `npm run type-check` — expected: PASS.
- [ ] **Step 5: Commit** `feat(projects): add the project API client and autosave state`.

### Task 6: My projects page

**Files:**
- Create: `frontend/src/projects/ProjectsPage.tsx`, `ProjectsPage.test.tsx`
- Modify: `frontend/src/App.jsx` (route `projects` inside the signed-in group under `Layout`), `frontend/src/App.routes.test.jsx` (add `/projects`), `frontend/src/components/common/Navbar.jsx` (the Playground entry's `href` becomes `/projects`), `Navbar.test.tsx` if it asserts the old href

**Interfaces:**
- Consumes: `listProjects`, `createProject`, `renameProject`, `deleteProject`.
- Fixed copy: heading "My projects"; button "New project"; empty state "You have no projects yet."; delete confirmation "Delete this project and its files?"; the limit line is the server's sentence.

- [ ] **Step 1: Write failing tests:** lists names newest first with a relative or dated "changed" label; "New project" creates and navigates to `/projects/<id>`; a 400 on create shows the server's sentence and hides nothing else; rename in place (Enter saves, Escape cancels, a 400 shows the sentence); delete asks first and removes the row on success; empty state; a failed list load shows a retry button; exactly one element has the `bg-go` class.
- [ ] **Step 2: Run** `npx vitest run src/projects/ProjectsPage.test.tsx src/App.routes.test.jsx` — expected: FAIL.
- [ ] **Step 3: Implement** with existing tokens and the page container the other signed-in pages use. The delete confirmation is an in-page dialog (focus moves in and returns), not `window.confirm`.
- [ ] **Step 4: Run** the tests, `npm run lint`, `npm run type-check` — expected: PASS.
- [ ] **Step 5: Commit** `feat(projects): add the My projects page`.

### Task 7: The workspace: top bar, files, tabs, editor

**Files:**
- Create: `frontend/src/projects/WorkspacePage.tsx`, `TopBar.tsx`, `FileList.tsx`, `EditorTabs.tsx`, `CodePane.tsx`, `WorkspacePage.test.tsx`, `FileList.test.tsx`
- Modify: `frontend/src/App.jsx` (route `/projects/:id` outside `Layout`, wrapped in `ProtectedRoute`, beside the lesson route)

**Interfaces:**
- Consumes: `useProject` (Task 5). `tokenEditorTheme` and `useTheme` (`isDark = theme !== 'frost'`, as `EditableCodePlayground.jsx:33` does).
- Produces: `WorkspacePage` leaves a slot for the preview pane, which Task 8 builds (its props are defined there); in this task render only a placeholder element with `data-testid="preview-slot"`.
- Fixed copy: save states "Saving…", "Saved", "Not saved"; button "Try again"; back link "My projects"; missing project "This project does not exist." with a link to `/projects`.

- [ ] **Step 1: Write failing tests:**
  - the bar shows the name and the save state; the state is in a `role="status"` region; "Try again" appears only when failed and calls `retry`.
  - files list; clicking a file opens a tab; tabs use `role="tablist"`/`tab`/`tabpanel` with arrow-key movement; closing a tab does not call `removeFile`.
  - add file: an inline name field; the server's sentence shows on refusal; rename likewise; delete asks first.
  - the file panel collapses and its toggle has `aria-expanded`.
  - `CodePane` picks the language from the extension (`.html`, `.css`, `.js`; anything else plain) and calls `edit(fileId, text)` on change.
  - `status: 'missing'` shows the fixed copy.
- [ ] **Step 2: Run** `npx vitest run src/projects` — expected: FAIL.
- [ ] **Step 3: Implement.** Desktop grid: files 240px, editor flexible, preview 40%; full viewport height, no page scroll. `CodePane` keeps one CodeMirror instance per open file mounted or restores its state on switch, so undo history and scroll position survive a tab change. Do not bind Tab away from CodeMirror's default; show "Press Escape, then Tab, to leave the editor" as visually hidden help text tied to the editor with `aria-describedby`.
- [ ] **Step 4: Run** the tests, lint, type-check — expected: PASS.
- [ ] **Step 5: Commit** `feat(projects): add the workspace with files, tabs and the editor`.

### Task 8: Preview pane, console and the phone layout

**Files:**
- Create: `frontend/src/projects/PreviewPane.tsx`, `ConsoleStrip.tsx`, `usePreviewMessages.ts`, `PreviewPane.test.tsx`, `usePreviewMessages.test.ts`
- Modify: `WorkspacePage.tsx` (real pane; pane switcher under `md`)

**Interfaces:**
- Consumes: `buildPreview`, the types of Task 4, `flush()` from `useProject`.
- Produces: `PreviewPane({ files, onCreateIndex, beforeRefresh }: { files: ProjectFile[]; onCreateIndex(): void; beforeRefresh(): Promise<void> })`. It owns the entry file name (reset to `index.html` when the project changes; set by a `navigate` message only to a name that is a project `.html` file).
- Produces: `usePreviewMessages(frame: RefObject<HTMLIFrameElement | null>, handlers: { onReady(): void; onConsole(e: Omit<ConsoleEntry, 'id'>): void; onNavigate(file: string): void })`.
- Constants: `REFRESH_DELAY_MS = 700`, `CONSOLE_MAX_ENTRIES = 200`, `CONSOLE_MAX_CHARS = 2000`.
- Fixed copy: pane title "Preview"; refresh button label "Refresh preview"; switch "Auto-refresh"; console title "Console", button "Clear", empty line "Nothing logged yet."; missing entry "This project has no index.html." with button "Create index.html"; iframe `title="Preview of your page"`.

- [ ] **Step 1: Write failing tests:**
  - the iframe has `src="/preview-frame/"` and `sandbox="allow-scripts allow-forms"` exactly.
  - on `ready` from the frame's window, the pane posts `{ type: 'render', html }` to that window with target `'*'`.
  - Review Focus 3: a message whose `source` is another window, or the previous frame's window after a refresh, changes nothing.
  - malformed messages are ignored: unknown `type`, unknown `level`, non-string `text`; a long `text` is cut to `CONSOLE_MAX_CHARS`; markup in `text` appears as text (`<b>` is not an element).
  - a file change refreshes `REFRESH_DELAY_MS` after the last change; `beforeRefresh` is awaited first; with Auto-refresh off only the button refreshes.
  - each refresh remounts the iframe and empties the console; the console keeps the last `CONSOLE_MAX_ENTRIES`; "Clear" empties it; the list is `role="log"`.
  - no `index.html` shows the fixed copy and the button calls `onCreateIndex`.
  - `navigate` to `about.html` (exists) re-renders with that entry; to `nope.html` or `style.css` does nothing.
  - under `md` (mock `matchMedia`): a three-button switcher Files / Code / Preview shows one pane at a time; the editor's content survives switching.
- [ ] **Step 2: Run** `npx vitest run src/projects` — expected: FAIL.
- [ ] **Step 3: Implement.** Remount by changing the iframe's React `key`. Errors show their `file:line` when present.
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npm run type-check`, `npm run build` — expected: PASS.
- [ ] **Step 5: Commit** `feat(projects): add the live preview, console and phone layout`.

### Task 9: Whole-feature checks and the pull request

**Files:** fixes only, wherever the checks point.

- [ ] **Step 1: Browser check in development.** Start Django on port 8011 and sign in (`test@pythonlearning.studio` / `testpass123`). Create a project; confirm the starter page renders, a click logs to the console, an edit to `style.css` shows after the delay, a reload brings everything back, and at 390×844 the pane switcher works. In `script.js` add `fetch('/api/v1/auth/user/').then(r => console.log(r.status))` and confirm the console shows `401`; add `localStorage.setItem('a','1'); console.log(localStorage.getItem('a'))` and confirm `1`; add a `<form>` with a `submit` handler that logs and calls `preventDefault()` and confirm it logs, then drop the `preventDefault()` and confirm the console says forms are not sent; call `alert('x')` and confirm the console message instead of a dialog; click a link to another site and confirm it is stopped and logged. Remove the test code.
- [ ] **Step 2: The same check under the production policy.** Run the production stack as `.github/workflows/docker-image.yml` does ("Start the production stack and load a page"), or run Django with `CONTENT_SECURITY_POLICY = production_policy([...])` set in a local settings module. Confirm in the browser's network panel that `/preview-frame/` carries only `PREVIEW_CSP`, the starter script runs, and the click logs. Check the line number of a thrown error in `script.js` in Chrome, Firefox and Safari; if it is offset, correct it in the runtime (spec, "Building the page"). Record what was run and seen for the PR description.
- [ ] **Step 3: Accessibility.** Run the `wcag-accessibility-auditor` agent on `frontend/src/projects/`; fix what is real; re-run the tests touched.
- [ ] **Step 4: States and motion.** One `crafting-ui` pass over the two screens within `DESIGN.md` (loading, empty, error, saving states; reduced motion respected).
- [ ] **Step 5: Full local CI set:** `manage.py check`, `makemigrations --check --dry-run`, `mypy apps/ --config-file=mypy.ini`, `manage.py test`, `pre-commit run --all-files` twice; in `frontend/`: `npm run type-check`, `npm run lint`, `npm test`, `npm run build`. Expected: all pass.
- [ ] **Step 6: One `/code-review` pass** on the branch diff (required: this is sandboxing code). Fix real findings; re-run the tests they touch.
- [ ] **Step 7:** `git fetch origin`, check open PRs for overlap, rebase if `main` moved, push, open the PR. The description lists every check run with its result, the two browser checks, the known limit (an endless loop can freeze the tab), and what is deliberately untouched (the old playgrounds).
