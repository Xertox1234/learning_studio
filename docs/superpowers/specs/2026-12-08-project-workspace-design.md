# Project workspace (the new playground) — design

Date: 2026-12-08. Project 1 of 2 (workspace → AI chat with "Apply").

## Intent

The owner is moving the product "away from just python and more towards full stack and coding with AI". The playground becomes a place where a learner builds small web projects: several files, an editor, and a live preview of the page they are making, saved to their account so they can come back to it. Project 2 adds an AI panel that suggests code the learner applies. This document covers project 1 only, and leaves room for project 2.

Today's playground at `/playground` is a single editor that runs Python (its server route was a stub until commit `479b67b` on 2026-12-08). It stays as it is; the workspace is a new, separate screen.

## Decided by the owner

- The shape, from a reference screenshot of a web-project IDE: a full-screen workspace with a file list, a tabbed editor, an AI chat docked under the file list, and a live preview on the right. Borrow the layout idea, not that product's styling.
- **Web projects first** (HTML, CSS, JavaScript with a live preview). Python projects may follow later.
- The AI **suggests code the learner applies**; a more capable AI is "a different project entirely".
- **No Share** and **no collaboration features** for now. Projects are private to their owner.
- Standing rule (2026-12-08): anything AI is for subscribers or accounts in the free trial. It applies to project 2, not to this one.

## My calls (the owner has seen the first six and did not object; none was explicitly approved)

- Projects are saved to the account, with a "My projects" list; work saves itself.
- A new project starts with `index.html`, `style.css`, `script.js` holding a small working page.
- The preview updates as you type, with a refresh button and a console strip.
- Usable on a phone, one pane at a time.
- Plain HTML/CSS/JS only. No JSX and no build step in the browser.
- The old playgrounds are **not touched** in this work (see Constraints).
- New address `/projects`, a new Django app `apps/projects`, and a new frontend folder `frontend/src/projects/`.
- No separate mockup round. Build with the tokens and components `DESIGN.md` already defines; the owner reviews the look in the running app.
- Settled after a builder's read of this document (2026-12-08), all mine: forms work in the preview; `localStorage` works but only in memory; `fetch` of a project file works; "saved before refresh" means sent; staff get no special access through the API.

## Goals

- A signed-in learner can create a project, edit its files, see the result, close the tab, and find everything as they left it.
- The preview behaves the same in development and under the production Content Security Policy.
- Learner-written code can never act as the learner on this site.

## Non-goals

Sharing or public links; collaboration; the AI panel (project 2); Python projects; JSX, TypeScript or any in-browser build step; `import` between project files; folders; image or other binary uploads; version history; a "Format" button; removing or repairing the old playgrounds.

## Anti-goals

- Code in the preview reading the learner's cookies or calling this site's API as them.
- A preview that works on a laptop and breaks after deploy.
- Lost work: an edit the learner saw on screen that is gone after a reload, without having been told that saving failed.

## Constraints

- **Open PR #119 (another session, landing page)** edits `apps/api/views/wagtail.py` (it implements the old playground route), `apps/blog/models.py`, `apps/learning/models.py`, `apps/api/urls.py`, `apps/frontend/middleware.py`, `frontend/src/App.jsx` and `Navbar.jsx`. Keep edits to shared files to single added lines, fetch and check #119's state before opening a PR, and rebase rather than resolve by hand where both changed a line.
- **Old playgrounds stay.** `WagtailPlaygroundPage.jsx`, `CodePlaygroundPage.jsx`, `AdvancedCodePlayground.jsx`, the `CodePlaygroundPage` model, the Django template at `/playground/` and everything in `templates/learning/` are left exactly as they are. `EditableCodePlayground.jsx` is not changed either: coding exercises use it (todo 033).
- **Production CSP** (`learning_community/settings/content_security_policy.py`): `script-src 'self'` plus named CDN files, no inline scripts, `frame-src 'self'` plus three video hosts, `frame-ancestors 'none'`. `X_FRAME_OPTIONS = "DENY"` in base settings. Development has no CSP, so only a check under the production policy proves the preview works.
- **API rules** (`.claude/rules/api.md`): per-user data uses `IsOwnerOrAdmin`, a queryset filtered to the user, owner set in `perform_create`; serializers name their fields; a missing object is a 404; listings get a query-count test; viewset rate limits are DRF throttles (`RateLimitMixin`), not `@ratelimit` on `dispatch`.
- **Frontend rules**: new code is `.ts`/`.tsx`; colours only through the role tokens (`npm run lint` runs `check-colours.mjs`); one `go` button per view; CodeMirror colours from `tokenEditorTheme` / `tokenHighlighting`.
- **Migrations**: only `makemigrations projects`. Never the bare command.
- **Review**: the preview frame is security code in the sense of `CLAUDE.md` ("code execution, HTML sanitising"), so this work gets the `/code-review` pass whatever its size.

## Approaches considered

**Preview**

- *Write the page into the frame from the browser (`srcdoc` or a blob URL).* Simplest. Rejected: such a frame inherits the embedding page's CSP, so in production every inline script in the learner's page is blocked. It would pass every local check.
- *A preview shell served by Django, shown in a sandboxed frame* (**picked**). One small view with its own response headers. Works the same everywhere; no deploy changes.
- *A separate origin for previews.* The strongest isolation and what Share will need. Rejected for now: DNS, TLS and deploy work that private projects do not need. The shell design below moves to another origin without changing the workspace.

**Storage**

- *One row per project with the files in a JSON field.* One request saves everything, but every keystroke-save rewrites every file and two tabs overwrite each other's whole project.
- *A project row and a row per file* (**picked**). Saving, renaming and deleting touch one file; limits are easy to enforce.

**Where the code lives**

- *Inside `apps/learning` and `apps/blog`.* Rejected: both have models files and migrations that other sessions are changing now.
- *A new app, `apps/projects`* (**picked**). Its own models and its own migration history.

## Behaviour

### Addresses

| Address | What | Layout |
|---|---|---|
| `/projects` | "My projects": the list | inside the site `Layout`, signed in only |
| `/projects/:id` | the workspace | full screen, outside `Layout`, signed in only (as the lesson route is in `App.jsx`) |
| `/preview-frame/` | the preview shell (Django view) | framed only |

Add `"projects"` to `REACT_ROUTES` in `apps/frontend/middleware.py`, and a `/preview-frame` entry to the dev-server proxy in `frontend/vite.config.*` (it proxies only `/api`, `/accounts`, `/static` and `/media` today, so on port 3000 the frame would otherwise load the React app). In `Navbar.jsx` the "Playground" entry points at `/projects`; its label stays "Playground" (it matches `DESIGN.md`'s header). That one-line change does not alter the old page, which stays reachable at `/playground`.

### My projects

- Each project shows its name and when it was last changed, newest first. Opening one goes to the workspace.
- "New project" is the view's one `go` button. It creates "Untitled project" with the starter files and opens it.
- Rename in place; delete asks for confirmation and says the files go with it.
- Empty state: one line of text and the same button.
- At the project limit the button is replaced by a line saying how many projects an account can hold.

### Workspace

```
┌───────────────────────────────────────────────────────────────┐
│ ←  My projects / Untitled project ✎            Saved          │
├──────────────┬──────────────────────────┬─────────────────────┤
│ Files      + │ index.html │ style.css × │ Preview          ⟳  │
│  index.html  │ 1  <!doctype html>      │                     │
│  style.css   │ 2  <h1>Hello</h1>       │  Hello              │
│  script.js   │                          │                     │
│              │                          ├─────────────────────┤
│              │                          │ Console        Clear│
│              │                          │ > clicked 1 time    │
└──────────────┴──────────────────────────┴─────────────────────┘
```

- **Top bar:** back to the list, the project name (editable in place), and the save state.
- **Files:** the list, an add button, and rename and delete on each file. Clicking a file opens it in a tab. The panel can be collapsed. The lower half of this column is where project 2 docks the AI chat; until then the file list takes the full height and nothing is shown in its place.
- **Editor:** one tab per open file; closing a tab does not delete the file. CodeMirror 6 through `@uiw/react-codemirror`, language chosen from the file's extension (`@codemirror/lang-html`, `-css`, `-javascript` are installed), colours from `tokenTheme.ts`. A file with another extension is plain text.
- **Preview:** shows `index.html`. It refreshes about 700 ms after the learner stops typing, and on the refresh button. An "Auto-refresh" switch (on by default) lets the learner turn the timer off.
- **Console:** `console.log/info/warn/error` output, uncaught errors and unhandled promise rejections from the preview, newest at the bottom, with the file name and line for errors where the browser gives them. "Clear" empties it; each refresh starts it empty. It keeps the last 200 entries and truncates an entry at 2,000 characters.
- **A project with no `index.html`:** the preview says so, and offers to create it.
- **Phone (under the `md` breakpoint):** one pane at a time, chosen from a bar of Files / Code / Preview. The console sits under the preview in the Preview pane. Use the phone type scale in `DESIGN.md`.

### Saving

- An edit is saved about one second after the learner stops typing in that file, by sending that file's whole content. Renames, new files and deletes are sent at once.
- The top bar shows "Saving…", "Saved", or "Not saved" with a "Try again" button. While anything is unsaved, leaving the page asks for confirmation (`beforeunload`). When the tab is hidden the pending save is sent at once, with `keepalive` when the request body is under 60,000 bytes (the browser refuses `keepalive` bodies over 64 KiB) and as an ordinary request otherwise; for a larger file the `beforeunload` confirmation is the protection.
- A pending save is **sent** before the preview refreshes; the refresh does not wait for the server's answer. A request already handed to the browser normally completes even if the page's script then hangs. A hang in the same instant as a failed save can still lose that one edit; this is accepted.
- The same project open in two tabs: the later save of a file wins. Nothing detects or merges the conflict. This is deliberate.
- A save refused by the server (file too large, signed out) leaves the text in the editor and shows the reason beside "Not saved".

### Files and limits

- File names are flat (no folders): `^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`, unique in the project without regard to case, ending in `.html`, `.css`, `.js`, `.json`, `.txt`, `.md` or `.svg`. The last four are data the page can `fetch` or show (see "Building the page").
- Limits, as settings with these defaults: 20 projects per user, 20 files per project, 100,000 characters per file, 80 characters in a project name. The server enforces all of them and answers 400 with a sentence the UI can show.
- The starter files are created by the server in the same transaction as the project. Their content is a heading, a button and a counter: enough that the preview and the console both show something on first open (the script logs each click).

## The preview

### Isolation

`/preview-frame/` is a Django view that returns one fixed HTML document, the shell. It sends its own headers instead of the site's:

- `Content-Security-Policy` (replacing the site policy for this response, with django-csp 4's per-view override):
  `sandbox allow-scripts allow-forms; default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https:; style-src 'unsafe-inline' https:; img-src https: data: blob:; font-src https: data:; media-src https: data: blob:; connect-src https:; form-action 'none'; base-uri 'none'; frame-src 'none'; frame-ancestors 'self'`
- `X-Frame-Options: SAMEORIGIN` for this view only (`@xframe_options_sameorigin`).

Set the policy with django-csp 4's `@csp({...})` decorator or by writing the header on the response. Do not use `csp_replace` or `csp_update`: they emit nothing while `CONTENT_SECURITY_POLICY` is unset, which is the case in development and in tests, and the frame would then have no `sandbox` header there.

The workspace embeds it as `<iframe sandbox="allow-scripts allow-forms" src="/preview-frame/" title="Preview of your page">`.

`sandbox` without `allow-same-origin`, set both on the element and in the response header, gives the document an opaque origin. The header matters because it also covers someone opening `/preview-frame/` directly in a tab. The token list is exactly `allow-scripts allow-forms`: no `allow-same-origin`, `allow-popups`, `allow-modals` or `allow-top-navigation`, ever; a test pins this. `allow-forms` is there because without it the browser never fires `submit`, so the beginner's `<form>` with a `submit` handler would silently do nothing; `form-action 'none'` still stops a form from actually being sent anywhere, and the injected script logs "Forms are not sent anywhere in the preview" when a submit is not prevented.

What keeps learner code from acting as the learner is three things together, and the tests name each:

- **The opaque origin.** The frame cannot read this site's cookies, storage or pages.
- **`SameSite=Lax` on every auth cookie** (`AUTH_COOKIE_SAMESITE`, `SESSION_COOKIE_SAMESITE`, `CSRF_COOKIE_SAMESITE`, in base and production settings). A request from the opaque frame is cross-site, so the browser does not attach them. Add a test that fails if any of the three stops being `Lax` or `Strict`, with a comment pointing here.
- **CSRF.** Unsafe API methods need the token, which the frame cannot read.

The frame's `connect-src https:` does let it send requests to this site; they arrive as a visitor's. Development's CORS setting (all origins, with credentials) does not change that, because no cookie is attached. Confirm it in the browser check below by calling `/api/v1/auth/user/` (or the current "who am I" route) from the starter script and seeing a 401.

Learner pages may load scripts, styles, fonts and images from `https:` hosts and call `https:` APIs. That is wanted (CDN libraries, public APIs) and safe here because the frame holds nothing but the learner's own project.

The view takes no parameters and never puts project content in its response. Content only arrives through `postMessage`.

### Message protocol

1. The shell's inline script posts `{type: "ready"}` to `window.parent`.
2. The workspace answers with `{type: "render", html}` posted to the frame's `contentWindow` with target origin `"*"` (an opaque origin cannot be named). The payload is the learner's own project, so `"*"` leaks nothing that is not theirs.
3. The shell accepts a message only when `event.source === window.parent`, then replaces itself: `document.open(); document.write(html); document.close()`. The sandbox and CSP stay in force for the written document.
4. To refresh, the workspace reloads the frame (a new `key`, or resetting `src`) and waits for the next `ready`. A frame is rendered once and then thrown away, so state from the last run never leaks into the next.
5. The written page posts `{type: "console", level, text, file?, line?}` and `{type: "navigate", file}` to the parent.

The workspace accepts a message only when `event.source` is the current frame's `contentWindow`. Everything in it is untrusted: validate `type` and `level` against fixed lists, coerce the rest to strings, cap lengths, and render as text nodes, never as HTML.

### Building the page

A pure function in the browser, `buildPreview(files, entry = "index.html")`, returns the HTML string:

- Parse the entry file with `DOMParser`.
- `<link rel="stylesheet" href="X">` where `X` names a project file becomes a `<style>` with that file's content. `<script src="X">` where `X` names a project file becomes an inline script with that content, with `</script` escaped and `//# sourceURL=X` appended so errors name the file. Check in Chrome, Firefox and Safari what line number an error then reports; if it counts from the top of the built document, subtract the script's starting line, which `buildPreview` knows.
- `src` or `href` on other elements that names a project `.svg` becomes a `data:` URL. References that do not name a project file are left alone.
- Insert, first in `<head>`, a script that wraps the `console` methods, listens for `error` and `unhandledrejection`, and posts each to the parent; replaces `alert`, `confirm` and `prompt` with functions that log "alert() is switched off in the preview. Use console.log."; and catches clicks on links: a link to a project `.html` file posts `navigate` (the workspace then renders that file as the entry), any other link is stopped and logged as "Links to other sites are switched off in the preview."
- The same injected script gives the page working stand-ins for what an opaque origin takes away: `localStorage` and `sessionStorage` become in-memory objects with the same methods (emptied at every refresh; the first use logs "Storage in the preview is emptied each time the page refreshes."), and `fetch` of a relative address that names a project file answers with that file's content (so `fetch("data.json")` works). `buildPreview` embeds the non-HTML files it needs for this as JSON. `XMLHttpRequest` is not covered.
- `type="module"` scripts are inlined like any other; `import` of another project file does not work in this version, and the console will show the browser's own error for it.

### Known limit

A learner script with an endless loop can freeze the frame, and in a browser that does not run sandboxed frames in their own process, the tab. Saving before every refresh and the Auto-refresh switch are the mitigations in this version. Do not build a watchdog.

## Data and API

### Models (`apps/projects/models.py`)

- `Project`: `user` (FK to the user model, cascade, `related_name="projects"`; named `user`, not `owner`, because `IsOwnerOrAdmin` only recognises `user`, `author`, `creator`, `reviewer` and `organizer`), `name`, `kind` (choices, only `"web"` today; there so Python projects need no migration of old rows), `created_at`, `updated_at`. Ordered by `-updated_at`. Index on `(user, updated_at)`.
- `ProjectFile`: `project` (FK, cascade, `related_name="files"`), `name`, `content` (text, may be empty), `updated_at`. Unique on `(project, Lower(name))`. Saving a file also bumps its project's `updated_at`.

Register both in the Django admin, read-only for `content`.

### Routes (`apps/api/views/projects.py`, added to `apps/api/urls.py`)

| Route | Does |
|---|---|
| `GET /api/v1/projects/` | the caller's projects: id, name, kind, updated_at. No file content. |
| `POST /api/v1/projects/` | create with starter files; answers the full project |
| `GET /api/v1/projects/<id>/` | the project and all its files with content |
| `PATCH /api/v1/projects/<id>/` | rename |
| `DELETE /api/v1/projects/<id>/` | delete with its files |
| `POST /api/v1/projects/<id>/files/` | add a file (name, optional content) |
| `PATCH /api/v1/projects/<id>/files/<file_id>/` | change name and/or content |
| `DELETE /api/v1/projects/<id>/files/<file_id>/` | delete the file |

- Signed in only; a visitor gets 401. Every queryset is filtered to `user=request.user` and the user is set on create. Another learner's project id answers 404, not 403, because the filtered queryset does not contain it.
- **Staff get nothing extra here.** This departs from the "staff see everything" half of the per-user data rule in `.claude/rules/api.md`, on purpose: the owner said projects are private, and a staff member's "My projects" must list only their own. Staff look at projects in the Django admin. Do not change `IsOwnerOrAdmin` (shared auth code); with the queryset filter it is not needed, and if it is used it must sit behind that filter. Say so in a comment and add the case to the tests: a staff user gets 404 on a learner's project.
- A file is looked up through its project (`project__user=request.user`), so a file id from someone else's project is a 404 as well. `ProjectFile` has no `user` attribute, so `IsOwnerOrAdmin` must not be relied on for it.
- Throttled with the existing `RateLimitMixin` / `ApiCallsThrottle`. Autosave is about one request a second while typing; check the throttle's rate allows that and give this viewset its own scope if it does not.
- Limits are counted inside a transaction with the owner's (for projects) or the project's (for files) row locked, the way `apps/api/views/tutor.py` reserves a message, so two requests cannot both take the last place.
- Serializers list their fields.

## Frontend structure (`frontend/src/projects/`)

Suggested units; the builder may regroup them:

- `api.ts`: typed calls for the routes above, using the app's existing request helper (cookies and CSRF).
- `buildPreview.ts`: the pure function above.
- `useProject.ts`: loads a project; holds files, open tabs, the active file and the save state; debounced saving.
- `ProjectsPage.tsx`, `WorkspacePage.tsx`, and components for the file list, tabs, editor pane, preview pane and console.
- The shell document lives with the Django view (a template in `apps/projects/templates/`), not in the Vite build.

Accessibility: file tabs follow the ARIA tabs pattern; the editor does not trap the Tab key without a documented way out (CodeMirror's Escape-then-Tab); the frame has a title; the console is a `role="log"` region; save state changes are announced politely; every control is reachable and operable by keyboard; targets are at least 44 px on phones.

## Tests and checks

- **Backend** (`apps/projects/tests/` or `apps/api/tests/`): owner can do everything; another learner gets 404 on every route, and so does a staff user; a visitor gets 401; the three auth cookies are `Lax` or `Strict`; each limit; file-name rules, including case-insensitive duplicates; starter files on create; cascade on delete; a query-count test for the list in `test_query_performance.py`; the preview view's headers (in development settings too: the CSP contains `sandbox allow-scripts allow-forms` and no other `allow-` token, `frame-ancestors 'self'`, `X-Frame-Options: SAMEORIGIN`, and the response body is the same whatever the query string).
- **Frontend** (Vitest): `buildPreview` (inlines CSS and JS, escapes `</script`, leaves outside URLs alone, missing entry file); message handling (ignores messages from another source, treats text as text); saving (debounce, failure state, retry); the workspace renders files, tabs and the phone pane switcher.
- **Under the production policy:** run the production Docker stack (`docker-image.yml` already starts it in CI) or the app with the production CSP enabled, open a project, and confirm the starter page's script runs, its click shows in the console, and a `fetch` of this site's "who am I" route from the preview answers 401. Report this check by name; it is the one that catches the `srcdoc` class of mistake.
- **Local CI set** from `CLAUDE.md`: `manage.py check`, `makemigrations --check --dry-run`, `mypy`, backend tests, `pre-commit run --all-files` twice; frontend type-check, lint, Vitest, build.
- **Review:** one `/code-review` pass on the diff, and the `wcag-accessibility-auditor` agent on the workspace components.
- **Design passes:** `crafting-ui` for states and motion once the screens work.

## Left to the builder

- Pane proportions, whether the dividers drag, and the collapsed-files affordance.
- Exact starter file content and UI copy, within the tone of the rest of the app (plain, no exclamation marks).
- Component and hook boundaries inside `frontend/src/projects/`.
- Whether the tests live under `apps/projects/tests/` or `apps/api/tests/`.
- Icons for file types (from `lucide-react`, already installed).

## Open, not blocking

- **Subscription gate.** New accounts get three free days and then need a subscription "for course work". There is no payment code yet. Whether the workspace (without AI) counts as course work is the owner's call when the gate is built; this design adds no gate.
- **The old playgrounds.** Once the workspace is live, removing `/playground`, `/playground-legacy`, the Django `/playground/` page and the `CodePlaygroundPage` model is a separate clean-up that needs the owner's explicit yes, after PR #119 has landed or closed.
- **Project 2 (AI chat with Apply)** gets its own design. Known inputs: the lesson tutor's service (`apps/api/services/tutor.py`) is built to withhold code and `TutorExchange` requires a Wagtail page, so the workspace AI needs its own prompt, endpoint and storage; whether it shares `TUTOR_DAILY_LIMIT` with lessons is a cost decision to make there.
