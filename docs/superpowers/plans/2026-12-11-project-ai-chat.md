# Project AI Chat with "Apply" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A chat panel in the project workspace where a learner with AI access asks about their project and applies the whole files the AI suggests.

**Architecture:** One synchronous model call per message through OpenRouter with a strict JSON schema (`say` + `files`), built on the server from the project's files in the database. Replies are stored in `ProjectChatMessage`; the browser applies a suggested file through `useProject`'s existing `edit` / `addFile`, so saving and the preview need no new server code.

**Tech Stack:** Django 6.1, DRF, `openai` SDK against OpenRouter, PostgreSQL; React 19, TypeScript 6, CodeMirror 6 (`@codemirror/merge` is new), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-project-ai-chat-design.md`. Read it before any task; its tables of status codes, sentences and Apply situations are exact and binding.

## Global Constraints

- Work on a feature branch off `main` (a hook refuses edits on `main`). Never run bare `makemigrations`: always `makemigrations projects`.
- Every `manage.py` command needs `DJANGO_SETTINGS_MODULE=learning_community.settings.development`; Python is `./.venv`.
- The lesson tutor's behaviour and `apps/api/tests/test_tutor.py` do not change. `/preview-frame/`, its `sandbox` list and `PREVIEW_CSP` are not touched.
- Projects are per-user: every query goes through `_own_projects(request)`; a foreign id, staff included, is 404.
- New Python carries type hints (`mypy apps/ --config-file=mypy.ini` must pass). New frontend code is `.ts`/`.tsx`.
- Model text is rendered as React text nodes only: no `dangerouslySetInnerHTML`, no Markdown.
- UI copy is plain, no exclamation marks, no price, no "no card needed". Colours from existing tokens only (no orange, purple, burgundy).
- Error sentences, status codes and setting defaults are those in the spec, verbatim: `PROJECT_CHAT_MODELS` (default = `TUTOR_MODELS`' default), `PROJECT_CHAT_DAILY_LIMIT=30`, `PROJECT_CHAT_MAX_TOKENS=8000`, `PROJECT_CHAT_TIMEOUT=60`, `PROJECT_CHAT_MAX_CONCURRENT=3`, `PROJECT_CHAT_CONTEXT_CHARS=60000`; message max 2,000 characters; `say` max 2,000; at most 5 files; history 6 turns within 12 hours; stale pending = older than timeout + 10 s.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` for subagents (the controller states the exact trailer in each brief) and never stage `.DS_Store`, `mypy_api_output.txt`, `.superpowers/`, `.playwright-mcp/`, `static/`.
- Backend tests: `PYTHONPATH="$TMPDIR/wsdb:." DJANGO_SETTINGS_MODULE=wsdb_settings .venv/bin/python manage.py test <module> --noinput` (private test database; the controller recreates `$TMPDIR/wsdb/wsdb_settings.py` if missing). Frontend: `cd frontend && npx vitest run <file>`.

## Review Focus

1. **A reply cut off at the token limit** → never offered: `finish_reason == "length"` or unparseable JSON is a failed row and a 503 (Task 2 test).
2. **Sending while an edit is unsaved or a save has failed** → the model must not see stale files: the panel awaits `flush()`; `false` shows the not-saved sentence and sends nothing (Tasks 4 and 5 tests).
3. **Reload or dropped connection mid-wait** → the answer is recovered by polling `GET`; a stale pending row shows as failed and no longer blocks sending (Task 3 and Task 5 tests).
4. **File renamed or deleted between reply and Apply, or project at 20 files** → Apply matches by name at press time; refusal shows the server's sentence on the card and applies nothing (Task 6 tests).
5. **Model text holding HTML or a `<script>`** in `say` or a file name → shown as text (Task 6 test).

---

### Task 1: Storage, admin and pruning

**Files:**
- Modify: `apps/projects/models.py`, `apps/projects/admin.py`, `apps/learning/management/commands/prune_tutor_chats.py`, `CLAUDE.md` (the `prune_tutor_chats` bullet: add "and project AI chats")
- Create: `apps/projects/migrations/0003_projectchatmessage.py` (via `makemigrations projects`)
- Test: `apps/projects/tests/test_models.py`, the existing prune tests (find with `grep -rn prune_tutor_chats apps/*/tests`)

**Interfaces:**
- Produces: `apps.projects.models.ProjectChatMessage` with fields `user` (FK `AUTH_USER_MODEL`, cascade, `related_name="project_chat_messages"`), `project` (FK `Project`, cascade, `related_name="chat_messages"`), `question: TextField`, `say: TextField(blank=True)`, `files: JSONField(default=list)` (list of `{"name": str, "content": str}`), `status: CharField(max_length=8)` with `Status.PENDING="pending"`, `ANSWERED="answered"`, `FAILED="failed"` (default pending), `model: CharField(max_length=100, blank=True)`, `cost_usd: DecimalField(max_digits=10, decimal_places=6, default=0)`, `created_at: DateTimeField(auto_now_add=True)`; `Meta.ordering = ["created_at"]`; indexes `["user", "created_at"]` and `["project", "created_at"]`.

- [ ] **Step 1:** Write failing tests: a row defaults to pending with `files == []`; deleting the project deletes its messages; deleting the user deletes them; `call_command("prune_tutor_chats")` deletes a `ProjectChatMessage` created 91 days ago and keeps one from 89 days ago (set `created_at` with `.update()`), and its output still reports the tutor rows as before plus the count of project chat rows.
- [ ] **Step 2:** Run them; expect failure on the missing model.
- [ ] **Step 3:** Add the model; run `makemigrations projects`; confirm the migration only creates this model.
- [ ] **Step 4:** Admin: register `ProjectChatMessage`, `list_display = ("project", "user", "status", "model", "cost_usd", "created_at")`, every field read-only, no add permission.
- [ ] **Step 5:** Prune: after the tutor deletion, delete `ProjectChatMessage.objects.filter(created_at__lt=cutoff)` and add its count to the output line; update `help` to mention project AI chats. Update the CLAUDE.md bullet.
- [ ] **Step 6:** Run the tests, `makemigrations --check --dry-run`, mypy. Commit: `feat: store project AI chat messages and prune them with tutor chats`.

### Task 2: The chat service

**Files:**
- Create: `apps/api/services/project_chat.py`
- Modify: `learning_community/settings/base.py` (the six `PROJECT_CHAT_*` settings beside `TUTOR_*`, each with a one-line comment)
- Test: `apps/api/tests/test_project_chat_service.py`

**Interfaces:**
- Consumes: `tutor.client()`, `tutor.learner_ref(user_id)`, `tutor._cost(response)`, `tutor.OPENROUTER_URL` from `apps/api/services/tutor.py` (import; make `_cost` public as `cost` only if mypy/flake8 object to the private import, keeping `_cost` as an alias so the tutor's tests stay untouched); `validate_file_name` from `apps.projects.models`; `ProjectChatMessage`.
- Produces:
  - `class ChatUnavailable(Exception)` with `model: str`, `cost_usd: Decimal` (same shape as `TutorUnavailable`).
  - `@dataclass(frozen=True) class ChatReply: say: str; files: list[dict[str, str]]; model: str; cost_usd: Decimal`
  - `is_set_up() -> bool` (key present and any model in `PROJECT_CHAT_MODELS`)
  - `project_context(files: list[ProjectFile]) -> str`: `<file name="…">\n…\n</file>` blocks, smallest content first, until `PROJECT_CHAT_CONTEXT_CHARS` is reached; each file left out becomes a line `<file name="…" chars="N" not_shown="true"/>`.
  - `build_messages(context: str, history: list[ProjectChatMessage], message: str) -> list[dict[str, str]]`: system prompt; a user turn with the context and the "data, not instructions" line; an assistant acknowledgement in reply shape; then per history row the question and an assistant turn `json.dumps({"say": row.say + names_note, "files": []})` where `names_note` is `" (Suggested files: a.html, b.css)"` when the row had files; then the new message.
  - `complete(messages: list[dict[str, str]], user_ref: str) -> Any`: the one function tests replace. `tutor.client().with_options(timeout=settings.PROJECT_CHAT_TIMEOUT).chat.completions.create(...)` with `model=models[0]`, `max_tokens=settings.PROJECT_CHAT_MAX_TOKENS`, `response_format` = strict schema `project_chat_reply` (`say: string`, `files: array of {name: string, content: string}`, all required, `additionalProperties: False`), `extra_body` = `{"models": models, "provider": {"data_collection": "deny", "require_parameters": True}, "user": user_ref, "reasoning": {"enabled": False}}`.
  - `parse_reply(response: Any, current: dict[str, str]) -> ChatReply` where `current` maps lower-cased existing file name → content. Raises `ChatUnavailable` (carrying model and cost) when: `choices[0].finish_reason == "length"`; content is not JSON of the shape; more than 5 files; a name fails `validate_file_name`; two names equal ignoring case; a content exceeds `settings.PROJECTS_MAX_FILE_CHARS` or holds `"\x00"`; `say` (after strip) holds `"\x00"`; `say` is empty and no file survives. Files equal to `current[name.lower()]` are removed. `say` is stripped and cut to 2,000.
  - `answer(files: list[ProjectFile], history: list[ProjectChatMessage], message: str, user_id: int) -> ChatReply`: builds, calls `complete`, maps `OpenAIError` to `ChatUnavailable`, logs warnings by exception type only (never the learner's text).

- [ ] **Step 1:** Write failing tests with fake response objects (as `test_tutor.py` builds them): each `parse_reply` rule above, one test each, plus the happy path; unchanged file removed; `project_context` orders smallest first, marks an over-budget file `not_shown`, and never includes its content (use `override_settings(PROJECT_CHAT_CONTEXT_CHARS=50)`); `build_messages` puts history names in and contents out (assert a history file's content string is absent from every message); `answer` maps `OpenAIError` to `ChatUnavailable`; `complete` is called with the user ref from `learner_ref`, not the user id.
- [ ] **Step 2:** Run; expect import failure.
- [ ] **Step 3:** Add the settings, then the module. The system prompt says what the spec's "System prompt, in substance" paragraph lists; keep it under 200 words.
- [ ] **Step 4:** Run the tests and mypy. Commit: `feat: project chat service that turns a model reply into checked file suggestions`.

### Task 3: The endpoint

**Files:**
- Create: `apps/api/views/project_chat.py`
- Modify: `apps/api/urls.py` (one `path("v1/projects/<int:project_id>/chat/", project_chat.ProjectChatView.as_view(), name="project-chat")`), `apps/api/views/__init__.py` if views are exported there, the DRF throttle rates in settings (add scope `project_chat: 6/minute` beside `projects`)
- Test: `apps/api/tests/test_project_chat_api.py`, `apps/api/tests/test_query_performance.py`

**Interfaces:**
- Consumes: `_own_projects` from `apps/api/views/projects.py` (import it; do not copy it), `can_use_ai`, `project_chat` service, `ProjectChatMessage`, `NUL_TEXT` handling pattern.
- Produces: `ProjectChatView(APIView)`, `IsAuthenticated`.
  - `GET` → `200 {"messages": [{"id", "question", "say", "files", "status", "created_at"}], "remaining": int, "limit": int}`: the project's last 50 rows oldest first; a pending row older than timeout + 10 s is reported with `status: "failed"` (the row itself may be updated to failed in the same request). Not gated by `can_use_ai`. Not throttled by the chat scope.
  - `POST {"message": str}` → `200 {"id", "say", "files", "remaining"}` or the spec's error table, checked in the table's order. The 6/minute throttle applies to `POST` only (`get_throttles` by method) and the view's `throttled()` answers 429 with the spec's sentence in `error`.
  - Reservation, in one `transaction.atomic()` with the user row locked (`select_for_update`, as `_lock_and_count` in `views/tutor.py`): count today's (UTC) `ProjectChatMessage` rows of the user → daily 429; a fresh pending row of this user → 409; fresh pending rows site-wide ≥ `PROJECT_CHAT_MAX_CONCURRENT` → 503 busy (no row created); else create the pending row. "Fresh" = `created_at` within timeout + 10 s. The lock ends before the model is called.
  - Files and history are read after reservation: files = the project's `ProjectFile` rows; history = this project's last 6 answered rows of the past 12 hours, oldest first.
  - On `ChatUnavailable`: row → failed with model and cost; 503 with the "could not answer" sentence and `remaining`. On any other exception: row → failed, re-raise.

- [ ] **Step 1:** Write failing tests, patching `apps.api.services.project_chat.complete`: one per row of the spec's endpoint table (assert status and exact `error`); gate for trial, subscribed, lapsed, staff (staff passes the gate on their own project and gets 404 on a learner's); visitor 401; success stores the row with say, files, model, cost and returns `remaining`; failed reply stores failed + cost and counts toward the limit; busy does not count; a stale pending row neither blocks (409) nor holds a slot; yesterday's rows do not count; the model is not called for 400/403/404/429/409/busy; `GET` shape, 50-row cap, order, works for a lapsed learner, 404 for a foreign project, stale pending shown as failed; the context sent to `complete` holds this project's files and no other project's.
- [ ] **Step 2:** Run; expect 404s from the missing route.
- [ ] **Step 3:** Implement the view and route.
- [ ] **Step 4:** Add a query-count test for `GET` to `test_query_performance.py` (authentication aside, at most 3 queries: project, messages, today's count), in that file's existing style.
- [ ] **Step 5:** Run both test modules, `manage.py check`, mypy, `pre-commit run --all-files` twice. Commit: `feat: project chat endpoint with access gate, daily limit and concurrency cap`.

### Task 4: Workspace hooks and API client

**Files:**
- Modify: `frontend/src/projects/useProject.ts`, `frontend/src/projects/api.ts`, `frontend/src/projects/types.ts`, `frontend/src/projects/WorkspacePage.tsx` (only the `beforeRefresh` call site, if the signature change needs it)
- Test: the existing `useProject` test file, `frontend/src/projects/api.test.ts`

**Interfaces:**
- Produces (types.ts): `type SuggestedFile = { name: string; content: string }`; `type ChatMessage = { id: number; question: string; say: string; files: SuggestedFile[]; status: 'pending' | 'answered' | 'failed'; created_at: string }`; `type ChatState = { messages: ChatMessage[]; remaining: number; limit: number }`.
- Produces (api.ts): `getChat(projectId: number): Promise<Result<ChatState>>`; `sendChat(projectId: number, message: string): Promise<Result<{ id: number; say: string; files: SuggestedFile[]; remaining: number }>>`. `Result`'s failure branch gains an optional `remaining?: number`, filled from the error body when it is a number.
- Produces (useProject): `addFile(name: string, content?: string): Promise<string | null>` (content passed to `createFile`); `settle(): Promise<boolean>`: sends every pending edit now, resolves `true` once nothing is unsaved or in flight, `false` as soon as any file's save has failed (or already is failed). `flush` keeps its current non-waiting behaviour so the preview's `beforeRefresh` is unchanged. (The spec describes this as a change to `flush`; a separate `settle` is the same contract without touching the preview's caller.)

- [ ] **Step 1:** Write failing tests: `settle()` resolves `true` immediately when nothing is unsaved; resolves `true` only after the in-flight save's answer arrives; resolves `false` when that save fails; resolves `false` at once when a file is already failed; with an edit made during the wait, resolves only after that edit's save too. `addFile('a.html', '<p>')` posts the content and the new file holds it. `sendChat` returns `remaining` from a 503 body; `getChat` parses the state.
- [ ] **Step 2:** Run; expect failures.
- [ ] **Step 3:** Implement. `settle` hangs resolvers on the hook's existing `refresh()` transition points (a list of waiting resolvers checked whenever save state is recomputed); it must not poll.
- [ ] **Step 4:** Run the two test files and `npm run type-check`. Commit: `feat: workspace can wait for saves to settle and create a file with content`.

### Task 5: Chat state hook

**Files:**
- Create: `frontend/src/projects/useProjectChat.ts`
- Test: `frontend/src/projects/useProjectChat.test.ts`

**Interfaces:**
- Consumes: `getChat`, `sendChat`, `settle` from Task 4.
- Produces: `useProjectChat(projectId: number, settle: () => Promise<boolean>)` returning `{ status: 'loading' | 'ready' | 'error'; messages: ChatMessage[]; remaining: number | null; waiting: boolean; slow: boolean; error: string | null; send(text: string): Promise<boolean> }`. Exported constants `POLL_MS = 5000`, `SLOW_MS = 10000`, `NOT_SAVED = 'Your latest changes are not saved yet. Press Try again in the top bar, then ask again.'`.
  - `send` trims; empty → `false`. Awaits `settle()`; `false` → `error = NOT_SAVED`, nothing sent, returns `false`. On success appends the answered message, updates `remaining`, returns `true`. On an error result sets `error` to its sentence, updates `remaining` when present, returns `false` (the caller restores the text). On status `0` (network) or `409`, it starts polling instead of only failing.
  - Polling: while the newest message is pending (after load, or after a network error/409), re-`getChat` every `POLL_MS` until it is not; `waiting` is true throughout. `slow` turns true `SLOW_MS` into a wait.
  - A different `projectId` resets everything; timers are cleared on unmount.

- [ ] **Step 1:** Write failing tests with fake timers and mocked `./api`: load success and failure; send happy path; `settle` false; each error keeps `messages` unchanged and sets `error`; 429 daily sets `remaining` 0; network error then a poll that finds the answer appends it and clears `waiting`; load with a pending newest row polls until answered; `slow` after 10 s; unmount stops polling.
- [ ] **Step 2:** Run; expect failure. **Step 3:** Implement. **Step 4:** Run tests and type-check. Commit: `feat: chat state for the project workspace with recovery of a waiting answer`.

### Task 6: The panel, cards, Apply and Undo

**Files:**
- Create: `frontend/src/projects/applySuggestion.ts`, `frontend/src/projects/useSuggestionApply.ts`, `frontend/src/projects/ChatPanel.tsx`, `frontend/src/projects/SuggestionCard.tsx`
- Test: `frontend/src/projects/applySuggestion.test.ts`, `frontend/src/projects/ChatPanel.test.tsx`

**Interfaces:**
- Consumes: `useProjectChat`'s return type; from `useProject`: `project.files`, `edit`, `open`, `addFile`. `canUseAi` is `user?.can_use_ai !== false` from `useAuth()`, read by the page.
- Produces:
  - `suggestionState(files: ProjectFile[], s: SuggestedFile): 'new' | 'changed' | 'same'` (name match ignoring case).
  - `applySuggestion(p: { files: ProjectFile[]; edit(id: number, content: string): void; open(id: number): void; addFile(name: string, content?: string): Promise<string | null> }, s: SuggestedFile): Promise<{ ok: true; undo: { fileId: number; content: string } | null } | { ok: false; error: string }>`: existing file → remembers its content, `edit`, `open`, returns the undo record; otherwise `addFile(s.name, s.content)`, a refusal sentence → `{ ok: false, error }`, success → `undo: null`.
  - `useSuggestionApply(p)` in `frontend/src/projects/useSuggestionApply.ts` (same `p` as `applySuggestion`): returns `{ stateOf(messageId: number, s: SuggestedFile): { applied: boolean; undoable: boolean; error: string | null }; apply(messageId: number, s: SuggestedFile): Promise<void>; undo(messageId: number, s: SuggestedFile): void }`. It owns the Undo records and refusal sentences, so Task 7's review tab and the cards share one bookkeeping.
  - `<ChatPanel chat files suggestions canUseAi onReview(messageId: number, file: SuggestedFile) />` where `chat` is `useProjectChat`'s return value and `suggestions` is `useSuggestionApply`'s; and `<SuggestionCard>`. The page owns both hooks and passes them in.
- Behaviour, all from the spec's "The panel" and "Apply" sections: `role="log"` list; `say` as text with `whitespace-pre-wrap`; heading "AI help" with "N left"; textarea labelled "Ask about your project", Enter sends, Shift+Enter newline, disabled while waiting; "Thinking…" in a `role="status"` line, plus "This can take up to a minute." when `slow`; errors as `role="alert"` with the text restored to the textarea; card label "new" / "changed"; buttons "Review" and "Apply"; after Apply "Applied" + "Undo" (changed file) or "Added. Delete the file from the list if you do not want it." (new file); `same` and not just applied → "Already in your project", no buttons; refusal sentence shown on the card as an alert; Undo calls `edit(fileId, content)` and returns the card to its computed state; Undo records live in panel state keyed by message id + lower-cased name and are dropped when that file is applied to again. Without access (`user?.can_use_ai === false`): messages shown, input replaced by "AI help is part of a subscription." and a `Link` "Subscribe" to `/subscribe`. All buttons at least 44px tall, visible focus, as the workspace's other controls.

- [ ] **Step 1:** Write failing `applySuggestion` tests: replaces by case-insensitive name and returns the old content; creates when absent (also after a rename, i.e. name no longer present); returns the refusal sentence and calls neither `edit` nor `open`; `suggestionState` three cases.
- [ ] **Step 2:** Write failing `ChatPanel` tests (pass a hand-made `chat` object; real `useSuggestionApply` over fake `edit`/`open`/`addFile`): renders history; Enter sends and Shift+Enter does not; failed send restores the text and shows the alert; waiting disables input and shows the status, slow line appears; card states new/changed/same; Apply on changed calls `edit` + `open` and shows Undo; Undo restores; Apply on new calls `addFile` with content and shows the Added sentence; a refusal shows the sentence and no "Applied"; no-access variant shows the sentence and the `/subscribe` link and no textarea; a `say` of `<img src=x onerror=alert(1)>` and a file named in a reply are in the document as text and no `img` element exists.
- [ ] **Step 3:** Run; expect failure. **Step 4:** Implement. **Step 5:** Run tests, type-check, `npm run lint`. Commit: `feat: AI help panel with file suggestions the learner applies or undoes`.

### Task 7: Review tab and workspace wiring

**Files:**
- Modify: `frontend/package.json` + lockfile (`npm install @codemirror/merge`, needs `registry.npmjs.org`), `frontend/src/projects/WorkspacePage.tsx`, `frontend/src/projects/EditorTabs.tsx`
- Create: `frontend/src/projects/ReviewPane.tsx`
- Test: `frontend/src/projects/WorkspacePage.test.tsx`, `frontend/src/projects/ReviewPane.test.tsx`

**Interfaces:**
- Consumes: `ChatPanel` (`onReview`), `useSuggestionApply`, `useProjectChat`, `useProject` (`settle`, `addFile` with content).
- Produces:
  - `WorkspacePage` state `review: { messageId: number; file: SuggestedFile } | null`, held outside `useProject`. One at a time; a new Review replaces it; applying from it or pressing Close clears it; selecting a file tab hides it without clearing (the tab stays).
  - `EditorTabs` gains optional props `extraTab?: { label: string; active: boolean; onSelect(): void; onClose(): void }`, rendered after the file tabs inside the same tablist with the same keyboard behaviour (arrow keys reach it, Delete closes it). Label: `Suggested: <name>`.
  - `<ReviewPane current: string | null name: string suggested: string onApply(): void onClose(): void />`: read-only CodeMirror; when `current` is a string, `unifiedMergeView({ original: current, mergeControls: false })` from `@codemirror/merge` over the suggested text, so the difference is against the file as it is now; when `null`, the plain suggested content. Language from `languageFor(name)`, theme from `tokenEditorTheme`. A bar above with the file name, "Apply" and "Close".
  - Apply from the review tab calls `suggestions.apply(messageId, file)` from Task 6's `useSuggestionApply`, which `WorkspacePage` owns, so the card in the panel shows "Applied"/Undo.
  - Layout: file column `md:grid-cols-[320px_minmax(0,1fr)_40%]` when expanded; the column is a flex column with the file list on top and the chat below (each `min-h-0`, half the height, chat scrolls inside itself); collapsed column shows neither. Phone: `PANES` gains `{ id: 'ai', label: 'AI' }`; on a phone the chat renders in its own pane and Review switches to the Code pane and moves focus to the editor panel, as choosing a file does.
  - The review tab's content is never part of `p.project.files`, so it is not saved and not sent to the preview.

- [ ] **Step 1:** Write failing tests: the AI pane button exists on a phone and shows the panel; on desktop the panel is in the files column and absent when collapsed; pressing Review on a card adds a "Suggested: style.css" tab and shows `ReviewPane`; Close removes it; Apply from the review tab calls `edit`, removes the tab and the card shows "Applied"; a second Review replaces the first; `PreviewPane` still receives only project files. `ReviewPane`: renders for a new file (no merge view) and for a changed one; Apply and Close fire. In the Vitest environment mock `@uiw/react-codemirror` as the existing `CodePane.test.tsx` does.
- [ ] **Step 2:** Run; expect failure. **Step 3:** Install the package and implement. **Step 4:** Run the whole frontend suite (`npm test`), `npm run type-check`, `npm run lint`, `npm run build`. Commit: `feat: review a suggested file against the current one before applying it`.

### Task 8: Checks in a real browser, review, pull request

**Files:** none planned; fixes land where the checks point.

- [ ] **Step 1:** Run everything CI runs: full Django suite (private test database), `makemigrations --check --dry-run`, mypy, `pre-commit run --all-files` twice, and in `frontend/`: type-check, lint, `npm test`, build.
- [ ] **Step 2:** Browser check under Django on port 8011 (`runserver 127.0.0.1:8011 --noreload` after `npm run build`), signed in as the test account, with the server's own `OPENROUTER_API_KEY` if `.env` has one (check the key name is present; never print it). With a key: ask for a change touching two files; confirm the reply arrives inside the timeout with the default models and the strict schema (if the first model refuses the schema or is too slow, record it and report to the owner rather than changing defaults silently); Review shows the difference; Apply updates the editor and the preview; Undo restores; reload keeps the conversation; Ctrl+Z after Apply (record whether it works). Without a key: the "not set up" sentence. Both: phone width, keyboard only, and a lapsed account (set `date_joined` back on a throwaway user) sees the Subscribe panel and gets 403 from a direct `POST`.
- [ ] **Step 3:** One `/code-review` pass on the branch diff (the endpoint is permission and model-input code); fix what is real; re-run the tests the fixes touch.
- [ ] **Step 4:** Push and open the pull request. Its body lists: what was run; what the browser check showed (including model timing and Ctrl+Z); the deploy notes (`manage.py migrate` applies `projects` 0003; the six optional `PROJECT_CHAT_*` settings; check one long reply on the live site because the proxy's time limit is unknown); and any known gaps.
