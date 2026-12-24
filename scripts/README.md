# Scripts Directory

This directory contains utility scripts for maintaining and updating the Learning Studio project.

## Available Scripts

### Python dependencies

#### `compile-requirements.sh`
Rewrites `requirements.txt` and `requirements-dev.txt` from the `.in` files. Run it after editing
either `.in` file; never edit the `.txt` files by hand.

```bash
scripts/compile-requirements.sh
```

It runs `python -m piptools`, so activate `.venv` first. Shared packages stay on the versions in
`plant_id_community`'s lock at the commit `requirements.in` pins, which the script downloads, or in the
file that `SHARED_LOCK` names.

#### `check-requirements-lock.sh`
Compiles both files again in a temporary folder and fails, with a diff, if the committed ones differ.
CI runs it. It runs the script above without `SHARED_LOCK`, so locks compiled against another file can
fail here; the failure says how to compile them again.

```bash
scripts/check-requirements-lock.sh
```

### Courses

#### `check-course.sh`
Plays a course from `content/courses/` in a browser before it goes near the development database.

```bash
scripts/check-course.sh content/courses/sample-html
scripts/check-course.sh --pool content/courses/<course>    # the course's question pool
```

It creates a throwaway database, `learning_studio_coursecheck`, imports the course there, publishes
it there only (`manage.py publish_course_for_check`, which refuses any other database), and runs
Playwright (`frontend/playwright.course-check.config.js`) on a server at port 8010: every lesson is
played as a learner with the answers from the files, and every page is saved in the Wagtail editor.
Screenshots, `report.md` and the logs go to
`/Volumes/U34Bolt/learning_studio/tmp/course-check/<course>/<time>/`. The server is stopped and the
database dropped at the end, pass or fail. The development database is only read, to copy its
concept lessons.

With `--pool` it plays the course's question pool instead of its lessons: `manage.py
write_pool_course` turns each `pool/<chapter key>.json` into one lesson, puzzles first, then quizzes.
The output goes to `course-check/<course>-pool/<time>/`, the written course in its `course/` folder.
A course with no pool is refused.

**Needs:** U34Bolt mounted, the React build (`cd frontend && npm run build`), PostgreSQL on the local
socket, Docker running, Google Chrome (no Playwright browser is downloaded) and port 8010 free.
`SECRET_KEY` comes from `.env` or the environment, else a throwaway key is made for the run.
`PYTHON` overrides the interpreter (default `.venv/bin/python`). In a Claude Code session, Chrome
does not start inside the sandbox; run the script outside it.

### Todos

`todo-worktree-setup.sh` and `todo-gate-check.sh` are run by the `/todo` and `/todo-fast` skills; see
`todos/README.md`.

---

## Script Requirements

All scripts assume:
- Virtual environment at `.venv/` in project root
- Node.js and npm installed
- Project structure intact

---

## Creating New Scripts

When adding new scripts:
1. Add execute permission: `chmod +x scripts/your_script.sh`
2. Include help/usage information
3. Support `--dry-run` flag when applicable
4. Update this README
5. Add documentation in `docs/`
