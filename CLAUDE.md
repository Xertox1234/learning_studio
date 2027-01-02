# Learning Studio

<!-- Maintainers: a line belongs here only if it is a command or check, a place
     where the code misleads, or a decision the repository does not record, and
     no hook or CI job already enforces it. Tutorials, changelogs, file trees and
     endpoint lists do not belong: the code and git history hold them.
     Rewritten 2026-12 from a 788-line version; see git history. -->

A Django 6.1 and Wagtail 8.1.1 backend (Python 3.13, PostgreSQL) with a React 19 single-page app in `frontend/` (Vite 8, Tailwind 4, TypeScript 6). It teaches Python through courses and exercises written in Wagtail, runs learners' code in Docker, and has a forum that comes from the shared `wagtail_forum` package.

## How to work here

Size the process to the task. A typo, a doc edit or a config change needs no plan, no subagents and no review. A feature or a risky fix earns a plan and tests. Where a skill or plugin asks for more ceremony than the task needs, this file wins.

Review: before calling a change to application code done, run one review pass on the diff with the built-in `/code-review`, fix the findings that are real, and re-run the tests they touch. That is one pass, not a loop; review the fixes again only if they were large. Docs, comments, config and this file need no review. A change to authentication, permissions, code execution or HTML sanitising gets the pass however small it is.

CI runs on pull requests to `main` and on pushes to it (`.github/workflows/backend-ci.yml` and `frontend-ci.yml`): Django system checks, the missing-migration check, `mypy`, the backend tests on PostgreSQL and the hooks in `.pre-commit-config.yaml` (isort, black, flake8, bandit and file checks) over every file, and a check that the requirements `.txt` files are what the `.in` files compile to (`scripts/check-requirements-lock.sh`); for `frontend/`, the type-check, ESLint with a limit on warnings (`--max-warnings` in `frontend-ci.yml`; `npm run lint` does not apply it), Vitest and a production build; and a build of both Docker images (`docker-image.yml`), which checks that the React app ends up inside; for `mobile/`, the analyzer, the tests and an Android debug build (`mobile-ci.yml`). Run the same checks locally for the code you touch, and report what you ran; for lint that is `pre-commit run --all-files`, twice, because isort and black fix files on the first run.

`manage.py check` and `manage.py test` fail with `security.E002` unless the Docker daemon is running. The tests mock the code executor, so start Docker rather than setting `CODE_EXECUTION_REQUIRE_DOCKER=False`, which makes two tests fail. In a Claude Code session the sandbox must also be allowed to reach Docker: add the Docker socket (`~/.docker/run/docker.sock` for Docker Desktop, written as a full path) to `sandbox.network.allowUnixSockets` in your own `~/.claude/settings.json`. Without it the same check fails and "Run" answers 503.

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

# Writing a course: /build-course <language or course folder> guides it (content/courses/README.md)

# First-time setup
brew install libmagic                                # image uploads are refused without it (check security.E003)
python3.13 -m venv .venv && .venv/bin/pip install -r requirements.txt -r requirements-dev.txt
createdb learning_studio
.venv/bin/python manage.py migrate
.venv/bin/python manage.py create_wagtail_site       # home and blog pages
.venv/bin/python manage.py seed_default_forum        # forum index page and three starter boards; safe to rerun
(cd frontend && npm ci && npm run build)             # the React app Django serves; see "The React build" below
docker/python-executor/build.sh                      # the image that runs learners' code; without it "Run" answers 503.
                                                     # Run it again when its Dockerfile or execute_code.py changes, also after a pull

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
- **Environment.** `SECRET_KEY` is required and lives in `.env`, which is never committed; settings refuse to start without it or with the placeholder value. `OPENAI_API_KEY` is optional. `OPENROUTER_API_KEY` is optional too: without it the tutor robot's chat and the project workspace's AI chat answer 503 (tests mock the call); the project chat's optional `PROJECT_CHAT_*` settings (models, daily limit, timeout and others) are in `learning_community/settings/base.py`. `NUM_PROXIES` is the number of reverse proxies in front of the app (0 in development, 1 in production), because rate limits read the client address through them.
- **The React build is not in git.** `npm run build` writes it to `static/react/` (`settings.REACT_BUILD_DIR`), and `Dockerfile` and `Dockerfile.prod` each build their own copy. Django serves that build at `/`, `/blog/`, `/playground/`, `/login/`, `/register/` and `/forum/` even with `DEBUG` on, so without it those pages answer 503 or fall back to the old Wagtail and Django templates; rebuild after pulling frontend changes if you browse through port 8000. Backend tests do not need it: they use a stand-in (`BuiltAppTestCase` in `apps/frontend/tests.py`).
- **Two frontends.** New UI goes in `frontend/src/`, written as `.ts` or `.tsx`. The root `package.json` and `webpack.config.js` build older bundles into `static/js/dist` for Django templates; change those only to maintain them.
- **Pinned tool choices.** Tailwind 4 runs through `@tailwindcss/vite`, so there is no PostCSS config to add. ESLint uses the flat config in `frontend/eslint.config.js`. TypeScript stays on 6 until typescript-eslint supports 7.
- **Code execution needs Docker and has no fallback.** Do not add a non-Docker path. `CODE_EXECUTION_ENABLED=False` switches it off altogether, for a host without Docker: "Run" then answers 503 and the Docker checks are skipped.
- **The playground is for development only, for now.** `PLAYGROUND_ENABLED=False` on the live site takes away `/playground/`, `/projects` and the code demos with every link to them; Django tells the React app with a tag in the page (`frontend/src/utils/siteFeatures.ts`). A new link to any of them must ask `playgroundIsOn()`.
- **Going live.** The plan is Railway with uploads on Cloudflare R2: `docs/deployment-railway.md` and `.railway/railway.ts`. A new setting that production needs goes in that file too.
- **User-supplied HTML.** Render it through `sanitizeHTML`, `sanitizeStrict` or `sanitizeRich` from `frontend/src/utils/sanitize.js`; never pass unsanitised content to `dangerouslySetInnerHTML`. The copied forum code uses its own `createSafeMarkup` from `frontend/src/forum/utils/sanitize.ts`; leave that as upstream has it.
- **Project preview frame.** `/preview-frame/` (`apps/projects/views.py`) is the page the workspace's sandboxed iframe loads; it is security code: its `sandbox` list stays exactly `allow-scripts allow-forms`, its policy is `PREVIEW_CSP`, and a change to it gets the review pass. Vite proxies it in development.
- **Concept frame.** `/concept-frame/<slug>/` (`apps/blog/views.py`) serves a concept lesson's stored HTML, a Visualize explainer played as a concept card in lessons. It is security code like the preview frame: its policy `CONCEPT_FRAME_CSP` keeps `sandbox allow-scripts` without `allow-same-origin` and `connect-src 'none'`, and a change to it gets the review pass. Vite proxies it in development. The HTML is stored in the database, never under `MEDIA_ROOT`. Lesson sources and how to build them are in `content/concepts/`.
- **Practice session player.** `/practice-session/` (`apps/frontend/views.py`) is the page the phone app opens to play a practice session: a second Vite page, `frontend/practice.html` and `frontend/src/practice/`, with a policy of its own, `PRACTICE_SESSION_CSP`. It is security code like the two frames above, and never gets the sign-in. Sessions are scripts in `content/practice/`; after changing one or the player run `manage.py check_sessions` and, with a fresh build, `npx playwright test -c playwright.practice.config.js` in `frontend/`.
- **Lesson videos.** A `LessonVideo` snippet (film, poster, captions, transcript) plays as a lesson's intro or after a chapter's quiz. Its files are under `MEDIA_ROOT`, open to anyone with the address: do not put a paid course's videos there. The upload checks are in `apps/blog/lesson_videos.py`; in development `/media/` is served by `learning_community/dev_media.py`, because Django's own view has no byte ranges.
- **Practice at any time.** The phone app's rounds, ten of them free, are puzzles or a practice session (three jobs with the talking tutors). The rules are in `apps/api/services/play.py`; they never write a `PracticeAnswer`. A session's script is in `content/practice/` (its README has the format and how to record); `manage.py check_sessions` checks the scripts, and `manage.py load_session <session> <recordings>` stores one as a `PracticeSession` snippet, which is switched on in Wagtail once it has been played through. Its recordings are under `MEDIA_ROOT`, open to anyone with the address. The course's recap films are not used in practice. A chapter's `short_title` is its name in the app.
- **Lesson voices.** What a talking tutor (Alto or Joe) says in a lesson is a `LessonVoice` snippet with its recorded lines, each marked with who says it, filled by `manage.py load_voice` from words in git (`content/courses/<course>/voice/`, Joe's in `voice/joe/`) and a folder of recordings; the lesson's `voice/` API endpoint sends them. A line is sent only while the card it was written for is unchanged, so after editing a lesson run `manage.py check_voices` to see what needs recording again. The recordings are under `MEDIA_ROOT` like the videos: not for a paid course. The rules are in `apps/blog/lesson_voices.py`. In the lesson, `useTutorVoice.ts` and `TutorColumn.tsx` (`frontend/src/components/step-player/`) play them, only for a tutor with lines in that lesson (`talking_tutors` in the lesson's API answer): he then stands beside the card instead of in the footer; without lines everything stays as it was.
- **Scheduled jobs.** Nothing in the app schedules work, so the server must run these from cron or its host's scheduler, each once a day. `manage.py run_daily_jobs` runs them all; add a new one to its list:
  - `manage.py prune_tutor_chats` deletes tutor chat rows and project AI chats older than 90 days; without it, learners' questions are kept for ever.
  - `manage.py prune_forum_notifications` (from the forum package) deletes forum notifications older than 90 days, read or not.
  - `manage.py send_ai_access_emails` sends the "AI help ends tomorrow" or "has ended" email, whichever applies, one email per account in total.
  - `manage.py sync_subscriptions` re-reads from Stripe every current subscription, and replaced ones whose paid time is still running: a safety net for missed webhooks.
- **Payments.** Subscriptions use Stripe Checkout, the billing portal and webhooks, all in `apps/billing`. The five settings `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_IDS`, `STRIPE_AUTOMATIC_TAX` and `FRONTEND_BASE_URL` live in `.env`. Without the keys the billing endpoints answer 503 and `/subscribe` says subscriptions are not open. To test by hand, run `stripe listen --forward-to localhost:8000/api/v1/billing/webhook/` and pay with the test card 4242 4242 4242 4242.
- **Free courses and tutor modes.** A course's `is_free` box makes its tutor scripted for everyone, unless the course has a price (`CoursePage.tutor_is_free`); elsewhere AI needs the trial or a subscription (`apps/users/access.py`). The scripted tutor answers from the card's own hints (`apps/api/services/scripted_tutor.py`); on puzzle cards the hints panel walks the card's generated hints in the browser instead.
- **Python is type-hinted.** New functions and methods carry annotations; `mypy.ini` holds the configuration.

## Forum (`wagtail_forum`, shared with `plant_id_community`)

- **Backend**: the `wagtail_forum` package, pinned to a commit in `requirements.in`. Do not copy or patch its code here; change it in `plant_id_community` and bump the pin.
- **Host glue** is `apps/forum_host/`. **Frontend** is `frontend/src/forum/`, a TypeScript copy of the upstream forum UI with a short list of local edits that a re-copy must carry over.

## Mobile app

`mobile/` is a Flutter app for quick practice and the forum, not a copy of the website. Read `mobile/README.md` before working on it: how to run and check it, what does not work yet, and what the todo and spec numbers in its comments refer to. Changing a colour in `frontend/src/styles/tokens.css` fails a test there until `mobile/lib/core/theme/studio_palette.dart` matches.

## Todos

Known work that is not being done now lives in `todos/`, one file each; `todos/README.md` has the format. `/todo` works through the ready ones, one at a time, each in its own worktree and ending in its own pull request; `/todo-fast <path>` does one you name. Neither merges. A todo with `human_led: true` waits on the owner and is never started automatically: only a person naming it to `/todo-fast` gets past that, and nobody edits the field to get a todo moving.

## Path-specific rules

The detail for five areas lives in `.claude/rules/` and loads when a matching file is read or edited. Read the rule file directly when planning work in an area before opening its code:

- `wagtail-pages.md`: page models, the slug-based API views, exercise format (`apps/blog/`, `apps/api/views/wagtail.py`, `apps/api/urls.py`, the code-editor components)
- `api.md`: tested query counts and per-user data (`apps/api/`)
- `code-execution.md`: login and rate-limit requirements, mocking the executor (`apps/api/views/code_execution.py`, `apps/api/services/`, the executors in `apps/learning/`)
- `forum.md`: access rules, files that differ from upstream, the package pin, old forum tables (`apps/forum_host/`, `frontend/src/forum/`, `requirements.in`)
- `tutor-characters.md`: what a new tutor character's model and spec must meet, and which test checks each point (`frontend/src/components/tutor/`, `frontend/src/assets/tutor/`)
