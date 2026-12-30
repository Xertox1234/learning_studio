# Learning Studio

A site that teaches beginners to program, one small task at a time. Learners work through courses made of puzzle, quiz and concept cards, run their own Python in the browser, and get help from a 3D tutor character.

This is a hobby project in active development. There is no live server yet.

## What is in it

- **Courses and exercises**, written in the Wagtail admin or as files in `content/courses/` and imported. The course being written now is HTML.
- **Tutors**: five animated 3D characters that give hints. In lessons that have recorded lines, Alto speaks them.
- **Code execution**: learners' Python runs in locked-down Docker containers.
- **Projects**: a workspace for building small web pages, with a live preview.
- **A forum**, from the shared [`wagtail_forum`](https://github.com/Xertox1234/plant_id_community/tree/main/backend/packages/wagtail_forum) package.
- **Subscriptions** through Stripe, for the AI features.

The backend is Django 6.1 and Wagtail 8.1 on Python 3.13 and PostgreSQL. The frontend is React 19, built with Vite, Tailwind and TypeScript.

## Set it up once

You need Python 3.13, Node 24, PostgreSQL and Docker, with PostgreSQL and Docker running. SQLite does not work. These commands are for macOS with Homebrew:

```bash
brew install libmagic
python3.13 -m venv .venv
.venv/bin/pip install -r requirements.txt -r requirements-dev.txt

cp .env.example .env
.venv/bin/python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
```

Put the key that the last command prints in `.env` as `SECRET_KEY`. The other values in `.env` can wait. Then:

```bash
export DJANGO_SETTINGS_MODULE=learning_community.settings.development
createdb learning_studio
.venv/bin/python manage.py migrate
.venv/bin/python manage.py create_wagtail_site     # home and blog pages
.venv/bin/python manage.py seed_default_forum      # forum and starter boards
.venv/bin/python manage.py createsuperuser         # your own account; a new database has none
(cd frontend && npm ci && npm run build)
docker/python-executor/build.sh                    # the image that runs learners' code
```

## Start it

Start Docker and PostgreSQL first, then use two terminals.

```bash
# Terminal 1: the backend, on port 8000
DJANGO_SETTINGS_MODULE=learning_community.settings.development .venv/bin/python manage.py runserver

# Terminal 2: the frontend, on port 3000 (3001 if 3000 is taken)
cd frontend && npm run dev
```

- The site, updating as you edit: <http://localhost:3000>
- The Wagtail admin, for courses and pages: <http://localhost:8000/admin/>
- The API reference: <http://localhost:8000/api/docs/>

Port 8000 serves the site too, from the last `npm run build`.

### If something does not work

| What you see | What to do |
|---|---|
| `security.E002` when the backend starts | Docker is not running. Start it. |
| `security.E003` | `libmagic` is missing. Run `brew install libmagic`. |
| "Run" answers 503 | Start Docker, then run `docker/python-executor/build.sh`. |
| A page on port 8000 answers 503 or looks old | Run `npm run build` in `frontend/`. |
| Sign-in fails on port 3000 | Check that the backend in terminal 1 is running. |

## Test it

```bash
DJANGO_SETTINGS_MODULE=learning_community.settings.development .venv/bin/python manage.py test
cd frontend && npm run test:run && npm run type-check && npm run lint
```

Changes go on a branch and through a pull request, where GitHub runs these and a few more checks.

## Find out more

| For | Read |
|---|---|
| All commands, conventions and known traps | [`CLAUDE.md`](CLAUDE.md) |
| The other guides, and which are current | [`docs/README.md`](docs/README.md) |
| Writing and importing a course | [`content/courses/README.md`](content/courses/README.md) |
| Adding a tutor character | [`.claude/rules/tutor-characters.md`](.claude/rules/tutor-characters.md) |
| The visual design | [`DESIGN.md`](DESIGN.md) |
| Known work that is waiting | [`todos/`](todos/README.md) |
