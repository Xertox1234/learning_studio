# Python Learning Studio

<!-- Maintainers: a line belongs here only if it is a command or check, a place
     where the code misleads, or a decision the repository does not record, and
     no hook or CI job already enforces it. Tutorials, changelogs, file trees and
     endpoint lists do not belong: the code and git history hold them.
     Rewritten 2026-12 from a 788-line version; see git history. -->

A Django 6.1 and Wagtail 8.1 backend (Python 3.13, PostgreSQL) with a React 19 single-page app in `frontend/` (Vite 8, Tailwind 4, TypeScript 6). It teaches Python through courses and exercises written in Wagtail, runs learners' code in Docker, and has a forum that comes from the shared `wagtail_forum` package.

## How to work here

Size the process to the task. A typo, a doc edit or a config change needs no plan, no subagents and no review. A feature or a risky fix earns a plan and tests. Where a skill or plugin asks for more ceremony than the task needs, this file wins.

Review: before calling a change to application code done, run one review pass on the diff with the built-in `/code-review`, fix the findings that are real, and re-run the tests they touch. That is one pass, not a loop; review the fixes again only if they were large. Docs, comments, config and this file need no review. A change to authentication, permissions, code execution or HTML sanitising gets the pass however small it is.

CI runs on pull requests to `main` and on pushes to it (`.github/workflows/backend-ci.yml` and `frontend-ci.yml`): Django system checks, the missing-migration check and the backend tests on PostgreSQL; and for `frontend/`, the type-check, ESLint, Vitest and a production build. Run the same checks locally for the code you touch, and report what you ran. Two things CI does not cover: `mypy`, which is not clean yet, and Python lint (`.pre-commit-config.yaml` exists but its hooks are not installed and have never been run over the tree).

`manage.py check` and `manage.py test` fail with `security.E002` unless the Docker daemon is running. The tests mock the code executor, so start Docker rather than setting `CODE_EXECUTION_REQUIRE_DOCKER=False`, which makes two tests fail.

## Commands

```bash
# Backend. Python lives in ./.venv (3.13). ./venv is an unused 3.11 leftover.
# Every manage.py command needs the settings prefix, written out in full here once:
DJANGO_SETTINGS_MODULE=learning_community.settings.development .venv/bin/python manage.py runserver   # port 8000
.venv/bin/python manage.py test                      # all tests; needs PostgreSQL
.venv/bin/python manage.py test apps.api.tests.test_query_performance   # one module
.venv/bin/python manage.py makemigrations <app>      # always name the app
.venv/bin/python manage.py migrate
.venv/bin/mypy apps/ --config-file=mypy.ini
scripts/compile-requirements.sh    # after editing requirements.in or requirements-dev.in; never edit the .txt files

# First-time setup
python3.13 -m venv .venv && .venv/bin/pip install -r requirements.txt -r requirements-dev.txt
createdb learning_studio
.venv/bin/python manage.py migrate
.venv/bin/python manage.py create_wagtail_site       # home and blog pages
.venv/bin/python manage.py seed_default_forum        # forum index page and three starter boards; safe to rerun

# Frontend
cd frontend
npm run dev          # port 3000, or 3001 if 3000 is taken
npm test             # Vitest
npm run type-check   # tsc: strict for app code, looser config for src/forum
npm run lint
npm run build        # type-check, then production build
```

A fresh database has no users. Create one with `manage.py createsuperuser`; the docs and manual tests assume `test@pythonlearning.studio` / `testpass123`.

## What the code will not tell you

- **Settings module.** `manage.py` defaults to `learning_community.settings`, a package whose `__init__.py` defines nothing, so a command run without `DJANGO_SETTINGS_MODULE=learning_community.settings.development` does not get the development settings. The other command lines above leave the prefix out only to stay readable.
- **PostgreSQL only.** SQLite is refused at startup by the check `forum_host.E001`. Development uses a database named `learning_studio` on the local socket as your OS user; override with `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`.
- **Environment.** `SECRET_KEY` is required and lives in `.env`, which is never committed; settings refuse to start without it or with the placeholder value. `OPENAI_API_KEY` is optional. `NUM_PROXIES` is the number of reverse proxies in front of the app (0 in development, 1 in production), because rate limits read the client address through them.
- **Two frontends.** New UI goes in `frontend/src/`, written as `.ts` or `.tsx`. The root `package.json` and `webpack.config.js` build older bundles into `static/js/dist` for Django templates; change those only to maintain them.
- **Pinned tool choices.** Tailwind 4 runs through `@tailwindcss/vite`, so there is no PostCSS config to add. ESLint uses the flat config in `frontend/eslint.config.js`. TypeScript stays on 6 until typescript-eslint supports 7.
- **Wagtail.** Every page model is in `apps/blog/models.py`, courses, lessons and exercises included. React reads them through the function views in `apps/api/views/wagtail.py`, which look pages up by slug (Django models elsewhere in the API use ids); routes are in `apps/api/urls.py`. A new page type needs a view and a route there before React can see it.
- **Exercises.** Fill-in-the-blank templates mark blanks as `{{BLANK_1}}`, `{{BLANK_2}}`, and solutions are a JSON object keyed by blank number. Hints carry `triggerTime` and `triggerAttempts`. The editor widget is `BlankWidget` in `frontend/src/components/code-editor/InteractiveCodeEditor.jsx`.
- **Code execution needs Docker and has no fallback.** The non-Docker executors were removed for security, and `CodeExecutionService` raises when Docker is unavailable. A docstring in `apps/api/services/code_execution_service.py` and the `'fallback'` value in its status output still suggest otherwise; do not add a non-Docker path. `docker-compose.yml` starts only Redis, and PostgreSQL with `--profile db`. The views in `apps/api/views/code_execution.py` all require login, and the ones that run code are rate-limited with `@ratelimit`; a new endpoint that runs code needs both.
- **Query counts are tested.** The Wagtail list views use `prefetch_related` for many-to-many fields and `select_related` for foreign keys, and `apps/api/tests/test_query_performance.py` counts their queries. A new listing gets the same treatment and a test there.
- **Per-user data.** A viewset over data that belongs to one user uses `IsOwnerOrAdmin` from `apps/api/permissions.py`, filters `get_queryset` to that user (staff see everything), and sets the owner in `perform_create`. `apps/api/tests/test_object_permissions.py` covers this.
- **User-supplied HTML.** Render it through `sanitizeHTML`, `sanitizeStrict` or `sanitizeRich` from `frontend/src/utils/sanitize.js`; never pass unsanitised content to `dangerouslySetInnerHTML`. The copied forum code uses its own `createSafeMarkup` from `frontend/src/forum/utils/sanitize.ts`; leave that as upstream has it.
- **Python is type-hinted.** New functions and methods carry annotations; `mypy.ini` holds the configuration.

## Forum (`wagtail_forum`, shared with `plant_id_community`)

- **Backend**: the `wagtail_forum` package, pinned to a commit in `requirements.in`. Do not copy or patch its code here; change it in `plant_id_community` and bump the pin. Moderation and trust levels are the package's own.
- **Host glue** lives in `apps/forum_host/`: `api_urls.py` (mounts the package API at `/api/v1/forum/` and opens its four read views to guests), `throttling.py` (per-route rate-limit buckets, rates in `REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']`), `bootstrap.py` (moderator and "Forum Members" groups, image permissions, workflow), `checks.py` (PostgreSQL check).
- **Access**: guests may read public boards. Boards a guest must not see are set per board with the package's grants (`wagtail_forum.services.forum_permissions.set_grant` / `hide_for_everyone`) or a board password. Writing always needs login. `apps/forum_host/tests/test_public_reading.py` pins this down, including a test that fails if the package adds a view that would inherit the wrong default.
- **Frontend**: `frontend/src/forum/` is a TypeScript copy of the forum UI from `plant_id_community/web/src` (same commit as the pin in `requirements.in`), with `@/` imports rewritten to `@forum/`. Routes: `/forum/*` (public) and `/messages/*` (login), wired in `App.jsx`. Styles and colour tokens are scoped to `.forum-root` in `src/forum/forum.css`.
- **Files that differ from upstream** (a re-copy must carry these edits over; everything else is identical apart from the import rewrite):
  - written here, no upstream version or fully replaced: `ForumLayout.tsx`, `routes.tsx`, `forum.css`, `config/api.ts`, `contexts/AuthContext.tsx`, `services/authService.ts`, `services/blogService.ts`, `utils/csrf.ts`, `utils/csrfFetch.ts`, `utils/logger.ts`, `utils/forumAvatars.ts`
  - upstream files with local edits (plant features and branding removed, AI features off): `pages/forum/{CategoryListPage,ThreadDetailPage,ThreadListPage,SearchPage,NewThreadPage,UserProfilePage,ConversationPage,MessagesPage}.tsx`, `components/forum/{TipTapEditor.tsx,SeasonStatsGrid.tsx,forumMentionNode.ts}`, `services/capabilityLatch.ts`, `types/index.ts`, `utils/forumTones.ts`
  - left out on purpose: tests, `PlantCareAskPanel`, `IdentificationCard`, `rail/FromTheBlogModule`, `pushService`, plant identification and diagnosis types
- **Not available here**: live updates over WebSocket (threads poll instead) and the AI features (thread summary, draft assist), which are switched off in `src/forum/services/capabilityLatch.ts`.
- **Package pin**: `requirements.in` pins `wagtail_forum` to a commit on plant_id_community `main` that ships the package's templates and static files in non-editable installs (plant_id_community PR #1455). Do not pin anything older: earlier builds install Python files only, and the forum's admin pages then fail with `TemplateDoesNotExist`.
- **Old forum data**: a database that ran the removed django-machina forum still holds its tables. `manage.py drop_legacy_forum_tables` lists them and drops them only with `--confirm`; back the database up first.
- **API**: mounted at `/api/v1/forum/`. Guests may `GET` categories, boards, topics, posts and search; creating topics and posts needs login. The full route list is `wagtail_forum/api/urls.py` in the installed package.
